import {
  PIECE_MATERIAL_VALUE,
  fileOf,
  generateLegalMoves,
  getPieceInfo,
  moveToUci,
  oppositeColor,
  rankOf,
  type Color,
  type Move,
  type Position,
} from '../../../src/shared/chess/index.js';
import { expectedPointsFromCp } from '../../../src/shared/analysis/accuracyCalculator.js';
import { MATE_EQUIVALENT_CP, type CandidateLine, type EngineEvaluation } from '../models/evaluation.js';

function centerProximityScore(sq: number, mover: Color): number {
  const f = fileOf(sq);
  const r = rankOf(sq);
  const centerBonus = Math.round((7 - Math.abs(f - 3.5) - Math.abs(r - 3.5)) * 4);
  const advanceBonus = mover === 'w' ? r * 3 : (7 - r) * 3;
  return centerBonus + advanceBonus;
}

function evaluateMaterialAndActivityWhiteCp(pos: Position): number {
  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.getPiece(sq);
    if (!p) continue;
    const info = getPieceInfo(p);
    const val = PIECE_MATERIAL_VALUE[info.type] * 100;
    const pst = centerProximityScore(sq, info.color);
    score += info.color === 'w' ? val + pst : -(val + pst);
  }
  return score;
}

function scoreMoveHeuristic(pos: Position, move: Move): number {
  const mover = pos.getSideToMove();
  const enemy = oppositeColor(mover);
  const moving = pos.getPiece(move.from);
  const moverVal = moving ? PIECE_MATERIAL_VALUE[getPieceInfo(moving).type] : 1;

  let score = 0;
  const captured =
    move.flag === 'EN_PASSANT' ? ('P' as const) : pos.getPiece(move.to);
  if (captured) {
    const capVal = move.flag === 'EN_PASSANT' ? 1 : PIECE_MATERIAL_VALUE[getPieceInfo(captured).type];
    score += capVal * 120;
  }
  if (move.promotion) {
    score += PIECE_MATERIAL_VALUE[move.promotion] * 100;
  }
  if (move.flag === 'CASTLE_KING_SIDE' || move.flag === 'CASTLE_QUEEN_SIDE') {
    score += 65;
  }

  const copy = pos.copy();
  copy.makeMove(move);
  const oppLegal = generateLegalMoves(copy);
  if (oppLegal.length === 0) {
    if (copy.isInCheck(enemy)) return 100_000;
    return 0;
  }
  if (copy.isInCheck(enemy)) {
    score += 45;
  }
  if (copy.isSquareAttacked(move.to, enemy)) {
    const defended = copy.isSquareAttacked(move.to, mover);
    score -= moverVal * (defended ? 55 : 115);
  }
  score += centerProximityScore(move.to, mover);
  return score;
}

export function evaluateHeuristic(pos: Position, multiPv = 3): EngineEvaluation {
  const legal = generateLegalMoves(pos);
  const stm = pos.getSideToMove();

  if (legal.length === 0) {
    if (pos.isInCheck(stm)) {
      const whiteCp = stm === 'w' ? -MATE_EQUIVALENT_CP : MATE_EQUIVALENT_CP;
      return {
        whiteScoreCp: whiteCp,
        whiteMateIn: 0,
        bestMoveUci: null,
        pvUci: [],
        secondWhiteScoreCp: null,
        secondWhiteMateIn: null,
        whiteExpectedPoints: stm === 'w' ? 0 : 1,
        secondWhiteExpectedPoints: null,
        candidateLines: [],
      };
    }
    return {
      whiteScoreCp: 0,
      whiteMateIn: null,
      bestMoveUci: null,
      pvUci: [],
      secondWhiteScoreCp: null,
      secondWhiteMateIn: null,
      whiteExpectedPoints: 0.5,
      secondWhiteExpectedPoints: null,
      candidateLines: [],
    };
  }

  const baseWhiteCp = evaluateMaterialAndActivityWhiteCp(pos);
  const ranked = legal
    .map((m) => {
      const mScore = scoreMoveHeuristic(pos, m);
      const copy = pos.copy();
      copy.makeMove(m);
      const afterWhiteCp = evaluateMaterialAndActivityWhiteCp(copy);
      const adjustedWhiteCp = stm === 'w' ? afterWhiteCp + Math.round(mScore / 6) : afterWhiteCp - Math.round(mScore / 6);
      const isMate = mScore >= 90_000;
      return {
        move: m,
        uci: moveToUci(m),
        sortScore: mScore,
        whiteCp: isMate ? (stm === 'w' ? MATE_EQUIVALENT_CP : -MATE_EQUIVALENT_CP) : adjustedWhiteCp,
        whiteMate: isMate ? (stm === 'w' ? 1 : -1) : null,
      };
    })
    .sort((a, b) => b.sortScore - a.sortScore);

  const top = ranked[0]!;
  const second = ranked[1] ?? null;

  const candidateLines: CandidateLine[] = ranked.slice(0, Math.max(1, multiPv)).map((item, idx) => ({
    multipvRank: idx + 1,
    moveUci: item.uci,
    whiteCp: item.whiteCp,
    whiteMate: item.whiteMate,
    whiteExpectedPoints: expectedPointsFromCp(item.whiteCp),
    pv: [item.uci],
  }));

  return {
    whiteScoreCp: ranked.length > 0 ? top.whiteCp : baseWhiteCp,
    whiteMateIn: top.whiteMate,
    bestMoveUci: top.uci,
    pvUci: [top.uci],
    secondWhiteScoreCp: second ? second.whiteCp : null,
    secondWhiteMateIn: second ? second.whiteMate : null,
    whiteExpectedPoints: expectedPointsFromCp(top.whiteCp),
    secondWhiteExpectedPoints: second ? expectedPointsFromCp(second.whiteCp) : null,
    candidateLines,
  };
}

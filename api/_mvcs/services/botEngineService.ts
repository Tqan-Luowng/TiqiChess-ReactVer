import {
  CASTLE_BLACK_KING,
  CASTLE_BLACK_QUEEN,
  CASTLE_WHITE_KING,
  CASTLE_WHITE_QUEEN,
  START_FEN,
  findLegalMoveByUci,
  generateLegalMoves,
  getPieceInfo,
  moveToUci,
  parseFen,
  toSan,
  type Move,
  type Position,
} from '../../../src/shared/chess/index.js';
import { continuationsAtFen } from '../../../src/shared/analysis/openingBook.js';
import {
  BOT_LEVEL_CATALOG,
  findAdvancedProfile,
  findBotLevelById,
  type AdvancedBotProfile,
} from '../../../src/shared/bots/botCatalog.js';
import {
  effectiveCpForPerspective,
  mateInForPerspective,
  type CandidateLine,
} from '../models/evaluation.js';
import { stockfishRunner } from './stockfishRunner.js';

function isUnprovokedEarlyKingWalk(posBefore: Position, move: Move, plyCount: number): boolean {
  if (move.flag === 'CASTLE_KING_SIDE' || move.flag === 'CASTLE_QUEEN_SIDE' || plyCount >= 24) {
    return false;
  }
  const moving = posBefore.getPiece(move.from);
  if (!moving || getPieceInfo(moving).type !== 'k') return false;
  const mover = posBefore.getSideToMove();
  if (posBefore.isInCheck(mover)) return false;

  const hasCastleRight =
    mover === 'w'
      ? posBefore.canCastle(CASTLE_WHITE_KING) || posBefore.canCastle(CASTLE_WHITE_QUEEN)
      : posBefore.canCastle(CASTLE_BLACK_KING) || posBefore.canCastle(CASTLE_BLACK_QUEEN);
  if (hasCastleRight) return true;

  for (let sq = 0; sq < 64; sq++) {
    const p = posBefore.getPiece(sq);
    if (p && getPieceInfo(p).type === 'q') return true;
  }
  return false;
}

function chooseUpgradedMoveFromCandidates(
  profile: AdvancedBotProfile,
  pos: Position,
  plyCount: number,
  candidates: readonly CandidateLine[],
  legalMoves: readonly Move[],
): Move {
  const resolved: Array<{ move: Move; line: CandidateLine }> = [];
  for (const line of candidates) {
    const found = findLegalMoveByUci(pos, line.moveUci);
    if (found) resolved.push({ move: found, line });
  }
  if (resolved.length === 0) return legalMoves[0]!;

  const botColor = pos.getSideToMove();
  const top = resolved[0]!;
  const bestBotCp = effectiveCpForPerspective(top.line.whiteCp, top.line.whiteMate, botColor);
  const bestBotMate = mateInForPerspective(top.line.whiteMate, botColor);

  if (bestBotMate === 1) {
    const takeMateProb = profile.levelId === 11 ? 0.65 : profile.levelId === 12 ? 0.9 : 1.0;
    if (Math.random() <= takeMateProb) return top.move;
  }

  const oversightTurn = Math.random() < profile.oversightProbability;
  const capCp = oversightTurn ? profile.oversightCapCp : profile.normalCapCp;

  const survivors: Array<{ move: Move; line: CandidateLine }> = [top];
  const oversightBucket: Array<{ move: Move; line: CandidateLine }> = [];

  for (let i = 1; i < resolved.length; i++) {
    const cand = resolved[i]!;
    const candBotCp = effectiveCpForPerspective(cand.line.whiteCp, cand.line.whiteMate, botColor);
    const candBotMate = mateInForPerspective(cand.line.whiteMate, botColor);
    const cpDrop = bestBotCp - candBotCp;

    if (cpDrop > capCp) continue;
    if (candBotMate !== null && candBotMate < 0 && candBotMate >= -2 && (bestBotMate === null || bestBotMate > -2)) {
      continue;
    }
    if (isUnprovokedEarlyKingWalk(pos, cand.move, plyCount)) continue;

    survivors.push(cand);
    if (oversightTurn && cpDrop >= profile.oversightMinDropCp) {
      oversightBucket.push(cand);
    }
  }

  const pool = oversightTurn && oversightBucket.length > 0 ? oversightBucket : survivors;
  if (pool.length === 1) return pool[0]!.move;

  const effectiveTemp =
    oversightTurn && oversightBucket.length > 0
      ? Math.max(90.0, profile.temperatureCp * 1.45)
      : Math.max(5.0, profile.temperatureCp);

  const scores = pool.map(
    (entry) => effectiveCpForPerspective(entry.line.whiteCp, entry.line.whiteMate, botColor) - bestBotCp,
  );
  const maxScore = Math.max(...scores);
  const weights = scores.map((s) => Math.exp((s - maxScore) / effectiveTemp));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  let roll = Math.random() * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i]!;
    if (roll <= 0) return pool[i]!.move;
  }
  return pool[0]!.move;
}

export async function listAvailableBots() {
  const status = await stockfishRunner.getStatus();
  const bots = status.available
    ? BOT_LEVEL_CATALOG.filter((b) => b.levelId !== 0)
    : BOT_LEVEL_CATALOG.filter((b) => b.levelId === 0 || b.group === 'CLASSIC');

  return {
    stockfishAvailable: status.available,
    bots,
  };
}

export async function computeBotMove(params: {
  fen: string;
  startFen: string;
  movesUci: string[];
  botLevelId: number;
}): Promise<{
  moveUci: string;
  san: string;
  thinkTimeMs: number;
  engineMode: 'stockfish-classic' | 'stockfish-upgraded' | 'heuristic-fallback';
}> {
  const startMs = Date.now();
  const pos = parseFen(params.fen);
  const legal = generateLegalMoves(pos);
  if (legal.length === 0) {
    throw new Error('Thế cờ không còn nước đi hợp lệ.');
  }

  const level = findBotLevelById(params.botLevelId) ?? BOT_LEVEL_CATALOG[0]!;
  const plyCount = params.movesUci.length;

  if (legal.length === 1) {
    const only = legal[0]!;
    return {
      moveUci: moveToUci(only),
      san: toSan(pos, only, legal),
      thinkTimeMs: Date.now() - startMs,
      engineMode: level.group === 'UPGRADED' ? 'stockfish-upgraded' : 'stockfish-classic',
    };
  }

  if (level.levelId === 0) {
    const picked = legal[Math.floor(Math.random() * legal.length)]!;
    return {
      moveUci: moveToUci(picked),
      san: toSan(pos, picked, legal),
      thinkTimeMs: Date.now() - startMs,
      engineMode: 'heuristic-fallback',
    };
  }

  const advProfile = findAdvancedProfile(level.levelId);
  if (advProfile && advProfile.maxBookPly > 0 && plyCount < advProfile.maxBookPly && params.startFen === START_FEN) {
    const bookCands = continuationsAtFen(params.fen);
    const legalBook: Move[] = [];
    for (const c of bookCands) {
      const m = findLegalMoveByUci(pos, c.moveUci);
      if (m) legalBook.push(m);
    }
    if (legalBook.length > 0) {
      const picked = legalBook[Math.floor(Math.random() * legalBook.length)]!;
      return {
        moveUci: moveToUci(picked),
        san: toSan(pos, picked, legal),
        thinkTimeMs: Date.now() - startMs,
        engineMode: 'stockfish-upgraded',
      };
    }
  }

  if (advProfile && advProfile.multiPvCount > 1 && advProfile.temperatureCp > 0) {
    const { evaluation, usedStockfish } = await stockfishRunner.analyseFen(
      params.fen,
      {
        depth: advProfile.searchDepth,
        moveTimeMs: advProfile.moveTimeMs,
        multiPv: advProfile.multiPvCount,
      },
      level.engineOptions,
    );
    const chosen = chooseUpgradedMoveFromCandidates(
      advProfile,
      pos,
      plyCount,
      evaluation.candidateLines,
      legal,
    );
    return {
      moveUci: moveToUci(chosen),
      san: toSan(pos, chosen, legal),
      thinkTimeMs: Date.now() - startMs,
      engineMode: usedStockfish ? 'stockfish-upgraded' : 'heuristic-fallback',
    };
  }

  const { evaluation, usedStockfish } = await stockfishRunner.analyseFen(
    params.fen,
    {
      depth: level.depthLimit,
      moveTimeMs: level.moveTimeMs,
      multiPv: 1,
    },
    level.engineOptions,
  );
  const chosen = findLegalMoveByUci(pos, evaluation.bestMoveUci) ?? legal[0]!;
  return {
    moveUci: moveToUci(chosen),
    san: toSan(pos, chosen, legal),
    thinkTimeMs: Date.now() - startMs,
    engineMode: usedStockfish
      ? level.group === 'UPGRADED'
        ? 'stockfish-upgraded'
        : 'stockfish-classic'
      : 'heuristic-fallback',
  };
}

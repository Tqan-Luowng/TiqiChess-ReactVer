import {
  CASTLE_BLACK_KING,
  CASTLE_BLACK_QUEEN,
  CASTLE_WHITE_KING,
  CASTLE_WHITE_QUEEN,
  type Position,
} from './position.js';
import { fileOf, moveToUci, rankOf, squareIndex } from './square.js';
import { PROMOTION_TYPES, getPieceInfo, oppositeColor, type Color, type Move } from './types.js';

const KNIGHT_DELTAS: readonly [number, number][] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const KING_DELTAS: readonly [number, number][] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

const ROOK_DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const BISHOP_DIRS: readonly [number, number][] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

const QUEEN_DIRS: readonly [number, number][] = [...ROOK_DIRS, ...BISHOP_DIRS];

export function generateLegalMoves(pos: Position): Move[] {
  const pseudo: Move[] = [];
  generatePseudoLegalMoves(pos, pseudo);

  const mover = pos.getSideToMove();
  const legal: Move[] = [];
  for (const move of pseudo) {
    pos.makeMove(move);
    if (!pos.isInCheck(mover)) {
      legal.push(move);
    }
    pos.unmakeMove(move);
  }
  return legal;
}

export function generateLegalMovesFrom(pos: Position, fromSq: number): Move[] {
  return generateLegalMoves(pos).filter((m) => m.from === fromSq);
}

export function findLegalMoveByUci(pos: Position, uci: string | null | undefined): Move | null {
  if (!uci) return null;
  const normalized = uci.trim().toLowerCase();
  for (const m of generateLegalMoves(pos)) {
    if (moveToUci(m) === normalized) return m;
  }
  return null;
}

export function generatePseudoLegalMoves(pos: Position, out: Move[]): void {
  const us = pos.getSideToMove();
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.getPiece(sq);
    if (!p) continue;
    const info = getPieceInfo(p);
    if (info.color !== us) continue;

    switch (info.type) {
      case 'p':
        generatePawnMoves(pos, sq, us, out);
        break;
      case 'n':
        generateLeaperMoves(pos, sq, us, KNIGHT_DELTAS, out);
        break;
      case 'b':
        generateSlidingMoves(pos, sq, us, BISHOP_DIRS, out);
        break;
      case 'r':
        generateSlidingMoves(pos, sq, us, ROOK_DIRS, out);
        break;
      case 'q':
        generateSlidingMoves(pos, sq, us, QUEEN_DIRS, out);
        break;
      case 'k':
        generateLeaperMoves(pos, sq, us, KING_DELTAS, out);
        generateCastlingMoves(pos, us, out);
        break;
    }
  }
}

function generatePawnMoves(pos: Position, from: number, us: Color, out: Move[]): void {
  const dir = us === 'w' ? 1 : -1;
  const startRank = us === 'w' ? 1 : 6;
  const promoRank = us === 'w' ? 7 : 0;

  const f = fileOf(from);
  const r = rankOf(from);
  const nextRank = r + dir;
  if (nextRank < 0 || nextRank >= 8) return;

  const oneStep = squareIndex(f, nextRank);
  if (pos.getPiece(oneStep) === null) {
    if (nextRank === promoRank) {
      addPromotions(from, oneStep, false, out);
    } else {
      out.push({ from, to: oneStep, promotion: null, flag: 'NORMAL' });
      if (r === startRank) {
        const twoStep = squareIndex(f, r + 2 * dir);
        if (pos.getPiece(twoStep) === null) {
          out.push({ from, to: twoStep, promotion: null, flag: 'DOUBLE_PAWN_PUSH' });
        }
      }
    }
  }

  const epSq = pos.getEnPassantSq();
  for (const df of [-1, 1] as const) {
    const cf = f + df;
    if (cf < 0 || cf >= 8) continue;
    const target = squareIndex(cf, nextRank);
    const occupant = pos.getPiece(target);
    if (occupant !== null && getPieceInfo(occupant).color !== us) {
      if (nextRank === promoRank) {
        addPromotions(from, target, true, out);
      } else {
        out.push({ from, to: target, promotion: null, flag: 'CAPTURE' });
      }
    } else if (target === epSq) {
      out.push({ from, to: target, promotion: null, flag: 'EN_PASSANT' });
    }
  }
}

function addPromotions(from: number, to: number, capture: boolean, out: Move[]): void {
  const flag = capture ? 'PROMOTION_CAPTURE' : 'PROMOTION';
  for (const promotion of PROMOTION_TYPES) {
    out.push({ from, to, promotion, flag });
  }
}

function generateLeaperMoves(
  pos: Position,
  from: number,
  us: Color,
  deltas: readonly [number, number][],
  out: Move[],
): void {
  const f = fileOf(from);
  const r = rankOf(from);
  for (const [df, dr] of deltas) {
    const nf = f + df;
    const nr = r + dr;
    if (nf < 0 || nf >= 8 || nr < 0 || nr >= 8) continue;
    const to = squareIndex(nf, nr);
    const target = pos.getPiece(to);
    if (target === null) {
      out.push({ from, to, promotion: null, flag: 'NORMAL' });
    } else if (getPieceInfo(target).color !== us) {
      out.push({ from, to, promotion: null, flag: 'CAPTURE' });
    }
  }
}

function generateSlidingMoves(
  pos: Position,
  from: number,
  us: Color,
  dirs: readonly [number, number][],
  out: Move[],
): void {
  const f = fileOf(from);
  const r = rankOf(from);
  for (const [df, dr] of dirs) {
    let nf = f + df;
    let nr = r + dr;
    while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
      const to = squareIndex(nf, nr);
      const target = pos.getPiece(to);
      if (target === null) {
        out.push({ from, to, promotion: null, flag: 'NORMAL' });
      } else {
        if (getPieceInfo(target).color !== us) {
          out.push({ from, to, promotion: null, flag: 'CAPTURE' });
        }
        break;
      }
      nf += df;
      nr += dr;
    }
  }
}

function generateCastlingMoves(pos: Position, us: Color, out: Move[]): void {
  const them = oppositeColor(us);
  if (us === 'w') {
    if (pos.getPiece(4) !== 'K' || pos.isSquareAttacked(4, them)) return;
    if (
      pos.canCastle(CASTLE_WHITE_KING) &&
      pos.getPiece(7) === 'R' &&
      pos.getPiece(5) === null &&
      pos.getPiece(6) === null &&
      !pos.isSquareAttacked(5, them) &&
      !pos.isSquareAttacked(6, them)
    ) {
      out.push({ from: 4, to: 6, promotion: null, flag: 'CASTLE_KING_SIDE' });
    }
    if (
      pos.canCastle(CASTLE_WHITE_QUEEN) &&
      pos.getPiece(0) === 'R' &&
      pos.getPiece(1) === null &&
      pos.getPiece(2) === null &&
      pos.getPiece(3) === null &&
      !pos.isSquareAttacked(3, them) &&
      !pos.isSquareAttacked(2, them)
    ) {
      out.push({ from: 4, to: 2, promotion: null, flag: 'CASTLE_QUEEN_SIDE' });
    }
  } else {
    if (pos.getPiece(60) !== 'k' || pos.isSquareAttacked(60, them)) return;
    if (
      pos.canCastle(CASTLE_BLACK_KING) &&
      pos.getPiece(63) === 'r' &&
      pos.getPiece(61) === null &&
      pos.getPiece(62) === null &&
      !pos.isSquareAttacked(61, them) &&
      !pos.isSquareAttacked(62, them)
    ) {
      out.push({ from: 60, to: 62, promotion: null, flag: 'CASTLE_KING_SIDE' });
    }
    if (
      pos.canCastle(CASTLE_BLACK_QUEEN) &&
      pos.getPiece(56) === 'r' &&
      pos.getPiece(57) === null &&
      pos.getPiece(58) === null &&
      pos.getPiece(59) === null &&
      !pos.isSquareAttacked(59, them) &&
      !pos.isSquareAttacked(58, them)
    ) {
      out.push({ from: 60, to: 58, promotion: null, flag: 'CASTLE_QUEEN_SIDE' });
    }
  }
}

export function perft(pos: Position, depth: number): number {
  if (depth <= 0) return 1;
  const legal = generateLegalMoves(pos);
  if (depth === 1) return legal.length;
  let nodes = 0;
  for (const move of legal) {
    pos.makeMove(move);
    nodes += perft(pos, depth - 1);
    pos.unmakeMove(move);
  }
  return nodes;
}

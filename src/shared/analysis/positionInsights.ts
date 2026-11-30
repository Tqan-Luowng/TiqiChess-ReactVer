import {
  PIECE_MATERIAL_VALUE,
  PIECE_VIETNAMESE_NAME,
  fileOf,
  getPieceInfo,
  isValidCoord,
  oppositeColor,
  rankOf,
  squareIndex,
  toAlgebraic,
  type Color,
  type Move,
  type PieceCode,
  type Position,
} from '../chess/index.js';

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

const ORTHOGONAL_DIRS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const DIAGONAL_DIRS: readonly [number, number][] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

function computePieceAttackedSquares(pos: Position, sqIndex: number): number[] {
  const p = pos.getPiece(sqIndex);
  if (!p) return [];
  const info = getPieceInfo(p);
  const targets: number[] = [];
  const f = fileOf(sqIndex);
  const r = rankOf(sqIndex);

  const trace = (dirs: readonly [number, number][]) => {
    for (const [df, dr] of dirs) {
      let nf = f + df;
      let nr = r + dr;
      while (isValidCoord(nf, nr)) {
        const sq = squareIndex(nf, nr);
        targets.push(sq);
        if (pos.getPiece(sq) !== null) break;
        nf += df;
        nr += dr;
      }
    }
  };

  switch (info.type) {
    case 'p': {
      const nr = info.color === 'w' ? r + 1 : r - 1;
      if (nr >= 0 && nr < 8) {
        if (f > 0) targets.push(squareIndex(f - 1, nr));
        if (f < 7) targets.push(squareIndex(f + 1, nr));
      }
      break;
    }
    case 'n':
      for (const [df, dr] of KNIGHT_DELTAS) {
        if (isValidCoord(f + df, r + dr)) targets.push(squareIndex(f + df, r + dr));
      }
      break;
    case 'k':
      for (const [df, dr] of KING_DELTAS) {
        if (isValidCoord(f + df, r + dr)) targets.push(squareIndex(f + df, r + dr));
      }
      break;
    case 'b':
      trace(DIAGONAL_DIRS);
      break;
    case 'r':
      trace(ORTHOGONAL_DIRS);
      break;
    case 'q':
      trace(ORTHOGONAL_DIRS);
      trace(DIAGONAL_DIRS);
      break;
  }

  return targets;
}

function computeControlMap(pos: Position, controller: Color): Int32Array {
  const counts = new Int32Array(64);
  for (let sq = 0; sq < 64; sq++) {
    const p = pos.getPiece(sq);
    if (!p || getPieceInfo(p).color !== controller) continue;
    for (const target of computePieceAttackedSquares(pos, sq)) {
      counts[target] = (counts[target] ?? 0) + 1;
    }
  }
  return counts;
}

function describePieceAt(piece: PieceCode, sq: number): string {
  return `${PIECE_VIETNAMESE_NAME[getPieceInfo(piece).type]} ${toAlgebraic(sq)}`;
}

export interface PositionControlDelta {
  readonly newlyControlled: string[];
  readonly newlyThreatenedPieces: string[];
  readonly undefendedFriendlyPieces: string[];
}

export function extractControlDelta(posBefore: Position, move: Move): PositionControlDelta {
  const mover = posBefore.getSideToMove();
  const enemy = oppositeColor(mover);

  const beforeFriendly = computeControlMap(posBefore, mover);
  const posAfter = posBefore.copy();
  posAfter.makeMove(move);
  const afterFriendly = computeControlMap(posAfter, mover);
  const afterEnemy = computeControlMap(posAfter, enemy);

  const newlyControlled: number[] = [];
  const newlyThreatened: { sq: number; label: string; value: number }[] = [];
  const undefendedFriendly: string[] = [];

  for (let sq = 0; sq < 64; sq++) {
    const afterPiece = posAfter.getPiece(sq);
    if ((beforeFriendly[sq] ?? 0) === 0 && (afterFriendly[sq] ?? 0) > 0) {
      newlyControlled.push(sq);
    }
    if (afterPiece && getPieceInfo(afterPiece).color === enemy && (afterFriendly[sq] ?? 0) > (beforeFriendly[sq] ?? 0)) {
      newlyThreatened.push({
        sq,
        label: describePieceAt(afterPiece, sq),
        value: PIECE_MATERIAL_VALUE[getPieceInfo(afterPiece).type],
      });
    }
    const lostDefenseOrUnderFire =
      sq === move.to
        ? (afterEnemy[sq] ?? 0) > 0
        : (beforeFriendly[sq] ?? 0) > 0 || (afterEnemy[sq] ?? 0) > 0;
    if (
      afterPiece &&
      getPieceInfo(afterPiece).color === mover &&
      getPieceInfo(afterPiece).type !== 'k' &&
      (afterFriendly[sq] ?? 0) === 0 &&
      lostDefenseOrUnderFire
    ) {
      const note =
        describePieceAt(afterPiece, sq) +
        ((afterEnemy[sq] ?? 0) > 0 ? ' [đang bị đối phương nhắm tới]' : ' [không còn quân bảo vệ]');
      undefendedFriendly.push(note);
    }
  }

  newlyControlled.sort((a, b) => {
    const centerDist = (sq: number) => Math.abs(fileOf(sq) - 3.5) + Math.abs(rankOf(sq) - 3.5);
    return centerDist(a) - centerDist(b);
  });
  newlyThreatened.sort((a, b) => b.value - a.value);

  return {
    newlyControlled: newlyControlled.slice(0, 5).map(toAlgebraic),
    newlyThreatenedPieces: newlyThreatened.map((t) => t.label),
    undefendedFriendlyPieces: undefendedFriendly,
  };
}

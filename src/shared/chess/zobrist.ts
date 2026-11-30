import { getPieceInfo, type PieceCode } from './types.ts';

const MASK_64 = (1n << 64n) - 1n;

function nextSplitMix64(x: bigint): bigint {
  let z = (x + 0x9e3779b97f4a7c15n) & MASK_64;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK_64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK_64;
  return (z ^ (z >> 31n)) & MASK_64;
}

const PIECE_SQUARE: bigint[][] = Array.from({ length: 12 }, () => Array<bigint>(64).fill(0n));
let BLACK_TO_MOVE = 0n;
const CASTLING: bigint[] = Array<bigint>(16).fill(0n);
const EN_PASSANT_FILE: bigint[] = Array<bigint>(8).fill(0n);

(() => {
  let state = 0x54495149_43484553n; // "TIQICHES"
  for (let p = 0; p < 12; p++) {
    const row = PIECE_SQUARE[p]!;
    for (let sq = 0; sq < 64; sq++) {
      state = nextSplitMix64(state);
      row[sq] = state;
    }
  }
  state = nextSplitMix64(state);
  BLACK_TO_MOVE = state;
  for (let c = 0; c < 16; c++) {
    state = nextSplitMix64(state);
    CASTLING[c] = state;
  }
  for (let f = 0; f < 8; f++) {
    state = nextSplitMix64(state);
    EN_PASSANT_FILE[f] = state;
  }
})();

export const Zobrist = {
  pieceSquare(piece: PieceCode, squareIndex: number): bigint {
    return PIECE_SQUARE[getPieceInfo(piece).ordinal]![squareIndex]!;
  },
  blackToMove(): bigint {
    return BLACK_TO_MOVE;
  },
  castling(castlingRights: number): bigint {
    return CASTLING[castlingRights & 0xf]!;
  },
  enPassantFile(file: number): bigint {
    return EN_PASSANT_FILE[file & 7]!;
  },
};

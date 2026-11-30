export type Color = 'w' | 'b';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type PieceCode =
  | 'P'
  | 'N'
  | 'B'
  | 'R'
  | 'Q'
  | 'K'
  | 'p'
  | 'n'
  | 'b'
  | 'r'
  | 'q'
  | 'k';

export interface PieceInfo {
  readonly code: PieceCode;
  readonly color: Color;
  readonly type: PieceType;
  readonly ordinal: number;
}

export const PROMOTION_TYPES: readonly PieceType[] = ['q', 'r', 'b', 'n'] as const;

export const PIECE_MATERIAL_VALUE: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const PIECE_SAN_SYMBOL: Record<PieceType, string> = {
  p: '',
  n: 'N',
  b: 'B',
  r: 'R',
  q: 'Q',
  k: 'K',
};

export const PIECE_VIETNAMESE_NAME: Record<PieceType, string> = {
  p: 'Tốt',
  n: 'Mã',
  b: 'Tượng',
  r: 'Xe',
  q: 'Hậu',
  k: 'Vua',
};

export const COLOR_VIETNAMESE_NAME: Record<Color, string> = {
  w: 'Trắng',
  b: 'Đen',
};

export function oppositeColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

const PIECE_TABLE: Record<PieceCode, PieceInfo> = {
  P: { code: 'P', color: 'w', type: 'p', ordinal: 0 },
  N: { code: 'N', color: 'w', type: 'n', ordinal: 1 },
  B: { code: 'B', color: 'w', type: 'b', ordinal: 2 },
  R: { code: 'R', color: 'w', type: 'r', ordinal: 3 },
  Q: { code: 'Q', color: 'w', type: 'q', ordinal: 4 },
  K: { code: 'K', color: 'w', type: 'k', ordinal: 5 },
  p: { code: 'p', color: 'b', type: 'p', ordinal: 6 },
  n: { code: 'n', color: 'b', type: 'n', ordinal: 7 },
  b: { code: 'b', color: 'b', type: 'b', ordinal: 8 },
  r: { code: 'r', color: 'b', type: 'r', ordinal: 9 },
  q: { code: 'q', color: 'b', type: 'q', ordinal: 10 },
  k: { code: 'k', color: 'b', type: 'k', ordinal: 11 },
};

const BY_COLOR_TYPE: Record<Color, Record<PieceType, PieceCode>> = {
  w: { p: 'P', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' },
  b: { p: 'p', n: 'n', b: 'b', r: 'r', q: 'q', k: 'k' },
};

export function pieceOf(color: Color, type: PieceType): PieceCode {
  return BY_COLOR_TYPE[color][type];
}

export function getPieceInfo(code: PieceCode): PieceInfo {
  return PIECE_TABLE[code];
}

export function isValidPieceFenChar(ch: string): ch is PieceCode {
  return ch in PIECE_TABLE;
}

export type MoveFlag =
  | 'NORMAL'
  | 'CAPTURE'
  | 'DOUBLE_PAWN_PUSH'
  | 'EN_PASSANT'
  | 'CASTLE_KING_SIDE'
  | 'CASTLE_QUEEN_SIDE'
  | 'PROMOTION'
  | 'PROMOTION_CAPTURE';

export interface Move {
  readonly from: number;
  readonly to: number;
  readonly promotion: PieceType | null;
  readonly flag: MoveFlag;
}

export function isCaptureMove(move: Move): boolean {
  return (
    move.flag === 'CAPTURE' ||
    move.flag === 'EN_PASSANT' ||
    move.flag === 'PROMOTION_CAPTURE'
  );
}

export function isCastlingMove(move: Move): boolean {
  return move.flag === 'CASTLE_KING_SIDE' || move.flag === 'CASTLE_QUEEN_SIDE';
}

export function castleSideOf(move: Move): 'K' | 'Q' | null {
  if (move.flag === 'CASTLE_KING_SIDE') return 'K';
  if (move.flag === 'CASTLE_QUEEN_SIDE') return 'Q';
  return null;
}

export type GameResult = 'IN_PROGRESS' | 'WHITE_WIN' | 'BLACK_WIN' | 'DRAW';

export const GAME_RESULT_PGN: Record<GameResult, string> = {
  IN_PROGRESS: '*',
  WHITE_WIN: '1-0',
  BLACK_WIN: '0-1',
  DRAW: '1/2-1/2',
};

export const GAME_RESULT_DESC: Record<GameResult, string> = {
  IN_PROGRESS: 'Đang diễn ra',
  WHITE_WIN: 'Trắng thắng',
  BLACK_WIN: 'Đen thắng',
  DRAW: 'Hòa',
};

export type Termination =
  | 'CHECKMATE'
  | 'STALEMATE'
  | 'RESIGN'
  | 'THREEFOLD'
  | 'FIFTY_MOVE'
  | 'INSUFFICIENT'
  | 'AGREED'
  | 'ABANDONED';

export const TERMINATION_DESC: Record<Termination, string> = {
  CHECKMATE: 'Chiếu hết',
  STALEMATE: 'Hết nước đi (Stalemate)',
  RESIGN: 'Xin thua',
  THREEFOLD: 'Hòa do lặp thế cờ 3 lần',
  FIFTY_MOVE: 'Hòa theo luật 50 nước',
  INSUFFICIENT: 'Hòa do không đủ quân chiếu hết',
  AGREED: 'Hòa thỏa thuận',
  ABANDONED: 'Bỏ dở ván đấu',
};

export interface PlayedMove {
  readonly ply: number;
  readonly side: Color;
  readonly move: Move;
  readonly movingPiece: PieceCode;
  readonly uci: string;
  readonly san: string;
  readonly fenBefore: string;
  readonly fenAfter: string;
  readonly legalMovesCountBefore: number;
  readonly capturedPiece: PieceCode | null;
  readonly check: boolean;
  readonly mate: boolean;
  readonly castleSide: 'K' | 'Q' | null;
  readonly enPassant: boolean;
  readonly promotionChar: 'Q' | 'R' | 'B' | 'N' | null;
  readonly thinkTimeMs: number;
}

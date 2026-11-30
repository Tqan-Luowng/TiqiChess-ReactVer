import { getPieceInfo, type Color, type PieceCode, type PieceType } from '../shared/chess/index.ts';

export type BoardThemeId = 'WOOD' | 'EMERALD' | 'SAKURA' | 'SLATE';

export interface BoardTheme {
  readonly id: BoardThemeId;
  readonly displayName: string;
  readonly lightHex: string;
  readonly darkHex: string;
}

export const BOARD_THEMES: readonly BoardTheme[] = [
  { id: 'WOOD', displayName: 'Gỗ Cổ Điển', lightHex: '#eed6b0', darkHex: '#b58863' },
  { id: 'EMERALD', displayName: 'Xanh Giải Đấu', lightHex: '#eeeed2', darkHex: '#769656' },
  { id: 'SAKURA', displayName: 'Hồng Anh Đào', lightHex: '#fce7f0', darkHex: '#c47499' },
  { id: 'SLATE', displayName: 'Xám Đá Đêm', lightHex: '#dce2e8', darkHex: '#65798c' },
];

export function findBoardTheme(id: string): BoardTheme {
  return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0]!;
}

export type SpriteSetId = 'chess' | 'chess_green' | 'chess_pink';

export interface SpriteSetOption {
  readonly id: SpriteSetId;
  readonly displayName: string;
}

export const SPRITE_SET_OPTIONS: readonly SpriteSetOption[] = [
  { id: 'chess', displayName: 'Pixel Art – Cổ Điển' },
  { id: 'chess_green', displayName: 'Pixel Art – Ngọc Lục Bảo' },
  { id: 'chess_pink', displayName: 'Pixel Art – Hồng Sakura' },
];

const PIECE_FILE_NAME: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

export function getPieceSpriteUrl(setId: SpriteSetId, piece: PieceCode): string {
  const info = getPieceInfo(piece);
  return getColorTypeSpriteUrl(setId, info.color, info.type);
}

export function getColorTypeSpriteUrl(setId: SpriteSetId, color: Color, type: PieceType): string {
  const prefix = color === 'w' ? 'white_' : 'black_';
  return `/assets/pieces/${setId}/${prefix}${PIECE_FILE_NAME[type]}.png`;
}

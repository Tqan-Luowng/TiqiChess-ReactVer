import type { Move } from './types.js';

export const SQUARE_A1 = 0;
export const SQUARE_E1 = 4;
export const SQUARE_H1 = 7;
export const SQUARE_A8 = 56;
export const SQUARE_E8 = 60;
export const SQUARE_H8 = 63;

export function isValidCoord(file: number, rank: number): boolean {
  return file >= 0 && file < 8 && rank >= 0 && rank < 8;
}

export function squareIndex(file: number, rank: number): number {
  if (!isValidCoord(file, rank)) {
    throw new RangeError(`Tọa độ ô không hợp lệ: file=${file}, rank=${rank}`);
  }
  return rank * 8 + file;
}

export function fileOf(index: number): number {
  return index & 7;
}

export function rankOf(index: number): number {
  return index >>> 3;
}

export function fileChar(index: number): string {
  return String.fromCharCode(97 + (index & 7));
}

export function rankChar(index: number): string {
  return String.fromCharCode(49 + (index >>> 3));
}

export function isLightSquare(index: number): boolean {
  return (((index & 7) + (index >>> 3)) & 1) !== 0;
}

export function toAlgebraic(index: number): string {
  if (index < 0 || index >= 64) {
    throw new RangeError(`Chỉ số ô ngoài phạm vi 0..63: ${index}`);
  }
  return `${fileChar(index)}${rankChar(index)}`;
}

export function fromAlgebraic(alg: string): number {
  const trimmed = alg.trim().toLowerCase();
  if (trimmed.length !== 2) {
    throw new Error(`Tọa độ đại số không hợp lệ: ${alg}`);
  }
  const file = trimmed.charCodeAt(0) - 97;
  const rank = trimmed.charCodeAt(1) - 49;
  return squareIndex(file, rank);
}

export function tryFromAlgebraic(alg: string | null | undefined): number | null {
  if (!alg) return null;
  const trimmed = alg.trim().toLowerCase();
  if (trimmed.length !== 2) return null;
  const file = trimmed.charCodeAt(0) - 97;
  const rank = trimmed.charCodeAt(1) - 49;
  if (!isValidCoord(file, rank)) return null;
  return rank * 8 + file;
}

export function moveToUci(move: Move): string {
  const base = `${toAlgebraic(move.from)}${toAlgebraic(move.to)}`;
  return move.promotion ? `${base}${move.promotion}` : base;
}

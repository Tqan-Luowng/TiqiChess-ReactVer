import {
  SQUARE_A1,
  SQUARE_A8,
  SQUARE_E1,
  SQUARE_E8,
  SQUARE_H1,
  SQUARE_H8,
  fromAlgebraic,
  isLightSquare,
  toAlgebraic,
} from './square.ts';
import {
  getPieceInfo,
  isValidPieceFenChar,
  oppositeColor,
  pieceOf,
  type Color,
  type Move,
  type PieceCode,
} from './types.ts';
import { Zobrist } from './zobrist.ts';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const CASTLE_WHITE_KING = 1;
export const CASTLE_WHITE_QUEEN = 2;
export const CASTLE_BLACK_KING = 4;
export const CASTLE_BLACK_QUEEN = 8;
export const CASTLE_ALL = 15;

const CASTLING_MASK = new Int32Array(64).fill(CASTLE_ALL);
function clearCastleMask(sq: number, bits: number): void {
  CASTLING_MASK[sq] = (CASTLING_MASK[sq] ?? CASTLE_ALL) & ~bits;
}
clearCastleMask(SQUARE_A1, CASTLE_WHITE_QUEEN);
clearCastleMask(SQUARE_H1, CASTLE_WHITE_KING);
clearCastleMask(SQUARE_E1, CASTLE_WHITE_KING | CASTLE_WHITE_QUEEN);
clearCastleMask(SQUARE_A8, CASTLE_BLACK_QUEEN);
clearCastleMask(SQUARE_H8, CASTLE_BLACK_KING);
clearCastleMask(SQUARE_E8, CASTLE_BLACK_KING | CASTLE_BLACK_QUEEN);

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

interface UndoState {
  movingPiece: PieceCode;
  capturedPiece: PieceCode | null;
  capturedSquare: number;
  castlingRights: number;
  enPassantSq: number;
  halfmoveClock: number;
  zobristKey: bigint;
}

export class Position {
  private readonly board: (PieceCode | null)[] = Array<PieceCode | null>(64).fill(null);
  private whiteKingSq = -1;
  private blackKingSq = -1;
  private sideToMove: Color = 'w';
  private castlingRights = 0;
  private enPassantSq = -1;
  private halfmoveClock = 0;
  private fullmoveNumber = 1;
  private zobristKey = 0n;
  private readonly undoStack: UndoState[] = [];

  static initial(): Position {
    return parseFen(START_FEN);
  }

  copy(): Position {
    const clone = new Position();
    for (let i = 0; i < 64; i++) {
      clone.board[i] = this.board[i] ?? null;
    }
    clone.whiteKingSq = this.whiteKingSq;
    clone.blackKingSq = this.blackKingSq;
    clone.sideToMove = this.sideToMove;
    clone.castlingRights = this.castlingRights;
    clone.enPassantSq = this.enPassantSq;
    clone.halfmoveClock = this.halfmoveClock;
    clone.fullmoveNumber = this.fullmoveNumber;
    clone.zobristKey = this.zobristKey;
    return clone;
  }

  getPiece(sq: number): PieceCode | null {
    return this.board[sq] ?? null;
  }

  setPiece(sq: number, piece: PieceCode | null): void {
    this.board[sq] = piece;
    if (piece === 'K') this.whiteKingSq = sq;
    else if (piece === 'k') this.blackKingSq = sq;
  }

  getSideToMove(): Color {
    return this.sideToMove;
  }

  setSideToMove(color: Color): void {
    this.sideToMove = color;
  }

  getCastlingRights(): number {
    return this.castlingRights;
  }

  setCastlingRights(rights: number): void {
    this.castlingRights = rights & CASTLE_ALL;
  }

  canCastle(flagBit: number): boolean {
    return (this.castlingRights & flagBit) !== 0;
  }

  getEnPassantSq(): number {
    return this.enPassantSq;
  }

  setEnPassantSq(sq: number): void {
    this.enPassantSq = sq;
  }

  getHalfmoveClock(): number {
    return this.halfmoveClock;
  }

  setHalfmoveClock(clock: number): void {
    this.halfmoveClock = clock;
  }

  getFullmoveNumber(): number {
    return this.fullmoveNumber;
  }

  setFullmoveNumber(num: number): void {
    this.fullmoveNumber = num;
  }

  getKingSquareIndex(color: Color): number {
    return color === 'w' ? this.whiteKingSq : this.blackKingSq;
  }

  getZobristKey(): bigint {
    return this.zobristKey;
  }

  refreshZobristKey(): void {
    this.zobristKey = this.computeZobristKey();
  }

  computeZobristKey(): bigint {
    let key = 0n;
    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (p) key ^= Zobrist.pieceSquare(p, sq);
    }
    if (this.sideToMove === 'b') key ^= Zobrist.blackToMove();
    key ^= Zobrist.castling(this.castlingRights);
    if (this.enPassantSq !== -1) key ^= Zobrist.enPassantFile(this.enPassantSq & 7);
    return key;
  }

  makeMove(move: Move): void {
    const { from, to, flag, promotion } = move;
    const movingPiece = this.board[from];
    if (!movingPiece) {
      throw new Error(`Không có quân tại ô xuất phát ${toAlgebraic(from)}`);
    }
    const mover = this.sideToMove;

    let capturedSq: number;
    let capturedPiece: PieceCode | null;
    if (flag === 'EN_PASSANT') {
      capturedSq = (from >>> 3) * 8 + (to & 7);
      capturedPiece = this.board[capturedSq] ?? null;
    } else {
      capturedSq = to;
      capturedPiece = this.board[to] ?? null;
    }

    this.undoStack.push({
      movingPiece,
      capturedPiece,
      capturedSquare: capturedSq,
      castlingRights: this.castlingRights,
      enPassantSq: this.enPassantSq,
      halfmoveClock: this.halfmoveClock,
      zobristKey: this.zobristKey,
    });

    let key = this.zobristKey;
    if (this.enPassantSq !== -1) key ^= Zobrist.enPassantFile(this.enPassantSq & 7);
    key ^= Zobrist.castling(this.castlingRights);
    key ^= Zobrist.pieceSquare(movingPiece, from);

    if (capturedPiece) {
      this.board[capturedSq] = null;
      key ^= Zobrist.pieceSquare(capturedPiece, capturedSq);
    }

    this.board[from] = null;
    const placedPiece = promotion ? pieceOf(mover, promotion) : movingPiece;
    this.board[to] = placedPiece;
    key ^= Zobrist.pieceSquare(placedPiece, to);

    if (getPieceInfo(movingPiece).type === 'k') {
      if (mover === 'w') this.whiteKingSq = to;
      else this.blackKingSq = to;

      if (flag === 'CASTLE_KING_SIDE') {
        if (mover === 'w') {
          this.board[5] = this.board[7] ?? null;
          this.board[7] = null;
          key ^= Zobrist.pieceSquare('R', 7) ^ Zobrist.pieceSquare('R', 5);
        } else {
          this.board[61] = this.board[63] ?? null;
          this.board[63] = null;
          key ^= Zobrist.pieceSquare('r', 63) ^ Zobrist.pieceSquare('r', 61);
        }
      } else if (flag === 'CASTLE_QUEEN_SIDE') {
        if (mover === 'w') {
          this.board[3] = this.board[0] ?? null;
          this.board[0] = null;
          key ^= Zobrist.pieceSquare('R', 0) ^ Zobrist.pieceSquare('R', 3);
        } else {
          this.board[59] = this.board[56] ?? null;
          this.board[56] = null;
          key ^= Zobrist.pieceSquare('r', 56) ^ Zobrist.pieceSquare('r', 59);
        }
      }
    }

    this.castlingRights &= (CASTLING_MASK[from] ?? CASTLE_ALL) & (CASTLING_MASK[to] ?? CASTLE_ALL);
    key ^= Zobrist.castling(this.castlingRights);

    if (flag === 'DOUBLE_PAWN_PUSH') {
      this.enPassantSq = (from + to) >>> 1;
      key ^= Zobrist.enPassantFile(this.enPassantSq & 7);
    } else {
      this.enPassantSq = -1;
    }

    if (getPieceInfo(movingPiece).type === 'p' || capturedPiece !== null) {
      this.halfmoveClock = 0;
    } else {
      this.halfmoveClock++;
    }

    if (mover === 'b') this.fullmoveNumber++;

    this.sideToMove = oppositeColor(mover);
    key ^= Zobrist.blackToMove();
    this.zobristKey = key;
  }

  unmakeMove(move: Move): void {
    const undo = this.undoStack.pop();
    if (!undo) {
      throw new Error('Không còn trạng thái undo để hoàn tác');
    }
    const mover = oppositeColor(this.sideToMove);
    const { from, to, flag } = move;

    this.sideToMove = mover;
    if (mover === 'b') this.fullmoveNumber--;
    this.castlingRights = undo.castlingRights;
    this.enPassantSq = undo.enPassantSq;
    this.halfmoveClock = undo.halfmoveClock;
    this.zobristKey = undo.zobristKey;

    this.board[to] = null;
    this.board[from] = undo.movingPiece;

    if (undo.capturedPiece) {
      this.board[undo.capturedSquare] = undo.capturedPiece;
    }

    if (getPieceInfo(undo.movingPiece).type === 'k') {
      if (mover === 'w') this.whiteKingSq = from;
      else this.blackKingSq = from;

      if (flag === 'CASTLE_KING_SIDE') {
        if (mover === 'w') {
          this.board[7] = this.board[5] ?? null;
          this.board[5] = null;
        } else {
          this.board[63] = this.board[61] ?? null;
          this.board[61] = null;
        }
      } else if (flag === 'CASTLE_QUEEN_SIDE') {
        if (mover === 'w') {
          this.board[0] = this.board[3] ?? null;
          this.board[3] = null;
        } else {
          this.board[56] = this.board[59] ?? null;
          this.board[59] = null;
        }
      }
    }
  }

  isSquareAttacked(targetSq: number, attackerColor: Color): boolean {
    const tf = targetSq & 7;
    const tr = targetSq >>> 3;

    const pawnSourceRank = attackerColor === 'w' ? tr - 1 : tr + 1;
    if (pawnSourceRank >= 0 && pawnSourceRank < 8) {
      const attackerPawn = pieceOf(attackerColor, 'p');
      if (tf > 0 && this.board[pawnSourceRank * 8 + (tf - 1)] === attackerPawn) return true;
      if (tf < 7 && this.board[pawnSourceRank * 8 + (tf + 1)] === attackerPawn) return true;
    }

    const attackerKnight = pieceOf(attackerColor, 'n');
    for (const [df, dr] of KNIGHT_DELTAS) {
      const nf = tf + df;
      const nr = tr + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && this.board[nr * 8 + nf] === attackerKnight) {
        return true;
      }
    }

    const attackerKing = pieceOf(attackerColor, 'k');
    for (const [df, dr] of KING_DELTAS) {
      const kf = tf + df;
      const kr = tr + dr;
      if (kf >= 0 && kf < 8 && kr >= 0 && kr < 8 && this.board[kr * 8 + kf] === attackerKing) {
        return true;
      }
    }

    const attackerRook = pieceOf(attackerColor, 'r');
    const attackerQueen = pieceOf(attackerColor, 'q');
    for (const [df, dr] of ORTHOGONAL_DIRS) {
      let f = tf + df;
      let r = tr + dr;
      while (f >= 0 && f < 8 && r >= 0 && r < 8) {
        const p = this.board[r * 8 + f];
        if (p) {
          if (p === attackerRook || p === attackerQueen) return true;
          break;
        }
        f += df;
        r += dr;
      }
    }

    const attackerBishop = pieceOf(attackerColor, 'b');
    for (const [df, dr] of DIAGONAL_DIRS) {
      let f = tf + df;
      let r = tr + dr;
      while (f >= 0 && f < 8 && r >= 0 && r < 8) {
        const p = this.board[r * 8 + f];
        if (p) {
          if (p === attackerBishop || p === attackerQueen) return true;
          break;
        }
        f += df;
        r += dr;
      }
    }

    return false;
  }

  isInCheck(color: Color): boolean {
    const kingSq = this.getKingSquareIndex(color);
    return kingSq >= 0 && this.isSquareAttacked(kingSq, oppositeColor(color));
  }

  hasInsufficientMaterial(): boolean {
    let knights = 0;
    let hasLightBishop = false;
    let hasDarkBishop = false;

    for (let sq = 0; sq < 64; sq++) {
      const p = this.board[sq];
      if (!p) continue;
      const type = getPieceInfo(p).type;
      if (type === 'k') continue;
      if (type === 'p' || type === 'r' || type === 'q') return false;
      if (type === 'n') {
        knights++;
      } else if (type === 'b') {
        if (isLightSquare(sq)) hasLightBishop = true;
        else hasDarkBishop = true;
      }
    }

    if (knights === 0 && !hasLightBishop && !hasDarkBishop) return true;
    if (knights === 1 && !hasLightBishop && !hasDarkBishop) return true;
    if (knights === 0 && !(hasLightBishop && hasDarkBishop)) return true;
    return false;
  }

  toFen(): string {
    return toFen(this);
  }
}

export function parseFen(fen: string): Position {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) {
    throw new Error(`FEN thiếu trường bắt buộc: ${fen}`);
  }
  const boardPart = parts[0]!;
  const sidePart = parts[1]!;
  const castlingPart = parts[2]!;
  const epPart = parts[3]!;

  const pos = new Position();
  const ranks = boardPart.split('/');
  if (ranks.length !== 8) {
    throw new Error(`FEN phải có đúng 8 hàng: ${fen}`);
  }

  for (let rIdx = 0; rIdx < 8; rIdx++) {
    const rank = 7 - rIdx;
    const rankStr = ranks[rIdx]!;
    let file = 0;
    for (let i = 0; i < rankStr.length; i++) {
      const c = rankStr[i]!;
      if (c >= '1' && c <= '8') {
        file += Number(c);
      } else {
        if (file >= 8) {
          throw new Error(`Hàng FEN vượt quá 8 cột: ${rankStr}`);
        }
        if (!isValidPieceFenChar(c)) {
          throw new Error(`Ký tự quân FEN không hợp lệ: ${c}`);
        }
        pos.setPiece(rank * 8 + file, c);
        file++;
      }
    }
    if (file !== 8) {
      throw new Error(`Hàng FEN không đủ 8 cột: ${rankStr}`);
    }
  }

  if (pos.getKingSquareIndex('w') < 0 || pos.getKingSquareIndex('b') < 0) {
    throw new Error(`FEN phải có đủ cả Vua Trắng và Vua Đen: ${fen}`);
  }

  const sideLower = sidePart.toLowerCase();
  if (sideLower !== 'w' && sideLower !== 'b') {
    throw new Error(`Màu FEN không hợp lệ: ${sidePart}`);
  }
  pos.setSideToMove(sideLower);

  let castling = 0;
  if (castlingPart !== '-') {
    for (const ch of castlingPart) {
      if (ch === 'K') castling |= CASTLE_WHITE_KING;
      else if (ch === 'Q') castling |= CASTLE_WHITE_QUEEN;
      else if (ch === 'k') castling |= CASTLE_BLACK_KING;
      else if (ch === 'q') castling |= CASTLE_BLACK_QUEEN;
      else throw new Error(`Ký tự nhập thành không hợp lệ: ${castlingPart}`);
    }
  }
  pos.setCastlingRights(castling);

  if (epPart === '-') {
    pos.setEnPassantSq(-1);
  } else {
    pos.setEnPassantSq(fromAlgebraic(epPart));
  }

  pos.setHalfmoveClock(parts[4] !== undefined ? Number.parseInt(parts[4], 10) || 0 : 0);
  pos.setFullmoveNumber(parts[5] !== undefined ? Math.max(1, Number.parseInt(parts[5], 10) || 1) : 1);
  pos.refreshZobristKey();
  return pos;
}

export function toFen(pos: Position): string {
  const rankStrings: string[] = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let file = 0; file < 8; file++) {
      const p = pos.getPiece(rank * 8 + file);
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        row += p;
      }
    }
    if (empty > 0) row += String(empty);
    rankStrings.push(row);
  }

  const cr = pos.getCastlingRights();
  let castlingStr = '';
  if (cr === 0) {
    castlingStr = '-';
  } else {
    if ((cr & CASTLE_WHITE_KING) !== 0) castlingStr += 'K';
    if ((cr & CASTLE_WHITE_QUEEN) !== 0) castlingStr += 'Q';
    if ((cr & CASTLE_BLACK_KING) !== 0) castlingStr += 'k';
    if ((cr & CASTLE_BLACK_QUEEN) !== 0) castlingStr += 'q';
  }

  const ep = pos.getEnPassantSq();
  const epStr = ep >= 0 ? toAlgebraic(ep) : '-';

  return `${rankStrings.join('/')} ${pos.getSideToMove()} ${castlingStr} ${epStr} ${pos.getHalfmoveClock()} ${pos.getFullmoveNumber()}`;
}

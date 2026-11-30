import { findLegalMoveByUci, generateLegalMoves, generateLegalMovesFrom } from './moveGenerator.js';
import { Position, START_FEN, parseFen } from './position.js';
import { parseSan, toSan } from './san.js';
import { fileOf, moveToUci, rankOf } from './square.js';
import {
  castleSideOf,
  type Color,
  type GameResult,
  type Move,
  type PlayedMove,
  type Termination,
} from './types.js';

export class Game {
  private readonly startFen: string;
  private readonly position: Position;
  private readonly moves: PlayedMove[] = [];
  private readonly redoTurnStack: PlayedMove[][] = [];
  private readonly repetitionCounts = new Map<bigint, number>();

  private result: GameResult = 'IN_PROGRESS';
  private termination: Termination | null = null;

  constructor(startFen: string = START_FEN) {
    this.startFen = startFen;
    this.position = parseFen(startFen);
    this.recordPositionHash(this.position.getZobristKey());
    this.evaluateAutomaticEndState();
  }

  private recordPositionHash(hash: bigint): void {
    this.repetitionCounts.set(hash, (this.repetitionCounts.get(hash) ?? 0) + 1);
  }

  getStartFen(): string {
    return this.startFen;
  }

  getPosition(): Position {
    return this.position;
  }

  getSideToMove(): Color {
    return this.position.getSideToMove();
  }

  getMoves(): readonly PlayedMove[] {
    return this.moves;
  }

  getLastMove(): PlayedMove | null {
    return this.moves.length === 0 ? null : (this.moves[this.moves.length - 1] ?? null);
  }

  getResult(): GameResult {
    return this.result;
  }

  getTermination(): Termination | null {
    return this.termination;
  }

  isOver(): boolean {
    return this.result !== 'IN_PROGRESS';
  }

  getLegalMoves(): Move[] {
    if (this.isOver()) return [];
    return generateLegalMoves(this.position);
  }

  getLegalMovesFrom(sq: number): Move[] {
    if (this.isOver()) return [];
    return generateLegalMovesFrom(this.position, sq);
  }

  playMove(move: Move, thinkTimeMs = 0): PlayedMove {
    return this.playMoveInternal(move, thinkTimeMs, true);
  }

  private playMoveInternal(move: Move, thinkTimeMs: number, clearRedoHistory: boolean): PlayedMove {
    if (this.isOver()) {
      throw new Error(`Ván đấu đã kết thúc: ${this.result} (${this.termination ?? ''})`);
    }
    const legalMoves = generateLegalMoves(this.position);
    const matched = legalMoves.find(
      (m) => m.from === move.from && m.to === move.to && m.promotion === move.promotion && m.flag === move.flag,
    );
    if (!matched) {
      throw new Error(`Nước đi không hợp lệ: ${moveToUci(move)}`);
    }
    if (clearRedoHistory) {
      this.redoTurnStack.length = 0;
    }

    const mover = this.position.getSideToMove();
    const movingPiece = this.position.getPiece(matched.from)!;
    const capturedPiece =
      matched.flag === 'EN_PASSANT'
        ? this.position.getPiece(rankOf(matched.from) * 8 + fileOf(matched.to))
        : this.position.getPiece(matched.to);

    const fenBefore = this.position.toFen();
    const san = toSan(this.position, matched, legalMoves);

    this.position.makeMove(matched);
    const fenAfter = this.position.toFen();
    this.recordPositionHash(this.position.getZobristKey());

    const inCheck = this.position.isInCheck(this.position.getSideToMove());
    this.evaluateAutomaticEndState();
    const isMate = this.termination === 'CHECKMATE';
    const promoChar = matched.promotion
      ? (matched.promotion.toUpperCase() as 'Q' | 'R' | 'B' | 'N')
      : null;

    const record: PlayedMove = {
      ply: this.moves.length + 1,
      side: mover,
      move: matched,
      movingPiece,
      uci: moveToUci(matched),
      san,
      fenBefore,
      fenAfter,
      legalMovesCountBefore: legalMoves.length,
      capturedPiece,
      check: inCheck,
      mate: isMate,
      castleSide: castleSideOf(matched),
      enPassant: matched.flag === 'EN_PASSANT',
      promotionChar: promoChar,
      thinkTimeMs: Math.max(0, thinkTimeMs),
    };
    this.moves.push(record);
    return record;
  }

  playUci(uci: string, thinkTimeMs = 0): PlayedMove {
    const legal = findLegalMoveByUci(this.position, uci);
    if (!legal) {
      throw new Error(`Nước UCI không hợp lệ ở thế cờ hiện tại: ${uci}`);
    }
    return this.playMove(legal, thinkTimeMs);
  }

  playSan(san: string, thinkTimeMs = 0): PlayedMove {
    const legal = parseSan(this.position, san);
    return this.playMove(legal, thinkTimeMs);
  }

  canUndoPly(): boolean {
    return (
      this.moves.length > 0 &&
      this.termination !== 'RESIGN' &&
      this.termination !== 'AGREED'
    );
  }

  undoLastPly(): PlayedMove | null {
    if (!this.canUndoPly()) return null;
    const currentHash = this.position.getZobristKey();
    const currentCount = this.repetitionCounts.get(currentHash) ?? 0;
    if (currentCount <= 1) this.repetitionCounts.delete(currentHash);
    else this.repetitionCounts.set(currentHash, currentCount - 1);

    const undone = this.moves.pop()!;
    this.position.unmakeMove(undone.move);

    this.result = 'IN_PROGRESS';
    this.termination = null;
    this.evaluateAutomaticEndState();
    return undone;
  }

  canUndoForPlayer(playerColor: Color, devTwoPlayer: boolean): boolean {
    if (!this.canUndoPly()) return false;
    if (devTwoPlayer) return true;
    return this.moves.some((pm) => pm.side === playerColor);
  }

  undoTurnForPlayer(playerColor: Color, devTwoPlayer: boolean): PlayedMove[] {
    if (!this.canUndoForPlayer(playerColor, devTwoPlayer)) return [];
    const undone: PlayedMove[] = [];

    if (devTwoPlayer) {
      const pm = this.undoLastPly();
      if (pm) undone.push(pm);
      if (undone.length > 0) this.redoTurnStack.push([...undone]);
      return undone;
    }

    while (this.canUndoPly()) {
      const popped = this.undoLastPly();
      if (!popped) break;
      undone.push(popped);
      if (popped.side === playerColor) break;
    }
    if (undone.length > 0) {
      this.redoTurnStack.push([...undone].reverse());
    }
    return undone;
  }

  canRedoTurn(): boolean {
    return this.redoTurnStack.length > 0 && !this.isOver();
  }

  redoLastTurn(): PlayedMove[] {
    if (!this.canRedoTurn()) return [];
    const turnToReplay = this.redoTurnStack.pop()!;
    const replayed: PlayedMove[] = [];
    for (const pm of turnToReplay) {
      if (this.isOver()) break;
      replayed.push(this.playMoveInternal(pm.move, pm.thinkTimeMs, false));
    }
    return replayed;
  }

  resign(resigningSide: Color): void {
    if (this.isOver()) return;
    this.redoTurnStack.length = 0;
    this.result = resigningSide === 'w' ? 'BLACK_WIN' : 'WHITE_WIN';
    this.termination = 'RESIGN';
  }

  agreeDraw(): void {
    if (this.isOver()) return;
    this.redoTurnStack.length = 0;
    this.result = 'DRAW';
    this.termination = 'AGREED';
  }

  cloneWithState(): Game {
    const g = new Game(this.startFen);
    for (const pm of this.moves) {
      g.playMoveInternal(pm.move, pm.thinkTimeMs, true);
    }
    if (this.termination === 'RESIGN') {
      g.resign(this.result === 'BLACK_WIN' ? 'w' : 'b');
    } else if (this.termination === 'AGREED') {
      g.agreeDraw();
    }
    return g;
  }

  private evaluateAutomaticEndState(): void {
    const legalReplies = generateLegalMoves(this.position);
    if (legalReplies.length === 0) {
      if (this.position.isInCheck(this.position.getSideToMove())) {
        this.result = this.position.getSideToMove() === 'w' ? 'BLACK_WIN' : 'WHITE_WIN';
        this.termination = 'CHECKMATE';
      } else {
        this.result = 'DRAW';
        this.termination = 'STALEMATE';
      }
      return;
    }

    if ((this.repetitionCounts.get(this.position.getZobristKey()) ?? 0) >= 3) {
      this.result = 'DRAW';
      this.termination = 'THREEFOLD';
      return;
    }

    if (this.position.getHalfmoveClock() >= 100) {
      this.result = 'DRAW';
      this.termination = 'FIFTY_MOVE';
      return;
    }

    if (this.position.hasInsufficientMaterial()) {
      this.result = 'DRAW';
      this.termination = 'INSUFFICIENT';
    }
  }
}

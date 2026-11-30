import {
  START_FEN,
  findLegalMoveByUci,
  generateLegalMoves,
  moveToUci,
  parseFen,
  toSan,
  type Move,
  type Position,
} from '../chess/index.ts';
import type { SandboxStep } from './types.ts';

export class SandboxExplorer {
  private anchorFen = START_FEN;
  private anchorLabel = 'Thế cờ hiện tại';
  private steps: SandboxStep[] = [];
  private cursor = 0;

  constructor(anchorPosition: Position | string, anchorLabel: string) {
    this.resetAnchor(anchorPosition, anchorLabel);
  }

  resetAnchor(anchorPosition: Position | string, label: string): void {
    this.anchorFen = typeof anchorPosition === 'string' ? anchorPosition : anchorPosition.toFen();
    this.anchorLabel = label || 'Thế cờ hiện tại';
    this.steps = [];
    this.cursor = 0;
  }

  getAnchorFen(): string {
    return this.anchorFen;
  }

  getAnchorLabel(): string {
    return this.anchorLabel;
  }

  getCurrentFen(): string {
    if (this.cursor <= 0 || this.steps.length === 0) {
      return this.anchorFen;
    }
    return this.steps[this.cursor - 1]!.fenAfter;
  }

  getCurrentPosition(): Position {
    return parseFen(this.getCurrentFen());
  }

  getLastPlayedStep(): SandboxStep | null {
    if (this.cursor <= 0 || this.steps.length === 0) return null;
    return this.steps[this.cursor - 1] ?? null;
  }

  getSteps(): readonly SandboxStep[] {
    return this.steps;
  }

  getCursor(): number {
    return this.cursor;
  }

  canStepBack(): boolean {
    return this.cursor > 0;
  }

  canStepForward(): boolean {
    return this.cursor < this.steps.length;
  }

  playMove(requested: Move): SandboxStep | null {
    const pos = this.getCurrentPosition();
    const legal = generateLegalMoves(pos);
    const reqUci = moveToUci(requested).toLowerCase();
    const matched = legal.find((c) => moveToUci(c).toLowerCase() === reqUci);
    if (!matched) return null;

    if (this.steps.length > this.cursor) {
      this.steps.length = this.cursor;
    }

    const fenBefore = pos.toFen();
    const san = toSan(pos, matched, legal);
    const mover = pos.getSideToMove();
    pos.makeMove(matched);
    const fenAfter = pos.toFen();

    const step: SandboxStep = {
      move: matched,
      uci: moveToUci(matched),
      san,
      mover,
      fenBefore,
      fenAfter,
      legalMovesBefore: legal.length,
    };
    this.steps.push(step);
    this.cursor = this.steps.length;
    return step;
  }

  playUci(uci: string): SandboxStep | null {
    if (!uci.trim()) return null;
    const pos = this.getCurrentPosition();
    const move = findLegalMoveByUci(pos, uci.trim());
    return move ? this.playMove(move) : null;
  }

  stepBack(): SandboxStep | null {
    if (!this.canStepBack()) return null;
    const undone = this.steps[this.cursor - 1] ?? null;
    this.cursor--;
    return undone;
  }

  stepForward(): SandboxStep | null {
    if (!this.canStepForward()) return null;
    const redone = this.steps[this.cursor] ?? null;
    this.cursor++;
    return redone;
  }

  resetToAnchor(): void {
    this.cursor = 0;
  }

  formatBranchNotation(): string {
    if (this.steps.length === 0) {
      return 'Chưa đi nước thử nào — kéo hoặc chạm quân bất kỳ (Trắng hoặc Đen) để thử biến.';
    }
    return this.steps
      .map((s, idx) => (idx === this.cursor - 1 ? `[${s.san}]` : s.san))
      .join(' → ');
  }
}

import {
  moveToUci,
  parseFen,
  type Color,
  type Move,
  type PlayedMove,
  type Position,
} from '../chess/index.js';

export type MoveClassificationCode =
  | 'BRILLIANT'
  | 'GREAT'
  | 'BEST'
  | 'EXCELLENT'
  | 'GOOD'
  | 'BOOK'
  | 'FORCED'
  | 'INACCURACY'
  | 'MISTAKE'
  | 'MISS'
  | 'BLUNDER';

export interface ClassificationMeta {
  readonly code: MoveClassificationCode;
  readonly englishName: string;
  readonly vietnameseLabel: string;
  readonly badgeColorHex: string;
  readonly symbol: string;
  readonly optimalOrTheory: boolean;
}

export const MOVE_CLASSIFICATION_META: Record<MoveClassificationCode, ClassificationMeta> = {
  BRILLIANT: {
    code: 'BRILLIANT',
    englishName: 'Brilliant',
    vietnameseLabel: 'Thí quân xuất sắc',
    badgeColorHex: '#1baca6',
    symbol: '!!',
    optimalOrTheory: true,
  },
  GREAT: {
    code: 'GREAT',
    englishName: 'Great',
    vietnameseLabel: 'Nước xuất sắc',
    badgeColorHex: '#5c8bb0',
    symbol: '!',
    optimalOrTheory: true,
  },
  BEST: {
    code: 'BEST',
    englishName: 'Best',
    vietnameseLabel: 'Nước tốt nhất',
    badgeColorHex: '#81b64c',
    symbol: '★',
    optimalOrTheory: true,
  },
  EXCELLENT: {
    code: 'EXCELLENT',
    englishName: 'Excellent',
    vietnameseLabel: 'Rất tốt',
    badgeColorHex: '#96bc4b',
    symbol: '✓',
    optimalOrTheory: false,
  },
  GOOD: {
    code: 'GOOD',
    englishName: 'Good',
    vietnameseLabel: 'Tốt',
    badgeColorHex: '#97af8b',
    symbol: '•',
    optimalOrTheory: false,
  },
  BOOK: {
    code: 'BOOK',
    englishName: 'Book',
    vietnameseLabel: 'Lý thuyết khai cuộc',
    badgeColorHex: '#a88865',
    symbol: 'Bk',
    optimalOrTheory: true,
  },
  FORCED: {
    code: 'FORCED',
    englishName: 'Forced',
    vietnameseLabel: 'Nước bắt buộc',
    badgeColorHex: '#8b949e',
    symbol: '→',
    optimalOrTheory: true,
  },
  INACCURACY: {
    code: 'INACCURACY',
    englishName: 'Inaccuracy',
    vietnameseLabel: 'Chưa chính xác',
    badgeColorHex: '#f7c631',
    symbol: '?!',
    optimalOrTheory: false,
  },
  MISTAKE: {
    code: 'MISTAKE',
    englishName: 'Mistake',
    vietnameseLabel: 'Sai lầm',
    badgeColorHex: '#e58f2a',
    symbol: '?',
    optimalOrTheory: false,
  },
  MISS: {
    code: 'MISS',
    englishName: 'Miss',
    vietnameseLabel: 'Bỏ lỡ cơ hội',
    badgeColorHex: '#ff7769',
    symbol: '✕',
    optimalOrTheory: false,
  },
  BLUNDER: {
    code: 'BLUNDER',
    englishName: 'Blunder',
    vietnameseLabel: 'Nước ngớ ngẩn',
    badgeColorHex: '#ca3431',
    symbol: '??',
    optimalOrTheory: false,
  },
};

export interface AnalyzedMove {
  readonly ply: number;
  readonly evalBeforeWhiteCp: number;
  readonly evalAfterWhiteCp: number;
  readonly whiteMateInAfter: number | null;
  readonly bestMoveUci: string | null;
  readonly winPctLoss: number;
  readonly moveAccuracy: number;
  readonly classification: MoveClassificationCode;
}

export interface GameAnalysisResult {
  readonly openingName: string | null;
  readonly whiteAccuracy: number;
  readonly blackAccuracy: number;
  readonly whiteCounts: Record<MoveClassificationCode, number>;
  readonly blackCounts: Record<MoveClassificationCode, number>;
  readonly analyzedMoves: AnalyzedMove[];
  readonly engineAvailable: boolean;
}

export function createEmptyClassificationCounts(): Record<MoveClassificationCode, number> {
  return {
    BRILLIANT: 0,
    GREAT: 0,
    BEST: 0,
    EXCELLENT: 0,
    GOOD: 0,
    BOOK: 0,
    FORCED: 0,
    INACCURACY: 0,
    MISTAKE: 0,
    MISS: 0,
    BLUNDER: 0,
  };
}

export interface PvLineDto {
  readonly rank: number;
  readonly whiteCp: number;
  readonly whiteMateIn: number | null;
  readonly evalBadge: string;
  readonly firstMoveUci: string;
  readonly firstMoveSan: string;
  readonly firstFrom: string;
  readonly firstTo: string;
  readonly uciMoves: string[];
  readonly sanMoves: string[];
  readonly formattedLine: string;
}

export interface SandboxAnalysisDto {
  readonly targetFen: string;
  readonly sideToMove: Color;
  readonly whiteCp: number;
  readonly whiteMateIn: number | null;
  readonly evalBadge: string;
  readonly whiteWinPct: number;
  readonly testedMoveClass: MoveClassificationCode | null;
  readonly verdictTitle: string;
  readonly tacticalSummary: string;
  readonly detailNote: string;
  readonly lines: PvLineDto[];
  readonly engineAvailable: boolean;
}

export interface LiveMoveVerdictDto {
  readonly classification: MoveClassificationCode;
  readonly symbol: string;
  readonly vietnameseLabel: string;
  readonly badgeColorHex: string;
  readonly bestMoveUci: string;
  readonly bestMoveSan: string;
  readonly openingName: string | null;
  readonly feedbackLine: string;
}

export interface SandboxStep {
  readonly move: Move;
  readonly uci: string;
  readonly san: string;
  readonly mover: Color;
  readonly fenBefore: string;
  readonly fenAfter: string;
  readonly legalMovesBefore: number;
}

export type { PlayedMove, Position };

export function parsePositionSafe(fen: string): Position {
  return parseFen(fen);
}

export function moveUciOf(move: Move): string {
  return moveToUci(move);
}

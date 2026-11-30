import type {
  GameAnalysisResult,
  LiveMoveVerdictDto,
  MoveClassificationCode,
  SandboxAnalysisDto,
} from '../shared/analysis/index.ts';
import type { BotLevel } from '../shared/bots/botCatalog.ts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '/api';

export interface HealthResponseDto {
  status: 'ok' | 'degraded';
  stockfishAvailable: boolean;
  engineName: string;
  message: string;
}

export interface BotsResponseDto {
  stockfishAvailable: boolean;
  bots: BotLevel[];
}

export interface BotMoveRequestDto {
  fen: string;
  startFen: string;
  movesUci: string[];
  botLevelId: number;
}

export interface BotMoveResponseDto {
  moveUci: string;
  san: string;
  thinkTimeMs: number;
  engineMode: 'stockfish-classic' | 'stockfish-upgraded' | 'heuristic-fallback';
}

export interface OfferDrawResponseDto {
  accepted: boolean;
  cpWhite: number;
  reason: string;
}

export interface LiveMoveRequestDto {
  fenBefore: string;
  fenAfter: string;
  moveUci: string;
  san: string;
  ply: number;
  legalMovesCountBefore: number;
  stillInOpeningTheory: boolean;
  isMate: boolean;
  prevOpponentClassification: MoveClassificationCode | null;
}

export interface SandboxAnalysisRequestDto {
  targetFen: string;
  lastStep?: {
    uci: string;
    san: string;
    mover: 'w' | 'b';
    fenBefore: string;
    fenAfter: string;
    legalMovesBefore: number;
  } | null;
}

export interface FullReviewRequestDto {
  startFen: string;
  moves: Array<{
    ply: number;
    uci: string;
    san: string;
    fenBefore: string;
    fenAfter: string;
    legalMovesCountBefore: number;
    isMate: boolean;
  }>;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!response.ok) {
    let message = `Lỗi máy chủ (HTTP ${response.status})`;
    try {
      const errBody = (await response.json()) as { error?: string };
      if (errBody.error) message = errBody.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export const tiqiApi = {
  getHealth: () => requestJson<HealthResponseDto>('/health'),
  listBots: () => requestJson<BotsResponseDto>('/bots'),
  computeBotMove: (payload: BotMoveRequestDto) =>
    requestJson<BotMoveResponseDto>('/match/bot-move', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  offerDraw: (payload: { fen: string; movesCount: number }) =>
    requestJson<OfferDrawResponseDto>('/match/offer-draw', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  evaluateLiveMove: (payload: LiveMoveRequestDto) =>
    requestJson<LiveMoveVerdictDto>('/analysis/live-move', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  analyzeSandbox: (payload: SandboxAnalysisRequestDto) =>
    requestJson<SandboxAnalysisDto>('/analysis/sandbox', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  analyzeFullReview: (payload: FullReviewRequestDto) =>
    requestJson<GameAnalysisResult>('/analysis/review', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

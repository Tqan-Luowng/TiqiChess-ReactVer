import type { PieceType } from '../chess/index.js';

export type BotGroup = 'CLASSIC' | 'UPGRADED' | 'FALLBACK';

export interface AdvancedBotProfile {
  readonly levelId: number;
  readonly displayName: string;
  readonly approxElo: number;
  readonly iconPiece: PieceType;
  readonly description: string;
  readonly maxBookPly: number;
  readonly searchDepth: number;
  readonly moveTimeMs: number;
  readonly multiPvCount: number;
  readonly temperatureCp: number;
  readonly normalCapCp: number;
  readonly oversightProbability: number;
  readonly oversightMinDropCp: number;
  readonly oversightCapCp: number;
}

export interface BotLevel {
  readonly levelId: number;
  readonly name: string;
  readonly group: BotGroup;
  readonly approxElo: number;
  readonly description: string;
  readonly iconPiece: PieceType;
  readonly engineOptions: string;
  readonly moveTimeMs: number;
  readonly depthLimit: number;
  readonly tier: number;
}

export const ADVANCED_BOT_PROFILES: readonly AdvancedBotProfile[] = [
  {
    levelId: 11,
    displayName: 'Tập sự+',
    approxElo: 650,
    iconPiece: 'p',
    description:
      'MultiPV 20 (depth 2) + chống lỗi máy hỏng — đánh tự nhiên, dễ mắc sai sót chiến thuật 1–2 nước.',
    maxBookPly: 2,
    searchDepth: 2,
    moveTimeMs: 0,
    multiPvCount: 20,
    temperatureCp: 145.0,
    normalCapCp: 220,
    oversightProbability: 0.28,
    oversightMinDropCp: 120,
    oversightCapCp: 540,
  },
  {
    levelId: 12,
    displayName: 'Dễ+',
    approxElo: 1100,
    iconPiece: 'n',
    description: 'MultiPV 16 (depth 3) + khai cuộc 4 ply — đánh chủ động hơn nhưng vẫn hở chiến thuật.',
    maxBookPly: 4,
    searchDepth: 3,
    moveTimeMs: 0,
    multiPvCount: 16,
    temperatureCp: 98.0,
    normalCapCp: 165,
    oversightProbability: 0.22,
    oversightMinDropCp: 105,
    oversightCapCp: 400,
  },
  {
    levelId: 13,
    displayName: 'Trung bình+',
    approxElo: 1450,
    iconPiece: 'b',
    description:
      'MultiPV 11 (depth 5) + khai cuộc 6 ply — giữ thế chắc chắn, sai số trung cuộc mức câu lạc bộ.',
    maxBookPly: 6,
    searchDepth: 5,
    moveTimeMs: 0,
    multiPvCount: 11,
    temperatureCp: 54.0,
    normalCapCp: 98,
    oversightProbability: 0.11,
    oversightMinDropCp: 75,
    oversightCapCp: 240,
  },
  {
    levelId: 14,
    displayName: 'Khá+',
    approxElo: 1800,
    iconPiece: 'r',
    description:
      'MultiPV 6 (depth 10) + khai cuộc 8 ply — phối hợp sắc bén, ít khi bỏ sót đòn chiến thuật.',
    maxBookPly: 8,
    searchDepth: 10,
    moveTimeMs: 0,
    multiPvCount: 6,
    temperatureCp: 25.0,
    normalCapCp: 48,
    oversightProbability: 0.035,
    oversightMinDropCp: 50,
    oversightCapCp: 125,
  },
  {
    levelId: 15,
    displayName: 'Khó+',
    approxElo: 2200,
    iconPiece: 'q',
    description:
      'MultiPV 4 (depth 14) + khai cuộc 12 ply — tính toán sâu và kiểm soát thế trận chặt chẽ.',
    maxBookPly: 12,
    searchDepth: 14,
    moveTimeMs: 0,
    multiPvCount: 4,
    temperatureCp: 11.0,
    normalCapCp: 22,
    oversightProbability: 0.0,
    oversightMinDropCp: 0,
    oversightCapCp: 22,
  },
  {
    levelId: 16,
    displayName: 'Bậc thầy+',
    approxElo: 2750,
    iconPiece: 'k',
    description:
      'Khai cuộc ECO 14 ply + Stockfish 19 tối đa (1400ms) không giới hạn sức mạnh.',
    maxBookPly: 14,
    searchDepth: 0,
    moveTimeMs: 1400,
    multiPvCount: 1,
    temperatureCp: 0.0,
    normalCapCp: 0,
    oversightProbability: 0.0,
    oversightMinDropCp: 0,
    oversightCapCp: 0,
  },
];

export const BOT_LEVEL_CATALOG: readonly BotLevel[] = [
  {
    levelId: 0,
    name: 'Ngẫu nhiên',
    group: 'FALLBACK',
    approxElo: 400,
    description: 'Chế độ ngẫu nhiên dự phòng khi không có Stockfish.',
    iconPiece: 'p',
    engineOptions: '',
    moveTimeMs: 50,
    depthLimit: 1,
    tier: 1,
  },
  // Classic Stockfish 1..6
  {
    levelId: 1,
    name: 'Người mới',
    group: 'CLASSIC',
    approxElo: 800,
    description: 'Skill Level 0 (depth 1) — đi nước ngắn, dễ mắc sai sót, phù hợp làm quen.',
    iconPiece: 'p',
    engineOptions: 'Skill Level=0',
    moveTimeMs: 0,
    depthLimit: 1,
    tier: 1,
  },
  {
    levelId: 2,
    name: 'Dễ',
    group: 'CLASSIC',
    approxElo: 1100,
    description: 'Skill Level 3 (100ms) — biết phát triển cơ bản nhưng vẫn hở chiến thuật.',
    iconPiece: 'n',
    engineOptions: 'Skill Level=3',
    moveTimeMs: 100,
    depthLimit: 0,
    tier: 2,
  },
  {
    levelId: 3,
    name: 'Trung bình',
    group: 'CLASSIC',
    approxElo: 1400,
    description: 'UCI Elo 1400 (300ms) — chơi cân bằng, biết trừng phạt nước bỏ quân.',
    iconPiece: 'b',
    engineOptions: 'UCI_LimitStrength=true;UCI_Elo=1400',
    moveTimeMs: 300,
    depthLimit: 0,
    tier: 3,
  },
  {
    levelId: 4,
    name: 'Khá',
    group: 'CLASSIC',
    approxElo: 1800,
    description: 'UCI Elo 1800 (500ms) — phối hợp trung cuộc sắc nét, áp lực liên tục.',
    iconPiece: 'r',
    engineOptions: 'UCI_LimitStrength=true;UCI_Elo=1800',
    moveTimeMs: 500,
    depthLimit: 0,
    tier: 4,
  },
  {
    levelId: 5,
    name: 'Khó',
    group: 'CLASSIC',
    approxElo: 2200,
    description: 'UCI Elo 2200 (800ms) — trình độ kiện tướng, tính toán chặt chẽ.',
    iconPiece: 'q',
    engineOptions: 'UCI_LimitStrength=true;UCI_Elo=2200',
    moveTimeMs: 800,
    depthLimit: 0,
    tier: 5,
  },
  {
    levelId: 6,
    name: 'Bậc thầy',
    group: 'CLASSIC',
    approxElo: 2700,
    description: 'Stockfish 19 tối đa (1500ms) — sức mạnh cao nhất không giới hạn.',
    iconPiece: 'k',
    engineOptions: 'UCI_LimitStrength=false;Skill Level=20',
    moveTimeMs: 1500,
    depthLimit: 0,
    tier: 6,
  },
  // Upgraded MultiPV 11..16
  ...ADVANCED_BOT_PROFILES.map((p) => ({
    levelId: p.levelId,
    name: p.displayName,
    group: 'UPGRADED' as const,
    approxElo: p.approxElo,
    description: p.description,
    iconPiece: p.iconPiece,
    engineOptions: 'UCI_LimitStrength=false;Skill Level=20',
    moveTimeMs: p.moveTimeMs,
    depthLimit: p.searchDepth,
    tier: Math.max(1, Math.min(6, p.levelId - 10)),
  })),
];

export function findBotLevelById(levelId: number): BotLevel | undefined {
  return BOT_LEVEL_CATALOG.find((b) => b.levelId === levelId);
}

export function findAdvancedProfile(levelId: number): AdvancedBotProfile | undefined {
  return ADVANCED_BOT_PROFILES.find((p) => p.levelId === levelId);
}

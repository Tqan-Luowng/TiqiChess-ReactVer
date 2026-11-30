import { z } from 'zod';

export const MoveClassificationSchema = z.enum([
  'BRILLIANT',
  'GREAT',
  'BEST',
  'EXCELLENT',
  'GOOD',
  'BOOK',
  'FORCED',
  'INACCURACY',
  'MISTAKE',
  'MISS',
  'BLUNDER',
]);

export const BotMoveRequestSchema = z.object({
  fen: z.string().min(10),
  startFen: z.string().min(10),
  movesUci: z.array(z.string()),
  botLevelId: z.number().int(),
});

export type BotMoveRequest = z.infer<typeof BotMoveRequestSchema>;

export const OfferDrawRequestSchema = z.object({
  fen: z.string().min(10),
  movesCount: z.number().int().min(0),
});

export type OfferDrawRequest = z.infer<typeof OfferDrawRequestSchema>;

export const LiveMoveRequestSchema = z.object({
  fenBefore: z.string().min(10),
  fenAfter: z.string().min(10),
  moveUci: z.string().min(4).max(5),
  san: z.string().min(1),
  ply: z.number().int().min(1),
  legalMovesCountBefore: z.number().int().min(1),
  stillInOpeningTheory: z.boolean(),
  isMate: z.boolean().optional().default(false),
  prevOpponentClassification: MoveClassificationSchema.nullable().optional().default(null),
});

export type LiveMoveRequest = z.infer<typeof LiveMoveRequestSchema>;

export const SandboxStepInputSchema = z.object({
  uci: z.string().min(4).max(5),
  san: z.string().min(1),
  mover: z.enum(['w', 'b']),
  fenBefore: z.string().min(10),
  fenAfter: z.string().min(10),
  legalMovesBefore: z.number().int().min(1),
});

export const SandboxAnalysisRequestSchema = z.object({
  targetFen: z.string().min(10),
  lastStep: SandboxStepInputSchema.nullable().optional().default(null),
});

export type SandboxAnalysisRequest = z.infer<typeof SandboxAnalysisRequestSchema>;

export const FullReviewMoveInputSchema = z.object({
  ply: z.number().int().min(1),
  uci: z.string().min(4).max(5),
  san: z.string().min(1),
  fenBefore: z.string().min(10),
  fenAfter: z.string().min(10),
  legalMovesCountBefore: z.number().int().min(1),
  isMate: z.boolean(),
});

export const FullReviewRequestSchema = z.object({
  startFen: z.string().min(10),
  moves: z.array(FullReviewMoveInputSchema),
});

export type FullReviewRequest = z.infer<typeof FullReviewRequestSchema>;

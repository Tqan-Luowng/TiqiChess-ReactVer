import { expectedPointsFromCp, expectedPointsLoss } from './accuracyCalculator.ts';
import type { MoveClassificationCode } from './types.ts';

export const GREAT_SECOND_LINE_GAP_EP = 0.1;
export const BRILLIANT_MAX_EP_LOSS = 0.02;
export const EXCELLENT_MAX_EP_LOSS = 0.02;
export const GOOD_MAX_EP_LOSS = 0.05;
export const INACCURACY_MAX_EP_LOSS = 0.1;
export const MISTAKE_MAX_EP_LOSS = 0.2;
export const MISS_MIN_EP_LOSS = 0.1;

export interface ClassifyV2Input {
  readonly playedUci: string | null;
  readonly bestMoveUci: string | null;
  readonly legalMovesCountBefore: number;
  readonly epBeforeForMover: number;
  readonly epAfterForMover: number;
  readonly secondBestEpBeforeMover: number | null;
  readonly mateBeforeForMover: number | null;
  readonly mateAfterForMover: number | null;
  readonly isBookMove: boolean;
  readonly isMaterialSacrifice: boolean;
  readonly opponentPrevClass: MoveClassificationCode | null;
}

export function classifyMoveV2(input: ClassifyV2Input): MoveClassificationCode {
  const isBestMove =
    input.playedUci !== null &&
    input.bestMoveUci !== null &&
    input.playedUci.trim().toLowerCase() === input.bestMoveUci.trim().toLowerCase();

  const epLoss = expectedPointsLoss(input.epBeforeForMover, input.epAfterForMover, isBestMove);

  if (input.isBookMove && epLoss <= GOOD_MAX_EP_LOSS) {
    return 'BOOK';
  }

  if (input.legalMovesCountBefore === 1) {
    return 'FORCED';
  }

  if (
    input.isMaterialSacrifice &&
    (isBestMove || epLoss <= BRILLIANT_MAX_EP_LOSS) &&
    input.epBeforeForMover <= 0.88 &&
    input.epAfterForMover >= 0.45
  ) {
    const standsOut =
      input.secondBestEpBeforeMover === null ||
      input.epBeforeForMover - input.secondBestEpBeforeMover >= 0.05;
    if (standsOut) {
      return 'BRILLIANT';
    }
  }

  if (isBestMove) {
    if (
      input.secondBestEpBeforeMover !== null &&
      input.epBeforeForMover - input.secondBestEpBeforeMover >= GREAT_SECOND_LINE_GAP_EP &&
      input.epBeforeForMover >= 0.18 &&
      input.secondBestEpBeforeMover <= 0.85
    ) {
      return 'GREAT';
    }
    return 'BEST';
  }

  const missedForcedMate =
    input.mateBeforeForMover !== null &&
    input.mateBeforeForMover > 0 &&
    (input.mateAfterForMover === null || input.mateAfterForMover <= 0) &&
    epLoss >= GOOD_MAX_EP_LOSS;

  const opponentJustErred =
    input.opponentPrevClass === 'BLUNDER' || input.opponentPrevClass === 'MISTAKE';

  if (
    missedForcedMate ||
    (opponentJustErred && epLoss >= MISS_MIN_EP_LOSS && input.epBeforeForMover >= 0.55)
  ) {
    return 'MISS';
  }

  const walkedIntoForcedMate =
    (input.mateBeforeForMover === null || input.mateBeforeForMover >= 0) &&
    input.mateAfterForMover !== null &&
    input.mateAfterForMover < 0 &&
    input.epBeforeForMover >= 0.35;

  if (walkedIntoForcedMate || epLoss > MISTAKE_MAX_EP_LOSS) {
    return 'BLUNDER';
  }

  if (epLoss > INACCURACY_MAX_EP_LOSS) return 'MISTAKE';
  if (epLoss > GOOD_MAX_EP_LOSS) return 'INACCURACY';
  if (epLoss > EXCELLENT_MAX_EP_LOSS) return 'GOOD';
  return 'EXCELLENT';
}

export function classifyFromCp(params: {
  playedUci: string;
  bestMoveUci: string | null;
  legalMovesCountBefore: number;
  cpBeforeForMover: number;
  cpAfterForMover: number;
  secondBestCpBeforeMover: number | null;
  opponentPrevClass: MoveClassificationCode | null;
}): MoveClassificationCode {
  return classifyMoveV2({
    playedUci: params.playedUci,
    bestMoveUci: params.bestMoveUci,
    legalMovesCountBefore: params.legalMovesCountBefore,
    epBeforeForMover: expectedPointsFromCp(params.cpBeforeForMover),
    epAfterForMover: expectedPointsFromCp(params.cpAfterForMover),
    secondBestEpBeforeMover:
      params.secondBestCpBeforeMover !== null
        ? expectedPointsFromCp(params.secondBestCpBeforeMover)
        : null,
    mateBeforeForMover: null,
    mateAfterForMover: null,
    isBookMove: false,
    isMaterialSacrifice: false,
    opponentPrevClass: params.opponentPrevClass,
  });
}

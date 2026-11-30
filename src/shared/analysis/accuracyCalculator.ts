export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

const WIN_PCT_MULTIPLIER = -0.00368208;

export function winPercentFromCp(cpFromMoverPerspective: number): number {
  const clampedCp = clamp(cpFromMoverPerspective, -10_000, 10_000);
  const pct = 50.0 + 50.0 * (2.0 / (1.0 + Math.exp(WIN_PCT_MULTIPLIER * clampedCp)) - 1.0);
  return clamp(pct, 0.0, 100.0);
}

export function expectedPointsFromCp(cpFromMoverPerspective: number): number {
  return winPercentFromCp(cpFromMoverPerspective) / 100.0;
}

export function expectedPointsLoss(
  epBeforeForMover: number,
  epAfterForMover: number,
  isBestMove: boolean,
): number {
  if (isBestMove) return 0.0;
  return clamp(epBeforeForMover - epAfterForMover, 0.0, 1.0);
}

export function moveAccuracy(winPctLoss: number): number {
  if (winPctLoss <= 0.0001) return 100.0;
  const raw = 103.1668 * Math.exp(-0.04354 * Math.max(0.0, winPctLoss)) - 3.1669;
  return clamp(raw, 0.0, 100.0);
}

export function moveAccuracyFromEpLoss(epLoss: number): number {
  return moveAccuracy(Math.max(0.0, epLoss) * 100.0);
}

function computeWindowVolatility(epSeries: readonly number[], center: number): number {
  const start = Math.max(0, center - 2);
  const end = Math.min(epSeries.length - 1, center + 2);
  const count = end - start + 1;
  if (count <= 1) return 1.0;

  let mean = 0.0;
  for (let i = start; i <= end; i++) {
    mean += (epSeries[i] ?? 0.5) * 100.0;
  }
  mean /= count;

  let variance = 0.0;
  for (let i = start; i <= end; i++) {
    const diff = (epSeries[i] ?? 0.5) * 100.0 - mean;
    variance += diff * diff;
  }
  const stdDev = Math.sqrt(variance / count);
  return clamp(stdDev, 0.5, 12.0);
}

function round1(val: number): number {
  return Math.round(val * 10.0) / 10.0;
}

export function gameAccuracyCaps2(
  moveAccuracies: readonly number[],
  whiteEpSeries: readonly number[] | null,
): number {
  if (moveAccuracies.length === 0) return 100.0;
  const n = moveAccuracies.length;
  if (n === 1) return round1(moveAccuracies[0]!);

  let weightedSum = 0.0;
  let totalWeight = 0.0;
  for (let i = 0; i < n; i++) {
    const weight =
      whiteEpSeries && whiteEpSeries.length === n
        ? computeWindowVolatility(whiteEpSeries, i)
        : 1.0;
    weightedSum += moveAccuracies[i]! * weight;
    totalWeight += weight;
  }
  const weightedMean = totalWeight > 0 ? weightedSum / totalWeight : 100.0;

  let invSum = 0.0;
  for (const acc of moveAccuracies) {
    invSum += 1.0 / Math.max(2.0, acc);
  }
  const harmonicMean = n / invSum;

  const combined = 0.55 * weightedMean + 0.45 * harmonicMean;
  return round1(clamp(combined, 0.0, 100.0));
}

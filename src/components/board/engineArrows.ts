import type { EngineArrow } from './BoardAnnotationsOverlay.tsx';
import type { PvLineDto } from '../../shared/analysis/index.ts';
import { tryFromAlgebraic } from '../../shared/chess/index.ts';

export function buildTopEngineArrows(
  lines: readonly PvLineDto[] | undefined,
  suppressed: boolean,
): EngineArrow[] {
  if (suppressed || !lines || lines.length === 0) return [];
  const out: EngineArrow[] = [];
  const l1 = lines[0];
  const l2 = lines[1];
  const f1 = l1 ? tryFromAlgebraic(l1.firstFrom) : null;
  const t1 = l1 ? tryFromAlgebraic(l1.firstTo) : null;
  if (f1 !== null && t1 !== null) out.push({ from: f1, to: t1, color: '#27c278' });
  const f2 = l2 ? tryFromAlgebraic(l2.firstFrom) : null;
  const t2 = l2 ? tryFromAlgebraic(l2.firstTo) : null;
  if (f2 !== null && t2 !== null) out.push({ from: f2, to: t2, color: '#4da6e8', dashed: true });
  return out;
}

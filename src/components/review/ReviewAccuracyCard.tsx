import {
  MOVE_CLASSIFICATION_META,
  type GameAnalysisResult,
  type MoveClassificationCode,
} from '../../shared/analysis/index.ts';

const DISPLAY_ORDER: readonly MoveClassificationCode[] = [
  'BRILLIANT',
  'GREAT',
  'BEST',
  'INACCURACY',
  'MISTAKE',
  'MISS',
  'BLUNDER',
];

export function ReviewAccuracyCard({ analysis }: { analysis: GameAnalysisResult }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-3">
      <div className="flex flex-wrap gap-2">
        <span className="font-notation rounded border border-[#d49b38]/40 bg-[#241e14] px-2.5 py-1 text-xs font-bold text-[#e8be6c]">
          Trắng: {analysis.whiteAccuracy.toFixed(1)}%
        </span>
        <span className="font-notation rounded border border-[#d49b38]/40 bg-[#241e14] px-2.5 py-1 text-xs font-bold text-[#e8be6c]">
          Đen: {analysis.blackAccuracy.toFixed(1)}%
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {DISPLAY_ORDER.map((code) => {
          const w = analysis.whiteCounts[code] ?? 0;
          const b = analysis.blackCounts[code] ?? 0;
          if (w + b === 0) return null;
          const meta = MOVE_CLASSIFICATION_META[code];
          return (
            <span
              key={code}
              style={{ borderColor: meta.badgeColorHex, color: meta.badgeColorHex }}
              className="rounded border bg-[#1a1815] px-2 py-0.5 text-[11px] font-semibold"
            >
              {meta.symbol} {meta.vietnameseLabel}: {w}/{b}
            </span>
          );
        })}
      </div>
    </div>
  );
}

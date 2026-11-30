import {
  MOVE_CLASSIFICATION_META,
  type AnalyzedMove,
} from '../../shared/analysis/index.ts';
import type { PlayedMove } from '../../shared/chess/index.ts';
import { EmptyState } from '../ui/StateNotice.tsx';

interface ReviewPlyListProps {
  moves: readonly PlayedMove[];
  analyzedMoves: readonly AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export function ReviewPlyList({
  moves,
  analyzedMoves,
  currentPly,
  onSelectPly,
}: ReviewPlyListProps) {
  if (moves.length === 0) {
    return (
      <EmptyState
        title="Biên bản trống"
        description="Ván đấu này chưa có nước đi nào để duyệt."
      />
    );
  }

  return (
    <div className="max-h-56 overflow-y-auto rounded-lg border border-[#f3efe6]/10 bg-[#141210]">
      {moves.map((pm, idx) => {
        const ply = idx + 1;
        const moveNo = Math.floor(idx / 2) + 1;
        const prefix = pm.side === 'w' ? `${moveNo}. ` : `${moveNo}... `;
        const am = analyzedMoves.find((a) => a.ply === ply);
        const meta = am ? MOVE_CLASSIFICATION_META[am.classification] : null;
        const isActive = ply === currentPly;

        return (
          <button
            key={ply}
            type="button"
            onClick={() => onSelectPly(ply)}
            className={`flex min-h-11 w-full items-center justify-between gap-2 border-b border-[#f3efe6]/5 px-3 py-1.5 text-left text-xs last:border-0 ${
              isActive ? 'bg-[#262016]' : 'hover:bg-[#1d1b17]'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="font-notation w-20 font-bold text-[#f3efe6]">
                {prefix}
                {pm.san}
              </span>
              {meta && (
                <span
                  style={{ backgroundColor: meta.badgeColorHex }}
                  className="rounded px-1.5 py-0.5 text-[10px] font-bold text-[#12110f]"
                >
                  {meta.symbol} {meta.vietnameseLabel}
                </span>
              )}
            </div>
            <span className="font-notation text-[11px] text-[#9b9384]">
              {am
                ? am.whiteMateInAfter !== null
                  ? `${am.whiteMateInAfter > 0 ? '+M' : '-M'}${Math.abs(am.whiteMateInAfter)}`
                  : `${am.evalAfterWhiteCp >= 0 ? '+' : ''}${(am.evalAfterWhiteCp / 100).toFixed(1)}`
                : pm.thinkTimeMs > 0
                  ? `${(pm.thinkTimeMs / 1000).toFixed(1)}s`
                  : ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}

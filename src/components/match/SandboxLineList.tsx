import { Play } from 'lucide-react';
import type { PvLineDto } from '../../shared/analysis/index.ts';
import { EmptyState } from '../ui/StateNotice.tsx';

interface SandboxLineListProps {
  lines: readonly PvLineDto[];
  isAnalyzing: boolean;
  onPlayPv: (uciMoves: readonly string[]) => void;
  onApplyUci: (uci: string) => void;
}

export function SandboxLineList({
  lines,
  isAnalyzing,
  onPlayPv,
  onApplyUci,
}: SandboxLineListProps) {
  if (lines.length === 0 && !isAnalyzing) {
    return (
      <EmptyState
        title="Không còn biến tiếp theo"
        description="Thế cờ giả định đã kết thúc. Bấm Lùi để thử nhánh khác."
      />
    );
  }
  if (lines.length === 0) return null;

  return (
    <div className="flex max-h-56 flex-col gap-2 overflow-y-auto pr-1">
      {lines.map((line) => (
        <div
          key={line.rank}
          className="rounded-lg border border-[#f3efe6]/10 bg-[#151310] p-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="font-notation rounded bg-[#201d19] px-1.5 py-0.5 text-[11px] font-bold text-[#8ec5eb]">
                #{line.rank}
              </span>
              <span className="font-notation rounded border border-[#d49b38]/35 bg-[#241e14] px-1.5 py-0.5 text-[11px] font-bold text-[#e8be6c]">
                {line.evalBadge}
              </span>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => onPlayPv(line.uciMoves)}
                className="inline-flex min-h-9 items-center gap-1 rounded border border-[#f3efe6]/15 bg-[#201d19] px-2 text-[11px] font-semibold text-[#8de4b5]"
              >
                <Play className="h-3 w-3" /> Xem
              </button>
              <button
                type="button"
                onClick={() => onApplyUci(line.firstMoveUci)}
                className="inline-flex min-h-9 items-center gap-1 rounded border border-[#f3efe6]/15 bg-[#201d19] px-2 text-[11px] font-semibold text-[#8ec5eb]"
              >
                Đi thử
              </button>
            </div>
          </div>
          <p className="font-notation mt-1.5 text-xs text-[#e7e1d5]">{line.formattedLine}</p>
        </div>
      ))}
    </div>
  );
}

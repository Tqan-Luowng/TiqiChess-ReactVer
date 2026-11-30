import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Play,
  SkipBack,
  Square as StopIcon,
  Undo2,
} from 'lucide-react';
import type { SandboxAnalysisDto } from '../../shared/analysis/index.ts';
import { EmptyState, ErrorState, LoadingState } from '../ui/StateNotice.tsx';

interface SandboxPanelProps {
  anchorLabel: string;
  branchNotation: string;
  canStepBack: boolean;
  canStepForward: boolean;
  canSwitchBotAnchor?: boolean;
  anchoredBeforeOpp?: boolean;
  analysis: SandboxAnalysisDto | null;
  isAnalyzing: boolean;
  error: string | null;
  isPlayingPv: boolean;
  onStepBack: () => void;
  onStepForward: () => void;
  onResetAnchor: () => void;
  onToggleBotAnchor?: () => void;
  onPlayPv: (uciMoves: readonly string[]) => void;
  onStopPv: () => void;
  onApplyUci: (uci: string) => void;
  onRetry: () => void;
  onExit: () => void;
}

export function SandboxPanel({
  anchorLabel,
  branchNotation,
  canStepBack,
  canStepForward,
  canSwitchBotAnchor = false,
  anchoredBeforeOpp = false,
  analysis,
  isAnalyzing,
  error,
  isPlayingPv,
  onStepBack,
  onStepForward,
  onResetAnchor,
  onToggleBotAnchor,
  onPlayPv,
  onStopPv,
  onApplyUci,
  onRetry,
  onExit,
}: SandboxPanelProps) {
  const whitePct = analysis ? Math.min(96, Math.max(4, analysis.whiteWinPct)) : 50;

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg border border-[#4da6e8]/45 bg-[#121b24] p-3">
        <p className="text-[11px] font-bold tracking-wide text-[#8ec5eb]">
          CHẾ ĐỘ THỬ BIẾN · STOCKFISH 19
        </p>
        <p className="mt-1 text-xs font-semibold text-[#f3efe6]">{anchorLabel}</p>
        <p className="mt-0.5 text-[11px] text-[#9b9384]">
          Tự do đi cả quân Trắng & Đen — không ảnh hưởng ván đấu thật.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={!canStepBack}
          onClick={onStepBack}
          className="inline-flex min-h-11 items-center gap-1 rounded-md border border-[#f3efe6]/15 bg-[#201d19] px-2.5 text-xs font-semibold text-[#e7e1d5] disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Lùi
        </button>
        <button
          type="button"
          disabled={!canStepForward}
          onClick={onStepForward}
          className="inline-flex min-h-11 items-center gap-1 rounded-md border border-[#f3efe6]/15 bg-[#201d19] px-2.5 text-xs font-semibold text-[#e7e1d5] disabled:opacity-40"
        >
          Tiến <ChevronRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!canStepBack}
          onClick={onResetAnchor}
          className="inline-flex min-h-11 items-center gap-1 rounded-md border border-[#f3efe6]/15 bg-[#201d19] px-2.5 text-xs font-semibold text-[#e7e1d5] disabled:opacity-40"
        >
          <SkipBack className="h-3.5 w-3.5" /> Về mốc
        </button>
        {canSwitchBotAnchor && onToggleBotAnchor && (
          <button
            type="button"
            onClick={onToggleBotAnchor}
            className="inline-flex min-h-11 items-center gap-1 rounded-md border border-[#4da6e8]/40 bg-[#132231] px-2.5 text-xs font-semibold text-[#8ec5eb]"
          >
            <Undo2 className="h-3.5 w-3.5" />
            {anchoredBeforeOpp ? 'Về hiện tại' : 'Thử nước Bot'}
          </button>
        )}
      </div>

      <div className="font-notation rounded-md border border-[#f3efe6]/10 bg-[#141210] px-2.5 py-2 text-xs text-[#c8c0b2]">
        {branchNotation}
      </div>

      {error && <ErrorState message={error} onRetry={onRetry} />}
      {isAnalyzing && !analysis && <LoadingState message="Stockfish 19 đang tính Top 3 biến..." />}

      {analysis && (
        <div className="flex flex-col gap-2 rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-3">
          <div className="flex items-center gap-2">
            <span className="font-notation rounded border border-[#f3efe6]/20 bg-[#201d19] px-2 py-0.5 text-xs font-bold text-[#f3efe6]">
              {analysis.evalBadge}
            </span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#2f2a23]">
              <div
                className="h-full bg-[#f3efe6] transition-all duration-300"
                style={{ width: `${whitePct}%` }}
              />
            </div>
            {isPlayingPv && (
              <button
                type="button"
                onClick={onStopPv}
                className="inline-flex min-h-9 items-center gap-1 rounded border border-[#b83838]/60 bg-[#2a1515] px-2 text-xs font-semibold text-[#fca5a5]"
              >
                <StopIcon className="h-3 w-3" /> Dừng
              </button>
            )}
          </div>
          <p className="text-xs font-bold text-[#f3efe6]">{analysis.verdictTitle}</p>
          <p className="text-xs leading-relaxed text-[#c8c0b2]">{analysis.tacticalSummary}</p>
          {analysis.detailNote && <p className="text-[11px] text-[#9b9384]">{analysis.detailNote}</p>}
        </div>
      )}

      {analysis && analysis.lines.length === 0 && !isAnalyzing && (
        <EmptyState
          title="Không còn biến tiếp theo"
          description="Thế cờ giả định đã kết thúc. Bấm Lùi để thử nhánh khác."
        />
      )}

      {analysis && analysis.lines.length > 0 && (
        <div className="flex max-h-56 flex-col gap-2 overflow-y-auto pr-1">
          {analysis.lines.map((line) => (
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
      )}

      <button
        type="button"
        onClick={onExit}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-4 text-xs font-semibold text-[#f3efe6] hover:bg-[#28241e]"
      >
        <ArrowLeft className="h-4 w-4" />
        Quay lại ván đấu thật
      </button>
    </div>
  );
}

import { Eye, EyeOff, Play, Square as StopIcon } from 'lucide-react';
import type { useReviewSession } from '../../hooks/useReviewSession.ts';
import { SandboxPanel } from '../match/SandboxPanel.tsx';
import { ErrorState, LoadingState } from '../ui/StateNotice.tsx';
import { ReviewAccuracyCard } from './ReviewAccuracyCard.tsx';
import { ReviewPlyList } from './ReviewPlyList.tsx';

interface ReviewSidebarProps {
  review: ReturnType<typeof useReviewSession>;
}

export function ReviewSidebar({ review }: ReviewSidebarProps) {
  const { seed, sandbox, pvPlayback } = review;
  if (!seed) return null;

  return (
    <section className="flex w-full flex-col gap-3 rounded-xl border border-[#f3efe6]/10 bg-[#1a1815] p-3.5 lg:w-[450px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[#f3efe6]">
            {seed.resultText} · {Math.ceil(seed.moves.length / 2)} nước ({seed.moves.length} ply)
          </p>
          {review.openingName && (
            <p className="text-[11px] font-medium text-[#e8be6c]">{review.openingName}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => review.setArrowsVisible((v) => !v)}
          className="inline-flex min-h-11 items-center gap-1 rounded-md border border-[#f3efe6]/15 bg-[#201d19] px-2.5 text-[11px] font-semibold text-[#c8c0b2]"
        >
          {review.arrowsVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {review.arrowsVisible ? 'Ẩn vẽ' : 'Hiện vẽ'}
        </button>
      </div>

      {review.isFullAnalyzing && <LoadingState message="Đang chấm điểm toàn bộ ván bằng Stockfish 19..." />}
      {review.fullReviewError && (
        <ErrorState message={review.fullReviewError} onRetry={review.runFullAnalysis} />
      )}
      {review.fullAnalysis && <ReviewAccuracyCard analysis={review.fullAnalysis} />}

      {sandbox.active && sandbox.snapshot ? (
        <SandboxPanel
          anchorLabel={sandbox.snapshot.anchorLabel}
          branchNotation={sandbox.snapshot.branchNotation}
          canStepBack={sandbox.snapshot.canStepBack}
          canStepForward={sandbox.snapshot.canStepForward}
          analysis={sandbox.analysis}
          isAnalyzing={sandbox.isAnalyzing}
          error={sandbox.analysisError}
          isPlayingPv={pvPlayback.isPlaying}
          onStepBack={sandbox.stepBack}
          onStepForward={sandbox.stepForward}
          onResetAnchor={sandbox.resetToAnchor}
          onPlayPv={(ucis) => pvPlayback.startPlayback(sandbox.snapshot!.currentFen, ucis)}
          onStopPv={pvPlayback.stopPlayback}
          onApplyUci={sandbox.playUci}
          onRetry={sandbox.retryAnalysis}
          onExit={sandbox.exitSandbox}
        />
      ) : (
        <>
          {review.plyError && <ErrorState message={review.plyError} onRetry={review.retryPlyAnalysis} />}
          {review.isPlyAnalyzing && !review.activeAnalysis && (
            <LoadingState message="Đang phân tích nước cờ..." />
          )}
          {review.activeAnalysis && (
            <div className="flex flex-col gap-2 rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-notation rounded border border-[#f3efe6]/20 bg-[#201d19] px-2 py-0.5 text-xs font-bold text-[#f3efe6]">
                  {review.activeAnalysis.evalBadge}
                </span>
                {pvPlayback.isPlaying ? (
                  <button
                    type="button"
                    onClick={pvPlayback.stopPlayback}
                    className="inline-flex min-h-9 items-center gap-1 rounded border border-[#b83838]/50 bg-[#251515] px-2.5 text-xs font-semibold text-[#fca5a5]"
                  >
                    <StopIcon className="h-3 w-3" /> Dừng chiếu
                  </button>
                ) : (
                  review.activeAnalysis.lines[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        pvPlayback.startPlayback(
                          review.currentBoardState.position.toFen(),
                          review.activeAnalysis!.lines[0]!.uciMoves,
                        )
                      }
                      className="inline-flex min-h-9 items-center gap-1 rounded border border-[#f3efe6]/15 bg-[#201d19] px-2.5 text-xs font-semibold text-[#8de4b5]"
                    >
                      <Play className="h-3 w-3" /> Xem biến #1
                    </button>
                  )
                )}
              </div>
              <p className="text-xs font-bold text-[#f3efe6]">{review.activeAnalysis.verdictTitle}</p>
              <p className="text-xs leading-relaxed text-[#c8c0b2]">{review.activeAnalysis.tacticalSummary}</p>
            </div>
          )}
          <ReviewPlyList
            moves={seed.moves}
            analyzedMoves={review.fullAnalysis?.analyzedMoves ?? []}
            currentPly={review.currentPly}
            onSelectPly={review.jumpToPly}
          />
        </>
      )}
    </section>
  );
}

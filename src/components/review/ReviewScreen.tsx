import { Check, Copy, Eye, EyeOff, Play, Sparkles, Square as StopIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AppSettings } from '../../constants/settings.ts';
import type { useReviewSession } from '../../hooks/useReviewSession.ts';
import { tryFromAlgebraic } from '../../shared/chess/index.ts';
import type { EngineArrow } from '../board/BoardAnnotationsOverlay.tsx';
import { ChessBoard } from '../board/ChessBoard.tsx';
import { SandboxPanel } from '../match/SandboxPanel.tsx';
import { EmptyState, ErrorState, LoadingState } from '../ui/StateNotice.tsx';
import { TopHudBar } from '../ui/TopHudBar.tsx';
import { ReviewAccuracyCard } from './ReviewAccuracyCard.tsx';
import { ReviewNavBar } from './ReviewNavBar.tsx';
import { ReviewPlyList } from './ReviewPlyList.tsx';

interface ReviewScreenProps {
  review: ReturnType<typeof useReviewSession>;
  settings: AppSettings;
  onBackHome: () => void;
  onLoadOperaSample: () => void;
}

export function ReviewScreen({
  review,
  settings,
  onBackHome,
  onLoadOperaSample,
}: ReviewScreenProps) {
  const [copiedPgn, setCopiedPgn] = useState(false);

  const engineArrows = useMemo<EngineArrow[]>(() => {
    if (!review.arrowsVisible || review.pvPlayback.isPlaying || !review.activeAnalysis?.lines.length) {
      return [];
    }
    const out: EngineArrow[] = [];
    const l1 = review.activeAnalysis.lines[0];
    const l2 = review.activeAnalysis.lines[1];
    const f1 = l1 ? tryFromAlgebraic(l1.firstFrom) : null;
    const t1 = l1 ? tryFromAlgebraic(l1.firstTo) : null;
    if (f1 !== null && t1 !== null) out.push({ from: f1, to: t1, color: '#27c278' });
    const f2 = l2 ? tryFromAlgebraic(l2.firstFrom) : null;
    const t2 = l2 ? tryFromAlgebraic(l2.firstTo) : null;
    if (f2 !== null && t2 !== null) out.push({ from: f2, to: t2, color: '#4da6e8', dashed: true });
    return out;
  }, [review.activeAnalysis, review.arrowsVisible, review.pvPlayback.isPlaying]);

  if (!review.seed) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#12110f]">
        <TopHudBar title="Xem lại & Phân tích" onBack={onBackHome} />
        <main className="mx-auto flex w-full max-w-xl flex-1 items-center p-4">
          <EmptyState
            title="Chưa có ván đấu nào để xem lại"
            description="Hãy đấu một ván mới hoặc mở ván mẫu kinh điển Opera Game (Paul Morphy, 1858)."
            action={
              <button
                type="button"
                onClick={onLoadOperaSample}
                className="min-h-11 rounded-lg bg-[#d49b38] px-4 text-xs font-bold text-[#12110f]"
              >
                Mở ván mẫu Opera Game
              </button>
            }
          />
        </main>
      </div>
    );
  }

  const handleCopyPgn = () => {
    void navigator.clipboard?.writeText(review.exportSeedPgn());
    setCopiedPgn(true);
    window.setTimeout(() => setCopiedPgn(false), 1800);
  };

  const { seed, sandbox, pvPlayback } = review;

  return (
    <div className="flex min-h-dvh flex-col bg-[#12110f] pb-[env(safe-area-inset-bottom)]">
      <TopHudBar
        title={`${seed.whiteName} vs ${seed.blackName}`}
        onBack={onBackHome}
        backLabel="Home"
        rightSlot={
          <>
            <button
              type="button"
              disabled={review.isFullAnalyzing || seed.moves.length === 0}
              onClick={review.runFullAnalysis}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-[#d49b38] px-3 text-xs font-bold text-[#12110f] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Phân tích toàn ván</span>
            </button>
            <button
              type="button"
              onClick={handleCopyPgn}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-2.5 text-xs font-semibold text-[#c8c0b2]"
            >
              {copiedPgn ? <Check className="h-3.5 w-3.5 text-[#8de4b5]" /> : <Copy className="h-3.5 w-3.5" />}
              PGN
            </button>
          </>
        }
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-2 py-3 sm:px-6 lg:flex-row lg:items-start">
        <div className="flex w-full flex-col gap-2.5 lg:flex-1">
          <ChessBoard
            position={review.currentBoardState.position}
            flipped={review.flipped}
            interactive={sandbox.active}
            allowedColor={null}
            lastFrom={review.currentBoardState.lastFrom}
            lastTo={review.currentBoardState.lastTo}
            boardThemeId={settings.boardThemeId}
            spriteSetId={settings.spriteSetId}
            sandboxMode={sandbox.active}
            reducedMotion={settings.reducedMotion}
            engineArrows={engineArrows}
            badge={review.activeBadge}
            onMoveChosen={review.handleBoardMove}
            playSound={() => undefined}
          />
          <ReviewNavBar
            currentPly={review.currentPly}
            totalPlies={seed.moves.length}
            sandboxActive={sandbox.active}
            onJump={review.jumpToPly}
            onFlip={() => review.setFlipped((f) => !f)}
            onToggleSandbox={review.toggleSandboxHere}
          />
        </div>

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
              className="inline-flex min-h-9 items-center gap-1 rounded-md border border-[#f3efe6]/15 bg-[#201d19] px-2.5 text-[11px] font-semibold text-[#c8c0b2]"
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
      </main>
    </div>
  );
}

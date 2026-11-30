import { Check, Copy, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AppSettings } from '../../constants/settings.ts';
import type { useReviewSession } from '../../hooks/useReviewSession.ts';
import type { EngineArrow } from '../board/BoardAnnotationsOverlay.tsx';
import { ChessBoard } from '../board/ChessBoard.tsx';
import { buildTopEngineArrows } from '../board/engineArrows.ts';
import { EmptyState } from '../ui/StateNotice.tsx';
import { TopHudBar } from '../ui/TopHudBar.tsx';
import { ReviewNavBar } from './ReviewNavBar.tsx';
import { ReviewSidebar } from './ReviewSidebar.tsx';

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

  const engineArrows = useMemo<EngineArrow[]>(
    () => buildTopEngineArrows(review.activeAnalysis?.lines, !review.arrowsVisible || review.pvPlayback.isPlaying),
    [review.activeAnalysis, review.arrowsVisible, review.pvPlayback.isPlaying],
  );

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

  const { seed, sandbox } = review;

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

        <ReviewSidebar review={review} />
      </main>
    </div>
  );
}

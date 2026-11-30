import { BookOpen, GitBranch, History } from 'lucide-react';
import { useState } from 'react';
import type { useMatchController } from '../../hooks/useMatchController.ts';
import { MOVE_CLASSIFICATION_META } from '../../shared/analysis/index.ts';
import {
  COLOR_VIETNAMESE_NAME,
  GAME_RESULT_DESC,
  GAME_RESULT_PGN,
  TERMINATION_DESC,
} from '../../shared/chess/index.ts';
import { ErrorState } from '../ui/StateNotice.tsx';
import { GameOverCard } from './GameOverCard.tsx';
import { MatchControlsBar } from './MatchControlsBar.tsx';
import { MoveNotationTab } from './MoveNotationTab.tsx';
import { OpeningGuideTab } from './OpeningGuideTab.tsx';
import { SandboxPanel } from './SandboxPanel.tsx';

interface MatchRightSidebarProps {
  controller: ReturnType<typeof useMatchController>;
  onBackHome: () => void;
  onOpenReview: () => void;
}

export function MatchRightSidebar({
  controller,
  onBackHome,
  onOpenReview,
}: MatchRightSidebarProps) {
  const [tab, setTab] = useState<'MOVES' | 'OPENING'>('MOVES');
  const { gameState, config, sandbox, pvPlayback } = controller;
  if (!gameState || !config) return null;

  const outcomeHeadline = gameState.isOver
    ? GAME_RESULT_DESC[gameState.result]
    : controller.botThinking
      ? `${config.botLevel.name} đang tính nước...`
      : config.devTwoPlayer
        ? `Lượt đi: ${COLOR_VIETNAMESE_NAME[gameState.sideToMove]} (Dev 2P)`
        : `Đến lượt bạn (${COLOR_VIETNAMESE_NAME[config.playerColor]})`;

  return (
    <section className="flex w-full flex-col gap-3 rounded-xl border border-[#f3efe6]/10 bg-[#1a1815] p-3.5 lg:w-[440px]">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-[#f3efe6]">{outcomeHeadline}</p>
        <button
          type="button"
          disabled={controller.botThinking}
          onClick={() => controller.toggleSandbox(false)}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${
            sandbox.active
              ? 'border-[#4da6e8] bg-[#132231] text-[#8ec5eb]'
              : 'border-[#f3efe6]/15 bg-[#201d19] text-[#8ec5eb]'
          } disabled:opacity-40`}
        >
          <GitBranch className="h-4 w-4" />
          {sandbox.active ? 'Thoát Thử biến' : 'Thử biến'}
        </button>
      </div>

      {controller.engineError && (
        <ErrorState message={controller.engineError} onRetry={controller.retryBotTurn} />
      )}
      {controller.drawNotice && (
        <div className="rounded-lg border border-[#d49b38]/40 bg-[#241e14] px-3 py-2 text-xs text-[#e8be6c]">
          {controller.drawNotice}
        </div>
      )}
      {!sandbox.active && controller.liveVerdict && (
        <div
          style={{ borderColor: MOVE_CLASSIFICATION_META[controller.liveVerdict.verdict.classification].badgeColorHex }}
          className="flex items-center gap-2 rounded-lg border bg-[#141210] px-2.5 py-2 text-xs"
        >
          <span
            style={{ backgroundColor: MOVE_CLASSIFICATION_META[controller.liveVerdict.verdict.classification].badgeColorHex }}
            className="shrink-0 rounded px-1.5 py-0.5 font-bold text-[#12110f]"
          >
            {controller.liveVerdict.verdict.symbol} {controller.liveVerdict.verdict.vietnameseLabel}
          </span>
          <span className="text-[#e7e1d5]">{controller.liveVerdict.verdict.feedbackLine}</span>
        </div>
      )}

      {sandbox.active && sandbox.snapshot ? (
        <SandboxPanel
          anchorLabel={sandbox.snapshot.anchorLabel}
          branchNotation={sandbox.snapshot.branchNotation}
          canStepBack={sandbox.snapshot.canStepBack}
          canStepForward={sandbox.snapshot.canStepForward}
          canSwitchBotAnchor={gameState.moves.some((m) => m.side !== config.playerColor)}
          anchoredBeforeOpp={sandbox.anchoredBeforeOpp}
          analysis={sandbox.analysis}
          isAnalyzing={sandbox.isAnalyzing}
          error={sandbox.analysisError}
          isPlayingPv={pvPlayback.isPlaying}
          onStepBack={sandbox.stepBack}
          onStepForward={sandbox.stepForward}
          onResetAnchor={sandbox.resetToAnchor}
          onToggleBotAnchor={() => controller.toggleSandbox(!sandbox.anchoredBeforeOpp)}
          onPlayPv={(ucis) => pvPlayback.startPlayback(sandbox.snapshot!.currentFen, ucis)}
          onStopPv={pvPlayback.stopPlayback}
          onApplyUci={sandbox.playUci}
          onRetry={sandbox.retryAnalysis}
          onExit={sandbox.exitSandbox}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-1">
            <button
              type="button"
              onClick={() => setTab('MOVES')}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md text-xs font-semibold ${
                tab === 'MOVES' ? 'bg-[#262016] text-[#e8be6c] ring-1 ring-[#d49b38]/60' : 'text-[#9b9384]'
              }`}
            >
              <History className="h-3.5 w-3.5" /> Biên bản
            </button>
            <button
              type="button"
              onClick={() => setTab('OPENING')}
              className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md text-xs font-semibold ${
                tab === 'OPENING' ? 'bg-[#262016] text-[#c9b8fb] ring-1 ring-[#c9b8fb]/50' : 'text-[#9b9384]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" /> Khai cuộc
            </button>
          </div>
          {tab === 'MOVES' ? (
            <MoveNotationTab moves={gameState.moves} />
          ) : (
            <OpeningGuideTab
              context={controller.openingContext}
              canPreview={!controller.botThinking && !gameState.isOver}
              onPreviewArrow={(uci, primary) =>
                controller.setOpeningArrow({ from: uci.slice(0, 2), to: uci.slice(2, 4), primary })
              }
            />
          )}
          <MatchControlsBar
            canUndo={controller.canUndo}
            canRedo={controller.canRedo}
            botThinking={controller.botThinking}
            sandboxActive={sandbox.active}
            gameOver={gameState.isOver}
            isDrawPending={controller.isDrawPending}
            onUndo={controller.undoTurn}
            onRedo={controller.redoTurn}
            onFlip={() => controller.setFlipped((f) => !f)}
            onOfferDraw={() => void controller.offerDraw()}
            onResign={() => {
              if (window.confirm('Bạn muốn xin thua ván này?')) controller.resignMatch();
            }}
          />
          {gameState.isOver && (
            <GameOverCard
              headline={GAME_RESULT_DESC[gameState.result]}
              pgnResult={GAME_RESULT_PGN[gameState.result]}
              detail={`${gameState.termination ? TERMINATION_DESC[gameState.termination] : ''} · ${gameState.moves.length} ply`}
              moveCount={gameState.moves.length}
              hasMoves={gameState.moves.length > 0}
              onOpenReview={onOpenReview}
              onRematch={() => controller.startNewMatch(config)}
              onBackHome={onBackHome}
            />
          )}
        </>
      )}
    </section>
  );
}

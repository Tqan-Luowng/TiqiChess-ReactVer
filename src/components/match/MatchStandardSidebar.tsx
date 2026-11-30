import { BookOpen, History } from 'lucide-react';
import { useState } from 'react';
import type { useMatchController } from '../../hooks/useMatchController.ts';
import { GAME_RESULT_DESC, GAME_RESULT_PGN, TERMINATION_DESC } from '../../shared/chess/index.ts';
import { GameOverCard } from './GameOverCard.tsx';
import { MatchControlsBar } from './MatchControlsBar.tsx';
import { MoveNotationTab } from './MoveNotationTab.tsx';
import { OpeningGuideTab } from './OpeningGuideTab.tsx';

interface MatchStandardSidebarProps {
  controller: ReturnType<typeof useMatchController>;
  onBackHome: () => void;
  onOpenReview: () => void;
}

export function MatchStandardSidebar({
  controller,
  onBackHome,
  onOpenReview,
}: MatchStandardSidebarProps) {
  const [tab, setTab] = useState<'MOVES' | 'OPENING'>('MOVES');
  const { gameState, config, sandbox } = controller;
  if (!gameState || !config) return null;

  return (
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
  );
}

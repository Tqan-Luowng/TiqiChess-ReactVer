import { useMemo } from 'react';
import type { AppSettings } from '../../constants/settings.ts';
import type { useMatchController } from '../../hooks/useMatchController.ts';
import { MOVE_CLASSIFICATION_META } from '../../shared/analysis/index.ts';
import { tryFromAlgebraic } from '../../shared/chess/index.ts';
import type { EngineArrow } from '../board/BoardAnnotationsOverlay.tsx';
import { ChessBoard } from '../board/ChessBoard.tsx';
import { PlayerStrip } from './PlayerStrip.tsx';
import { computePlayerStrips } from './matchHelpers.ts';

interface MatchBoardPaneProps {
  controller: ReturnType<typeof useMatchController>;
  settings: AppSettings;
}

export function MatchBoardPane({ controller, settings }: MatchBoardPaneProps) {
  const { gameState, config, sandbox, pvPlayback } = controller;
  const strips = computePlayerStrips(controller);
  const lastMove = gameState!.lastMove;

  const boardArrows = useMemo<EngineArrow[]>(() => {
    if (pvPlayback.isPlaying) return [];
    if (sandbox.active && sandbox.analysis?.lines.length) {
      const arrows: EngineArrow[] = [];
      const l1 = sandbox.analysis.lines[0];
      const l2 = sandbox.analysis.lines[1];
      const f1 = l1 ? tryFromAlgebraic(l1.firstFrom) : null;
      const t1 = l1 ? tryFromAlgebraic(l1.firstTo) : null;
      if (f1 !== null && t1 !== null) arrows.push({ from: f1, to: t1, color: '#27c278' });
      const f2 = l2 ? tryFromAlgebraic(l2.firstFrom) : null;
      const t2 = l2 ? tryFromAlgebraic(l2.firstTo) : null;
      if (f2 !== null && t2 !== null) arrows.push({ from: f2, to: t2, color: '#4da6e8', dashed: true });
      return arrows;
    }
    if (!sandbox.active && controller.openingArrow) {
      const f = tryFromAlgebraic(controller.openingArrow.from);
      const t = tryFromAlgebraic(controller.openingArrow.to);
      if (f !== null && t !== null) {
        return [{ from: f, to: t, color: controller.openingArrow.primary ? '#27c278' : '#e8a838' }];
      }
    }
    return [];
  }, [controller.openingArrow, pvPlayback.isPlaying, sandbox.active, sandbox.analysis]);

  const displayPos = pvPlayback.playbackState
    ? pvPlayback.playbackState.position
    : sandbox.active && sandbox.currentPosition
      ? sandbox.currentPosition
      : gameState!.position;

  const displayFrom = pvPlayback.playbackState
    ? pvPlayback.playbackState.lastFrom
    : sandbox.active
      ? (sandbox.lastStep?.move.from ?? null)
      : (lastMove?.move.from ?? null);

  const displayTo = pvPlayback.playbackState
    ? pvPlayback.playbackState.lastTo
    : sandbox.active
      ? (sandbox.lastStep?.move.to ?? null)
      : (lastMove?.move.to ?? null);

  const badge =
    !sandbox.active && !pvPlayback.isPlaying && controller.liveVerdict
      ? {
          sq: controller.liveVerdict.targetSq,
          meta: MOVE_CLASSIFICATION_META[controller.liveVerdict.verdict.classification],
        }
      : sandbox.active && !pvPlayback.isPlaying && sandbox.analysis?.testedMoveClass && sandbox.lastStep
        ? {
            sq: sandbox.lastStep.move.to,
            meta: MOVE_CLASSIFICATION_META[sandbox.analysis.testedMoveClass],
          }
        : null;

  return (
    <div className="flex w-full flex-col gap-2 lg:flex-1">
      <PlayerStrip
        name={strips.topName}
        side={strips.topSide}
        spriteSetId={settings.spriteSetId}
        capturedPieces={strips.topCap}
        materialAdvantage={strips.topAdv}
        thinking={!config!.devTwoPlayer && controller.botThinking && strips.topSide !== config!.playerColor}
      />
      <ChessBoard
        position={displayPos}
        flipped={controller.flipped}
        interactive={sandbox.active || (!controller.botThinking && !gameState!.isOver)}
        allowedColor={sandbox.active || config!.devTwoPlayer ? null : config!.playerColor}
        lastFrom={displayFrom}
        lastTo={displayTo}
        boardThemeId={settings.boardThemeId}
        spriteSetId={settings.spriteSetId}
        sandboxMode={sandbox.active}
        reducedMotion={settings.reducedMotion}
        engineArrows={boardArrows}
        badge={badge}
        onMoveChosen={controller.playHumanMove}
        playSound={controller.sound.playClip}
      />
      <PlayerStrip
        name={strips.bottomName}
        side={strips.bottomSide}
        spriteSetId={settings.spriteSetId}
        capturedPieces={strips.bottomCap}
        materialAdvantage={strips.botAdv}
        thinking={!config!.devTwoPlayer && controller.botThinking && strips.bottomSide !== config!.playerColor}
      />
    </div>
  );
}

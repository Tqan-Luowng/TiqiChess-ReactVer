import { findBoardTheme, getPieceSpriteUrl, type BoardThemeId, type SpriteSetId } from '../../constants/themes.ts';
import { useBoardPointer } from '../../hooks/useBoardPointer.ts';
import type { SoundClipId } from '../../hooks/useSoundEffects.ts';
import type { ClassificationMeta } from '../../shared/analysis/index.ts';
import {
  isLightSquare,
  squareIndex,
  type Color,
  type Move,
  type Position,
} from '../../shared/chess/index.ts';
import { BoardAnnotationsOverlay, type EngineArrow } from './BoardAnnotationsOverlay.tsx';
import { BoardSquareCell } from './BoardSquareCell.tsx';
import { PromotionModal } from './PromotionModal.tsx';

interface ChessBoardProps {
  position: Position;
  flipped: boolean;
  interactive: boolean;
  allowedColor: Color | null;
  lastFrom: number | null;
  lastTo: number | null;
  boardThemeId: BoardThemeId;
  spriteSetId: SpriteSetId;
  sandboxMode?: boolean;
  reducedMotion?: boolean;
  engineArrows?: readonly EngineArrow[];
  badge?: { sq: number; meta: ClassificationMeta } | null;
  onMoveChosen: (move: Move) => void;
  playSound: (id: SoundClipId, gain?: number) => void;
}

export function ChessBoard({
  position,
  flipped,
  interactive,
  allowedColor,
  lastFrom,
  lastTo,
  boardThemeId,
  spriteSetId,
  sandboxMode = false,
  reducedMotion = false,
  engineArrows = [],
  badge = null,
  onMoveChosen,
  playSound,
}: ChessBoardProps) {
  const theme = findBoardTheme(boardThemeId);
  const pointer = useBoardPointer({
    position,
    flipped,
    interactive,
    allowedColor,
    onMoveChosen,
    playSound,
  });

  const inCheckColor: Color | null = position.isInCheck('w')
    ? 'w'
    : position.isInCheck('b')
      ? 'b'
      : null;
  const checkedKingSq = inCheckColor ? position.getKingSquareIndex(inCheckColor) : -1;
  const legalByDest = new Map<number, Move>();
  for (const m of pointer.legalMoves) legalByDest.set(m.to, m);

  const squares: number[] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const file = flipped ? 7 - col : col;
      const rank = flipped ? row : 7 - row;
      squares.push(squareIndex(file, rank));
    }
  }

  return (
    <div
      className={`relative mx-auto w-full max-w-[min(calc(100vw-1rem),440px)] lg:max-w-[520px] rounded-xl p-1.5 sm:p-2 ${
        sandboxMode
          ? 'border-2 border-[#4da6e8] bg-[#10161d]'
          : 'border border-[#d49b38]/30 bg-[#14120f]'
      } ${!reducedMotion && inCheckColor ? 'animate-check-shake' : ''}`}
    >
      <div
        ref={pointer.boardRef}
        role="grid"
        aria-label="Bàn cờ vua 8x8"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={pointer.onPointerDown}
        onPointerMove={pointer.onPointerMove}
        onPointerUp={pointer.onPointerUp}
        className="relative grid aspect-square w-full touch-none select-none grid-cols-8 grid-rows-8 overflow-hidden rounded-md"
      >
        {squares.map((sq, gridIdx) => {
          const legalMove = legalByDest.get(sq);
          return (
            <BoardSquareCell
              key={sq}
              sq={sq}
              bgHex={isLightSquare(sq) ? theme.lightHex : theme.darkHex}
              piece={position.getPiece(sq)}
              hidePiece={pointer.dragState?.originSq === sq}
              isSelected={pointer.selectedSq === sq}
              isLastMove={sq === lastFrom || sq === lastTo}
              isCheckedKing={sq === checkedKingSq}
              isHoverTarget={pointer.dragState?.hoverSq === sq && !!legalMove}
              userHighlight={pointer.userHighlights[sq]}
              legalMove={legalMove}
              showRankLabel={gridIdx % 8 === 0}
              showFileLabel={Math.floor(gridIdx / 8) === 7}
              spriteSetId={spriteSetId}
              badgeMeta={badge && badge.sq === sq ? badge.meta : undefined}
              reducedMotion={reducedMotion}
            />
          );
        })}
        <BoardAnnotationsOverlay
          flipped={flipped}
          engineArrows={engineArrows}
          userArrows={pointer.userArrows}
        />
      </div>

      {pointer.dragState && (
        <img
          src={getPieceSpriteUrl(spriteSetId, pointer.dragState.piece)}
          alt=""
          draggable={false}
          style={{ left: pointer.dragState.clientX, top: pointer.dragState.clientY }}
          className="pixel-sprite pointer-events-none fixed z-50 h-14 w-14 -translate-x-1/2 -translate-y-1/2 scale-110 object-contain drop-shadow-[0_8px_12px_rgba(0,0,0,0.65)]"
        />
      )}

      {pointer.pendingPromotion && (
        <PromotionModal
          color={pointer.pendingPromotion.color}
          spriteSetId={spriteSetId}
          onSelect={pointer.pickPromotion}
          onCancel={pointer.cancelPromotion}
        />
      )}
    </div>
  );
}

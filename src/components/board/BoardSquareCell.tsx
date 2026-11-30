import { getPieceSpriteUrl, type SpriteSetId } from '../../constants/themes.ts';
import type { ClassificationMeta } from '../../shared/analysis/index.ts';
import {
  fileChar,
  getPieceInfo,
  isCaptureMove,
  rankChar,
  type Move,
  type PieceCode,
} from '../../shared/chess/index.ts';

interface BoardSquareCellProps {
  sq: number;
  bgHex: string;
  piece: PieceCode | null;
  hidePiece: boolean;
  isSelected: boolean;
  isLastMove: boolean;
  isCheckedKing: boolean;
  isHoverTarget: boolean;
  userHighlight?: string;
  legalMove?: Move;
  showRankLabel: boolean;
  showFileLabel: boolean;
  spriteSetId: SpriteSetId;
  badgeMeta?: ClassificationMeta;
  reducedMotion: boolean;
}

export function BoardSquareCell({
  sq,
  bgHex,
  piece,
  hidePiece,
  isSelected,
  isLastMove,
  isCheckedKing,
  isHoverTarget,
  userHighlight,
  legalMove,
  showRankLabel,
  showFileLabel,
  spriteSetId,
  badgeMeta,
  reducedMotion,
}: BoardSquareCellProps) {
  return (
    <div
      style={{ backgroundColor: bgHex }}
      className="relative flex items-center justify-center"
    >
      {isLastMove && <div className="pointer-events-none absolute inset-0 bg-[#d49b38]/35" />}
      {isSelected && <div className="pointer-events-none absolute inset-0 bg-[#f59e0b]/40" />}
      {isCheckedKing && <div className="pointer-events-none absolute inset-0 bg-[#ef4444]/45" />}
      {userHighlight && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{ backgroundColor: userHighlight, opacity: 0.45 }}
        />
      )}
      {isHoverTarget && (
        <div className="pointer-events-none absolute inset-0.5 rounded border-2 border-[#4ade80] bg-[#22c55e]/20" />
      )}
      {showRankLabel && (
        <span className="font-notation pointer-events-none absolute top-0.5 left-0.5 text-[9px] leading-none font-bold text-[#12110f]/75 sm:text-[10px]">
          {rankChar(sq)}
        </span>
      )}
      {showFileLabel && (
        <span className="font-notation pointer-events-none absolute right-0.5 bottom-0.5 text-[9px] leading-none font-bold text-[#12110f]/75 sm:text-[10px]">
          {fileChar(sq)}
        </span>
      )}
      {piece && !hidePiece && (
        <img
          src={getPieceSpriteUrl(spriteSetId, piece)}
          alt={`${getPieceInfo(piece).color}${getPieceInfo(piece).type}`}
          draggable={false}
          className="pixel-sprite pointer-events-none z-10 h-[82%] w-[82%] object-contain"
        />
      )}
      {legalMove && !isCaptureMove(legalMove) && (
        <span className="pointer-events-none z-15 h-3 w-3 rounded-full bg-[#12110f]/35 sm:h-3.5 sm:w-3.5" />
      )}
      {legalMove && isCaptureMove(legalMove) && (
        <span className="pointer-events-none z-15 h-[84%] w-[84%] rounded-full border-[3px] border-[#12110f]/40" />
      )}
      {badgeMeta && (
        <span
          style={{ backgroundColor: badgeMeta.badgeColorHex }}
          className={`pointer-events-none absolute top-0.5 right-0.5 z-30 flex h-5 min-w-5 items-center justify-center rounded-full border border-[#12110f] px-1 text-[10px] font-extrabold text-[#12110f] shadow ${
            !reducedMotion ? 'animate-badge-pop' : ''
          }`}
        >
          {badgeMeta.symbol}
        </span>
      )}
    </div>
  );
}

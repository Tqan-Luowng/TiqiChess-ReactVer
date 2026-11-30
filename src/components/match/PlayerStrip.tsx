import { Loader2 } from 'lucide-react';
import { getColorTypeSpriteUrl, getPieceSpriteUrl, type SpriteSetId } from '../../constants/themes.ts';
import { type Color, type PieceCode } from '../../shared/chess/index.ts';

interface PlayerStripProps {
  name: string;
  side: Color;
  spriteSetId: SpriteSetId;
  capturedPieces: readonly PieceCode[];
  materialAdvantage: number;
  thinking?: boolean;
}

export function PlayerStrip({
  name,
  side,
  spriteSetId,
  capturedPieces,
  materialAdvantage,
  thinking = false,
}: PlayerStripProps) {
  return (
    <div className="mx-auto flex w-full max-w-[min(calc(100vw-1rem),440px)] lg:max-w-[520px] items-center justify-between gap-2 rounded-lg border border-[#f3efe6]/10 bg-[#1a1815] px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <img
          src={getColorTypeSpriteUrl(spriteSetId, side, 'k')}
          alt={side === 'w' ? 'Trắng' : 'Đen'}
          className="pixel-sprite h-6 w-6 shrink-0 object-contain"
        />
        <span className="truncate text-sm font-semibold text-[#f3efe6]">{name}</span>
        <div className="flex flex-wrap items-center gap-0.5">
          {capturedPieces.map((p, idx) => (
            <img
              key={`${p}-${idx}`}
              src={getPieceSpriteUrl(spriteSetId, p)}
              alt=""
              className="pixel-sprite h-4 w-4 object-contain"
            />
          ))}
        </div>
        {materialAdvantage > 0 && (
          <span className="font-notation text-xs font-bold text-[#7ee2ae]">
            +{materialAdvantage}
          </span>
        )}
      </div>
      {thinking && (
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-[#e8be6c]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span className="hidden sm:inline">Đang tính...</span>
        </span>
      )}
    </div>
  );
}

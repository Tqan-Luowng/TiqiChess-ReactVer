import { getColorTypeSpriteUrl, type SpriteSetId } from '../../constants/themes.ts';
import {
  PIECE_VIETNAMESE_NAME,
  PROMOTION_TYPES,
  type Color,
  type PieceType,
} from '../../shared/chess/index.ts';

interface PromotionModalProps {
  color: Color;
  spriteSetId: SpriteSetId;
  onSelect: (type: PieceType) => void;
  onCancel: () => void;
}

export function PromotionModal({
  color,
  spriteSetId,
  onSelect,
  onCancel,
}: PromotionModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chọn quân phong cấp"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 pb-[env(safe-area-inset-bottom)]"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-xs rounded-xl border border-[#d49b38]/40 bg-[#1a1815] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="font-editorial mb-3 text-center text-base font-bold text-[#f3efe6]">
          Chọn quân phong cấp
        </h2>
        <div className="grid grid-cols-4 gap-2">
          {PROMOTION_TYPES.map((pt) => (
            <button
              key={pt}
              type="button"
              onClick={() => onSelect(pt)}
              aria-label={`Phong ${PIECE_VIETNAMESE_NAME[pt]}`}
              className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] p-2 hover:border-[#d49b38] hover:bg-[#28241e]"
            >
              <img
                src={getColorTypeSpriteUrl(spriteSetId, color, pt)}
                alt={PIECE_VIETNAMESE_NAME[pt]}
                className="pixel-sprite h-10 w-10 object-contain"
              />
              <span className="text-[11px] font-medium text-[#c8c0b2]">
                {PIECE_VIETNAMESE_NAME[pt]}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-3 min-h-11 w-full rounded-lg border border-[#f3efe6]/15 bg-[#141210] text-xs font-semibold text-[#9b9384] hover:text-[#f3efe6]"
        >
          Hủy
        </button>
      </div>
    </div>
  );
}

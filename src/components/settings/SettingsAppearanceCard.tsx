import { RotateCcw } from 'lucide-react';
import type { AppSettings } from '../../constants/settings.ts';
import {
  BOARD_THEMES,
  SPRITE_SET_OPTIONS,
  getColorTypeSpriteUrl,
  type BoardThemeId,
  type SpriteSetId,
} from '../../constants/themes.ts';
import { PIECE_VIETNAMESE_NAME, type PieceType } from '../../shared/chess/index.ts';
import { EmptyState } from '../ui/StateNotice.tsx';

const PREVIEW_TYPES: readonly PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k'];

interface SettingsAppearanceCardProps {
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onReset: () => void;
}

export function SettingsAppearanceCard({
  settings,
  onUpdate,
  onReset,
}: SettingsAppearanceCardProps) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-[#f3efe6]/10 bg-[#1a1815] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-[#f3efe6]">Bộ quân Pixel-Art & Màu bàn cờ</h2>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-3 text-xs font-semibold text-[#c8c0b2]"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Mặc định
        </button>
      </div>

      {BOARD_THEMES.length === 0 || SPRITE_SET_OPTIONS.length === 0 ? (
        <EmptyState
          title="Không có chủ đề hiển thị"
          description="Khôi phục mặc định để nạp lại bộ quân cờ và bảng màu."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[#c8c0b2]">
            <span>Bộ quân cờ</span>
            <select
              value={settings.spriteSetId}
              onChange={(e) => onUpdate({ spriteSetId: e.target.value as SpriteSetId })}
              className="min-h-11 rounded-lg border border-[#f3efe6]/15 bg-[#141210] px-3 text-base text-[#f3efe6] sm:text-sm"
            >
              {SPRITE_SET_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.displayName}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-medium text-[#c8c0b2]">
            <span>Màu bàn cờ</span>
            <select
              value={settings.boardThemeId}
              onChange={(e) => onUpdate({ boardThemeId: e.target.value as BoardThemeId })}
              className="min-h-11 rounded-lg border border-[#f3efe6]/15 bg-[#141210] px-3 text-base text-[#f3efe6] sm:text-sm"
            >
              {BOARD_THEMES.map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {theme.displayName}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-3">
        {(['w', 'b'] as const).flatMap((color) =>
          PREVIEW_TYPES.map((pt) => (
            <img
              key={`${color}-${pt}`}
              src={getColorTypeSpriteUrl(settings.spriteSetId, color, pt)}
              alt={PIECE_VIETNAMESE_NAME[pt]}
              className="pixel-sprite h-8 w-8 object-contain"
            />
          )),
        )}
      </div>
    </section>
  );
}

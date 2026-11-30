import { Cpu, RotateCcw, Volume2 } from 'lucide-react';
import type { AppSettings } from '../../constants/settings.ts';
import {
  BOARD_THEMES,
  SPRITE_SET_OPTIONS,
  getColorTypeSpriteUrl,
  type BoardThemeId,
  type SpriteSetId,
} from '../../constants/themes.ts';
import { useHealthQuery } from '../../hooks/useEngineQueries.ts';
import { PIECE_VIETNAMESE_NAME, type PieceType } from '../../shared/chess/index.ts';
import { EmptyState, ErrorState, LoadingState } from '../ui/StateNotice.tsx';
import { TopHudBar } from '../ui/TopHudBar.tsx';

const PREVIEW_TYPES: readonly PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k'];

interface SettingsScreenProps {
  settings: AppSettings;
  onUpdate: (patch: Partial<AppSettings>) => void;
  onReset: () => void;
  onBack: () => void;
}

export function SettingsScreen({
  settings,
  onUpdate,
  onReset,
  onBack,
}: SettingsScreenProps) {
  const healthQuery = useHealthQuery();

  return (
    <div className="flex min-h-dvh flex-col bg-[#12110f] pb-[env(safe-area-inset-bottom)]">
      <TopHudBar title="Cài đặt Gameplay" onBack={onBack} backLabel="Quay lại" />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-3 py-4 sm:px-6">
        <section className="flex flex-col gap-3 rounded-xl border border-[#f3efe6]/10 bg-[#1a1815] p-4">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-[#d49b38]" />
            <h2 className="text-sm font-bold text-[#f3efe6]">Trạng thái Engine Serverless (Stockfish 19)</h2>
          </div>
          {healthQuery.isLoading && <LoadingState message="Đang kiểm tra kết nối Node.js MVCS & Stockfish 19..." />}
          {healthQuery.isError && (
            <ErrorState
              message="Không kiểm tra được trạng thái Engine backend."
              onRetry={() => void healthQuery.refetch()}
            />
          )}
          {healthQuery.data && (
            <div className="rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-3 text-xs text-[#c8c0b2]">
              <p className="font-semibold text-[#f3efe6]">{healthQuery.data.engineName}</p>
              <p className="mt-0.5 text-[#9b9384]">{healthQuery.data.message}</p>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-4 rounded-xl border border-[#f3efe6]/10 bg-[#1a1815] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#f3efe6]">Bộ quân Pixel-Art & Màu bàn cờ</h2>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-3 text-xs font-semibold text-[#c8c0b2]"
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
            {PREVIEW_TYPES.map((pt) => (
              <img
                key={`w-${pt}`}
                src={getColorTypeSpriteUrl(settings.spriteSetId, 'w', pt)}
                alt={PIECE_VIETNAMESE_NAME[pt]}
                className="pixel-sprite h-8 w-8 object-contain"
              />
            ))}
            {PREVIEW_TYPES.map((pt) => (
              <img
                key={`b-${pt}`}
                src={getColorTypeSpriteUrl(settings.spriteSetId, 'b', pt)}
                alt={PIECE_VIETNAMESE_NAME[pt]}
                className="pixel-sprite h-8 w-8 object-contain"
              />
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-[#f3efe6]/10 bg-[#1a1815] p-4">
          <div className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-[#d49b38]" />
            <h2 className="text-sm font-bold text-[#f3efe6]">Âm thanh & Chế độ chơi</h2>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-xs text-[#e7e1d5]">
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onUpdate({ soundEnabled: e.target.checked })}
              className="h-5 w-5 accent-[#d49b38]"
            />
            <span>Bật hiệu ứng âm thanh khi đi quân, ăn quân và chiếu tướng</span>
          </label>

          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-xs text-[#e7e1d5]">
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => onUpdate({ reducedMotion: e.target.checked })}
              className="h-5 w-5 accent-[#d49b38]"
            />
            <span>Giảm chuyển động (Reduced Motion — tắt độ rung chiếu và nhịp trễ Bot)</span>
          </label>

          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-xs text-[#e7e1d5]">
            <input
              type="checkbox"
              checked={settings.devTwoPlayerEnabled}
              onChange={(e) => onUpdate({ devTwoPlayerEnabled: e.target.checked })}
              className="h-5 w-5 accent-[#d49b38]"
            />
            <span>Hiện nút “2 người (Dev)” trên màn hình chính</span>
          </label>

          <p className="pt-1 text-[11px] text-[#9b9384]">
            Đồ họa quân cờ: Pixel Art Chess bởi Devil&apos;s Work.shop (CC BY 4.0) · Lõi luật cờ TypeScript Perft-verified.
          </p>
        </section>
      </main>
    </div>
  );
}

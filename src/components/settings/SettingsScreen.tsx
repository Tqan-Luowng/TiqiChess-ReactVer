import { Cpu, Volume2 } from 'lucide-react';
import type { AppSettings } from '../../constants/settings.ts';
import { useHealthQuery } from '../../hooks/useEngineQueries.ts';
import { ErrorState, LoadingState } from '../ui/StateNotice.tsx';
import { TopHudBar } from '../ui/TopHudBar.tsx';
import { SettingsAppearanceCard } from './SettingsAppearanceCard.tsx';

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

        <SettingsAppearanceCard settings={settings} onUpdate={onUpdate} onReset={onReset} />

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

import { Settings, Volume2, VolumeX } from 'lucide-react';
import type { AppSettings } from '../../constants/settings.ts';
import type { useMatchController } from '../../hooks/useMatchController.ts';
import { EmptyState } from '../ui/StateNotice.tsx';
import { TopHudBar } from '../ui/TopHudBar.tsx';
import { MatchBoardPane } from './MatchBoardPane.tsx';
import { MatchRightSidebar } from './MatchRightSidebar.tsx';

interface MatchScreenProps {
  controller: ReturnType<typeof useMatchController>;
  settings: AppSettings;
  onToggleSound: () => void;
  onBackHome: () => void;
  onOpenOptions: () => void;
  onOpenReview: () => void;
}

export function MatchScreen({
  controller,
  settings,
  onToggleSound,
  onBackHome,
  onOpenOptions,
  onOpenReview,
}: MatchScreenProps) {
  const { gameState, config } = controller;

  if (!gameState || !config) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#12110f]">
        <TopHudBar title="Đấu trường" onBack={onBackHome} />
        <main className="mx-auto flex w-full max-w-xl flex-1 items-center p-4">
          <EmptyState
            title="Chưa có trận đấu đang mở"
            description="Hãy chọn một cấp độ Bot tại màn hình chính để bắt đầu ván cờ mới."
            action={
              <button
                type="button"
                onClick={onBackHome}
                className="min-h-11 rounded-lg bg-[#d49b38] px-4 text-xs font-bold text-[#12110f]"
              >
                Về chọn Bot
              </button>
            }
          />
        </main>
      </div>
    );
  }

  const handleLeave = () => {
    if (!config.devTwoPlayer && !gameState.isOver && gameState.moves.length > 0) {
      if (!window.confirm('Trận đấu chưa kết thúc. Rời trận sẽ tính Xin thua (RESIGN). Tiếp tục?')) {
        return;
      }
      controller.resignMatch();
    }
    onBackHome();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#12110f] pb-[env(safe-area-inset-bottom)]">
      <TopHudBar
        title={config.devTwoPlayer ? '2 Người (Dev)' : `vs Bot ${config.botLevel.name}`}
        onBack={handleLeave}
        backLabel="Home"
        rightSlot={
          <>
            <button
              type="button"
              onClick={onToggleSound}
              aria-label="Bật/tắt âm thanh"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-2.5 text-xs font-semibold text-[#c8c0b2]"
            >
              {settings.soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[#8de4b5]" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenOptions}
              aria-label="Cài đặt"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-2.5 text-xs font-semibold text-[#c8c0b2]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </>
        }
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-2 py-3 sm:px-6 lg:flex-row lg:items-start">
        <MatchBoardPane controller={controller} settings={settings} />
        <MatchRightSidebar
          controller={controller}
          onBackHome={onBackHome}
          onOpenReview={onOpenReview}
        />
      </main>
    </div>
  );
}

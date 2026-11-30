import { Cpu, Search, Settings, Shuffle, Swords, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AppSettings } from '../../constants/settings.ts';
import { getColorTypeSpriteUrl } from '../../constants/themes.ts';
import { useBotsQuery, useHealthQuery } from '../../hooks/useEngineQueries.ts';
import type { BotLevel } from '../../shared/bots/botCatalog.ts';
import type { Color } from '../../shared/chess/index.ts';
import { EmptyState, ErrorState, LoadingState } from '../ui/StateNotice.tsx';
import { TopHudBar } from '../ui/TopHudBar.tsx';
import { BotCard } from './BotCard.tsx';

type SidePick = 'w' | 'random' | 'b';
type BotGroupTab = 'CLASSIC' | 'UPGRADED';

interface HomeScreenProps {
  settings: AppSettings;
  hasRecentMatch: boolean;
  onStartMatch: (bot: BotLevel, playerColor: Color, devTwoPlayer: boolean) => void;
  onOpenReview: () => void;
  onOpenSettings: () => void;
}

export function HomeScreen({
  settings,
  hasRecentMatch,
  onStartMatch,
  onOpenReview,
  onOpenSettings,
}: HomeScreenProps) {
  const healthQuery = useHealthQuery();
  const botsQuery = useBotsQuery();

  const [botGroup, setBotGroup] = useState<BotGroupTab>('CLASSIC');
  const [selectedBotId, setSelectedBotId] = useState<number>(2);
  const [sidePick, setSidePick] = useState<SidePick>('w');

  const filteredBots = useMemo(() => {
    const all = botsQuery.data?.bots ?? [];
    if (!botsQuery.data?.stockfishAvailable) return all;
    const grouped = all.filter((b) => b.group === botGroup);
    return grouped.length > 0 ? grouped : all;
  }, [botGroup, botsQuery.data]);

  const selectedBot = useMemo(() => {
    return (
      filteredBots.find((b) => b.levelId === selectedBotId) ??
      filteredBots[1] ??
      filteredBots[0] ??
      null
    );
  }, [filteredBots, selectedBotId]);

  const launch = (bot: BotLevel | null, dev2p: boolean) => {
    if (!bot) return;
    const color: Color =
      sidePick === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sidePick;
    onStartMatch(bot, color, dev2p);
  };

  const sfReady = healthQuery.data?.stockfishAvailable ?? botsQuery.data?.stockfishAvailable ?? false;

  return (
    <div className="flex min-h-dvh flex-col bg-[#12110f] pb-[env(safe-area-inset-bottom)]">
      <TopHudBar
        title="TiqiChess"
        rightSlot={
          <>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                sfReady
                  ? 'border-[#1e7e52]/60 bg-[#13291f] text-[#8de4b5]'
                  : 'border-[#d49b38]/40 bg-[#241e14] text-[#e8be6c]'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              {healthQuery.isLoading ? 'Đang kiểm tra...' : sfReady ? 'Stockfish 19' : 'Dự phòng'}
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-3 text-xs font-semibold text-[#e7e1d5] hover:bg-[#28241e]"
            >
              <Settings className="h-4 w-4" />
              <span>Cài đặt</span>
            </button>
          </>
        }
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-3 py-4 sm:px-6 lg:flex-row">
        <section className="flex flex-1 flex-col gap-4 rounded-xl border border-[#f3efe6]/10 bg-[#1a1815] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-editorial text-xl font-bold text-[#f3efe6]">
                Chọn đối thủ trong Đấu trường
              </h2>
              <p className="mt-0.5 text-xs text-[#9b9384]">
                {botGroup === 'CLASSIC'
                  ? '6 cấp độ Stockfish 19 gốc theo Skill Level & UCI Elo.'
                  : '6 cấp độ Bot Nâng cấp (MultiPV + Khai cuộc ECO + chống lỗi máy hỏng).'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-1">
              {(['CLASSIC', 'UPGRADED'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setBotGroup(tab)}
                  className={`min-h-11 rounded-md px-3 text-xs font-semibold transition-colors ${
                    botGroup === tab
                      ? 'bg-[#262016] text-[#e8be6c] ring-1 ring-[#d49b38]/60'
                      : 'text-[#9b9384] hover:text-[#f3efe6]'
                  }`}
                >
                  {tab === 'CLASSIC' ? 'Stockfish Cổ điển' : 'Bot Nâng cấp'}
                </button>
              ))}
            </div>
          </div>

          {botsQuery.isLoading && <LoadingState message="Đang tải danh sách cấp độ Bot..." />}
          {botsQuery.isError && (
            <ErrorState
              message="Không tải được danh sách Bot từ máy chủ."
              onRetry={() => void botsQuery.refetch()}
            />
          )}
          {!botsQuery.isLoading && !botsQuery.isError && filteredBots.length === 0 && (
            <EmptyState
              title="Chưa có Bot khả dụng"
              description="Không tìm thấy cấu hình đối thủ nào trong nhóm này."
            />
          )}
          {!botsQuery.isLoading && !botsQuery.isError && filteredBots.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredBots.map((bot) => (
                <BotCard
                  key={bot.levelId}
                  bot={bot}
                  selected={selectedBot?.levelId === bot.levelId}
                  spriteSetId={settings.spriteSetId}
                  onSelect={(b) => setSelectedBotId(b.levelId)}
                  onDoubleSelect={(b) => launch(b, false)}
                />
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-[#f3efe6]/10 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-[#c8c0b2]">Quân bạn cầm:</span>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-1">
                {(['w', 'random', 'b'] as const).map((pick) => (
                  <button
                    key={pick}
                    type="button"
                    onClick={() => setSidePick(pick)}
                    className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-semibold ${
                      sidePick === pick
                        ? 'bg-[#262016] text-[#e8be6c] ring-1 ring-[#d49b38]/60'
                        : 'text-[#9b9384] hover:text-[#f3efe6]'
                    }`}
                  >
                    {pick === 'random' ? (
                      <Shuffle className="h-3.5 w-3.5" />
                    ) : (
                      <img
                        src={getColorTypeSpriteUrl(settings.spriteSetId, pick, 'k')}
                        alt=""
                        className="pixel-sprite h-4 w-4 object-contain"
                      />
                    )}
                    <span>{pick === 'w' ? 'Trắng' : pick === 'b' ? 'Đen' : 'Ngẫu nhiên'}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                disabled={!selectedBot}
                onClick={() => launch(selectedBot, false)}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#d49b38] px-5 text-sm font-bold text-[#12110f] hover:bg-[#e2ae4e] disabled:opacity-50"
              >
                <Swords className="h-4 w-4" />
                Bắt đầu trận đấu
              </button>
              {settings.devTwoPlayerEnabled && (
                <button
                  type="button"
                  disabled={!selectedBot}
                  onClick={() => launch(selectedBot, true)}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-4 text-xs font-semibold text-[#e7e1d5] hover:bg-[#28241e]"
                >
                  <Users className="h-4 w-4" />
                  2 người (Dev)
                </button>
              )}
            </div>
          </div>
        </section>

        <aside className="flex w-full flex-col gap-3 rounded-xl border border-[#f3efe6]/10 bg-[#1a1815] p-4 lg:w-72">
          <h3 className="text-sm font-semibold text-[#f3efe6]">Phân tích & Tùy chỉnh</h3>
          <button
            type="button"
            onClick={onOpenReview}
            className="inline-flex min-h-11 items-center gap-2.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-3.5 text-left text-xs font-semibold text-[#f3efe6] hover:border-[#d49b38]/50 hover:bg-[#28241e]"
          >
            <Search className="h-4 w-4 text-[#d49b38]" />
            <span>{hasRecentMatch ? 'Xem lại ván vừa đấu' : 'Xem lại & Phân tích ván mẫu'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-11 items-center gap-2.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-3.5 text-left text-xs font-semibold text-[#c8c0b2] hover:bg-[#28241e] hover:text-[#f3efe6]"
          >
            <Settings className="h-4 w-4 text-[#9b9384]" />
            <span>Giao diện, Quân cờ & Âm thanh</span>
          </button>
          <div className="mt-auto rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-3 text-xs leading-relaxed text-[#9b9384]">
            Phiên bản web tập trung hoàn toàn vào Gameplay: Đấu Bot Stockfish 19, Chấm nước đi
            trực tiếp kiểu Chess.com, Đọc khai cuộc ECO và Thử biến giả định.
          </div>
        </aside>
      </main>
    </div>
  );
}

import type { SpriteSetId } from '../../constants/themes.ts';
import type { BotLevel } from '../../shared/bots/botCatalog.ts';
import { EmptyState, ErrorState, LoadingState } from '../ui/StateNotice.tsx';
import { BotCard } from './BotCard.tsx';

interface HomeBotGridProps {
  bots: readonly BotLevel[];
  selectedBotId: number | undefined;
  spriteSetId: SpriteSetId;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onSelect: (bot: BotLevel) => void;
  onDoubleSelect: (bot: BotLevel) => void;
}

export function HomeBotGrid({
  bots,
  selectedBotId,
  spriteSetId,
  isLoading,
  isError,
  onRetry,
  onSelect,
  onDoubleSelect,
}: HomeBotGridProps) {
  if (isLoading) {
    return <LoadingState message="Đang tải danh sách cấp độ Bot..." />;
  }
  if (isError) {
    return <ErrorState message="Không tải được danh sách Bot từ máy chủ." onRetry={onRetry} />;
  }
  if (bots.length === 0) {
    return (
      <EmptyState
        title="Chưa có Bot khả dụng"
        description="Không tìm thấy cấu hình đối thủ nào trong nhóm này."
      />
    );
  }
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {bots.map((bot) => (
        <BotCard
          key={bot.levelId}
          bot={bot}
          selected={selectedBotId === bot.levelId}
          spriteSetId={spriteSetId}
          onSelect={onSelect}
          onDoubleSelect={onDoubleSelect}
        />
      ))}
    </div>
  );
}

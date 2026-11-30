import { Shuffle, Swords, Users } from 'lucide-react';
import type { SpriteSetId } from '../../constants/themes.ts';
import { getColorTypeSpriteUrl } from '../../constants/themes.ts';
import type { BotLevel } from '../../shared/bots/botCatalog.ts';

export type SidePick = 'w' | 'random' | 'b';

interface HomeLaunchFooterProps {
  spriteSetId: SpriteSetId;
  sidePick: SidePick;
  selectedBot: BotLevel | null;
  devTwoPlayerEnabled: boolean;
  onChangeSide: (side: SidePick) => void;
  onStartMatch: () => void;
  onStartDevMatch: () => void;
}

export function HomeLaunchFooter({
  spriteSetId,
  sidePick,
  selectedBot,
  devTwoPlayerEnabled,
  onChangeSide,
  onStartMatch,
  onStartDevMatch,
}: HomeLaunchFooterProps) {
  return (
    <div className="flex flex-col gap-3 border-t border-[#f3efe6]/10 pt-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-[#c8c0b2]">Quân bạn cầm:</span>
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-1">
          {(['w', 'random', 'b'] as const).map((pick) => (
            <button
              key={pick}
              type="button"
              onClick={() => onChangeSide(pick)}
              className={`inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-md px-2 text-xs font-semibold sm:gap-1.5 sm:px-2.5 ${
                sidePick === pick
                  ? 'bg-[#262016] text-[#e8be6c] ring-1 ring-[#d49b38]/60'
                  : 'text-[#9b9384] hover:text-[#f3efe6]'
              }`}
            >
              {pick === 'random' ? (
                <Shuffle className="h-3.5 w-3.5" />
              ) : (
                <img
                  src={getColorTypeSpriteUrl(spriteSetId, pick, 'k')}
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
          onClick={onStartMatch}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#d49b38] px-5 text-sm font-bold text-[#12110f] hover:bg-[#e2ae4e] disabled:opacity-50"
        >
          <Swords className="h-4 w-4" />
          Bắt đầu trận đấu
        </button>
        {devTwoPlayerEnabled && (
          <button
            type="button"
            disabled={!selectedBot}
            onClick={onStartDevMatch}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-4 text-xs font-semibold text-[#e7e1d5] hover:bg-[#28241e]"
          >
            <Users className="h-4 w-4" />
            2 người (Dev)
          </button>
        )}
      </div>
    </div>
  );
}

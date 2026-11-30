import { getColorTypeSpriteUrl, type SpriteSetId } from '../../constants/themes.ts';
import type { BotLevel } from '../../shared/bots/botCatalog.ts';

interface BotCardProps {
  bot: BotLevel;
  selected: boolean;
  spriteSetId: SpriteSetId;
  onSelect: (bot: BotLevel) => void;
  onDoubleSelect: (bot: BotLevel) => void;
}

export function BotCard({
  bot,
  selected,
  spriteSetId,
  onSelect,
  onDoubleSelect,
}: BotCardProps) {
  const activeBarColor = bot.tier >= 5 ? '#d49b38' : '#2c9b68';

  return (
    <button
      type="button"
      onClick={() => onSelect(bot)}
      onDoubleClick={() => onDoubleSelect(bot)}
      aria-pressed={selected}
      className={`flex w-full flex-col gap-2 rounded-xl border p-3.5 text-left transition-colors ${
        selected
          ? 'border-[#d49b38] bg-[#262016]'
          : 'border-[#f3efe6]/10 bg-[#201d19] hover:border-[#f3efe6]/25 hover:bg-[#28241e]'
      }`}
    >
      <div className="flex items-center gap-2.5">
        <img
          src={getColorTypeSpriteUrl(spriteSetId, 'b', bot.iconPiece)}
          alt={bot.name}
          className="pixel-sprite h-9 w-9 shrink-0 object-contain"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold text-[#f3efe6]">{bot.name}</div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="font-notation rounded border border-[#d49b38]/35 bg-[#241e14] px-1.5 py-0.5 text-[11px] font-bold text-[#e8be6c]">
              ~{bot.approxElo} ELO
            </span>
            <div className="flex items-center gap-0.5" aria-label={`Sức mạnh ${bot.tier}/6`}>
              {[1, 2, 3, 4, 5, 6].map((seg) => (
                <span
                  key={seg}
                  style={{ backgroundColor: seg <= bot.tier ? activeBarColor : '#2f2a23' }}
                  className="h-1 w-3 rounded-xs"
                />
              ))}
            </div>
          </div>
        </div>
      </div>
      <p className="line-clamp-2 text-xs leading-relaxed text-[#9b9384]">{bot.description}</p>
    </button>
  );
}

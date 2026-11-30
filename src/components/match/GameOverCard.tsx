import { Home, Search, Swords } from 'lucide-react';

interface GameOverCardProps {
  headline: string;
  pgnResult: string;
  detail: string;
  moveCount: number;
  hasMoves: boolean;
  onOpenReview: () => void;
  onRematch: () => void;
  onBackHome: () => void;
}

export function GameOverCard({
  headline,
  pgnResult,
  detail,
  moveCount,
  hasMoves,
  onOpenReview,
  onRematch,
  onBackHome,
}: GameOverCardProps) {
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-[#d49b38]/60 bg-[#1c1813] p-3.5">
      <div>
        <h3 className="font-editorial text-lg font-bold text-[#e8be6c]">
          {headline} ({pgnResult})
        </h3>
        <p className="text-xs text-[#9b9384]">{detail}</p>
      </div>
      <button
        type="button"
        disabled={!hasMoves}
        onClick={onOpenReview}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#d49b38] px-4 text-xs font-bold text-[#12110f] hover:bg-[#e2ae4e] disabled:opacity-40"
      >
        <Search className="h-4 w-4" />
        Phân tích & Xem lại ({Math.ceil(moveCount / 2)} nước)
      </button>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onRematch}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[#d49b38]/40 bg-[#262016] px-3 text-xs font-semibold text-[#f3efe6]"
        >
          <Swords className="h-3.5 w-3.5" />
          Đấu lại
        </button>
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-3 text-xs font-semibold text-[#e7e1d5]"
        >
          <Home className="h-3.5 w-3.5" />
          Về Home
        </button>
      </div>
    </div>
  );
}

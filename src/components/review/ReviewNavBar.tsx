import {
  ChevronLeft,
  ChevronRight,
  GitBranch,
  RefreshCw,
  SkipBack,
  SkipForward,
  Undo2,
} from 'lucide-react';

interface ReviewNavBarProps {
  currentPly: number;
  totalPlies: number;
  sandboxActive: boolean;
  onJump: (ply: number) => void;
  onFlip: () => void;
  onToggleSandbox: (beforeMove: boolean) => void;
}

export function ReviewNavBar({
  currentPly,
  totalPlies,
  sandboxActive,
  onJump,
  onFlip,
  onToggleSandbox,
}: ReviewNavBarProps) {
  return (
    <div className="mx-auto flex w-full max-w-[min(calc(100vw-1rem),440px)] lg:max-w-[520px] flex-wrap items-center justify-between gap-1.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onJump(0)}
          aria-label="Thế khởi đầu"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#f3efe6]/15 bg-[#201d19] text-[#e7e1d5]"
        >
          <SkipBack className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onJump(currentPly - 1)}
          aria-label="Nước trước"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#f3efe6]/15 bg-[#201d19] text-[#e7e1d5]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onJump(currentPly + 1)}
          aria-label="Nước sau"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#f3efe6]/15 bg-[#201d19] text-[#e7e1d5]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onJump(totalPlies)}
          aria-label="Nước cuối"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#f3efe6]/15 bg-[#201d19] text-[#e7e1d5]"
        >
          <SkipForward className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onFlip}
          aria-label="Xoay bàn"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#f3efe6]/15 bg-[#201d19] text-[#c8c0b2]"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onToggleSandbox(false)}
          className={`inline-flex min-h-11 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
            sandboxActive
              ? 'border-[#4da6e8] bg-[#132231] text-[#8ec5eb]'
              : 'border-[#f3efe6]/15 bg-[#201d19] text-[#8ec5eb]'
          }`}
        >
          <GitBranch className="h-3.5 w-3.5" />
          {sandboxActive ? 'Thoát' : 'Thử biến'}
        </button>
        <button
          type="button"
          disabled={currentPly === 0}
          onClick={() => onToggleSandbox(true)}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-2.5 text-xs font-semibold text-[#e8be6c] disabled:opacity-40"
        >
          <Undo2 className="h-3.5 w-3.5" /> Thử lại
        </button>
      </div>
    </div>
  );
}

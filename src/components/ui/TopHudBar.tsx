import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';

interface TopHudBarProps {
  title: string;
  onBack?: () => void;
  backLabel?: string;
  leftExtra?: ReactNode;
  rightSlot?: ReactNode;
}

export function TopHudBar({
  title,
  onBack,
  backLabel = 'Trang chủ',
  leftExtra,
  rightSlot,
}: TopHudBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#f3efe6]/10 bg-[#161411]/95 backdrop-blur-sm pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-3 py-2 text-xs font-semibold text-[#c8c0b2] hover:bg-[#28241e] hover:text-[#f3efe6]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{backLabel}</span>
            </button>
          ) : (
            <img
              src="/assets/icons/app-logo.png"
              alt="TiqiChess"
              className="h-7 w-7 rounded object-contain"
            />
          )}
          <h1 className="font-editorial truncate text-base font-bold text-[#f3efe6] sm:text-lg">
            {title}
          </h1>
          {leftExtra}
        </div>
        {rightSlot && <div className="flex flex-wrap items-center gap-2">{rightSlot}</div>}
      </div>
    </header>
  );
}

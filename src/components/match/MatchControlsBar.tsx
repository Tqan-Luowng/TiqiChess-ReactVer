import { Flag, Handshake, Redo2, RefreshCw, Undo2 } from 'lucide-react';

interface MatchControlsBarProps {
  canUndo: boolean;
  canRedo: boolean;
  botThinking: boolean;
  sandboxActive: boolean;
  gameOver: boolean;
  isDrawPending: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onFlip: () => void;
  onOfferDraw: () => void;
  onResign: () => void;
}

export function MatchControlsBar({
  canUndo,
  canRedo,
  botThinking,
  sandboxActive,
  gameOver,
  isDrawPending,
  onUndo,
  onRedo,
  onFlip,
  onOfferDraw,
  onResign,
}: MatchControlsBarProps) {
  return (
    <div className="grid grid-cols-5 gap-1.5">
      <button
        type="button"
        disabled={!canUndo}
        onClick={onUndo}
        title="Lùi nước (Ctrl+Z)"
        className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-1 text-[11px] font-semibold text-[#e8be6c] disabled:opacity-40"
      >
        <Undo2 className="h-4 w-4" />
        <span>Lùi</span>
      </button>
      <button
        type="button"
        disabled={!canRedo}
        onClick={onRedo}
        title="Tiến nước (Ctrl+Y)"
        className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-1 text-[11px] font-semibold text-[#8de4b5] disabled:opacity-40"
      >
        <Redo2 className="h-4 w-4" />
        <span>Tiến</span>
      </button>
      <button
        type="button"
        onClick={onFlip}
        className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-1 text-[11px] font-semibold text-[#c8c0b2]"
      >
        <RefreshCw className="h-4 w-4" />
        <span>Xoay</span>
      </button>
      <button
        type="button"
        disabled={botThinking || sandboxActive || gameOver || isDrawPending}
        onClick={onOfferDraw}
        className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-1 text-[11px] font-semibold text-[#c8c0b2] disabled:opacity-40"
      >
        <Handshake className="h-4 w-4" />
        <span>Hòa</span>
      </button>
      <button
        type="button"
        disabled={botThinking || sandboxActive || gameOver}
        onClick={onResign}
        className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border border-[#b83838]/40 bg-[#251515] px-1 text-[11px] font-semibold text-[#fca5a5] disabled:opacity-40"
      >
        <Flag className="h-4 w-4" />
        <span>Thua</span>
      </button>
    </div>
  );
}

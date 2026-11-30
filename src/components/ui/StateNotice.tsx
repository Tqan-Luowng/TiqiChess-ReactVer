import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

export function LoadingState({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-3 rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-4 text-sm text-[#c8c0b2]"
    >
      <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#d49b38]" />
      <span>{message}</span>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  retryLabel = 'Thử lại',
}: {
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-lg border border-[#b83838]/50 bg-[#231414] p-4 text-sm text-[#fca5a5] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#fca5a5]" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#f3efe6]/15 bg-[#201d19] px-3 py-2 text-xs font-semibold text-[#f3efe6] hover:bg-[#28241e]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-[#f3efe6]/10 bg-[#141210] px-4 py-6 text-center">
      <Inbox className="h-6 w-6 text-[#9b9384]" />
      <p className="text-sm font-semibold text-[#f3efe6]">{title}</p>
      <p className="max-w-sm text-xs text-[#9b9384]">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

import type { OpeningContext } from '../../shared/analysis/index.ts';
import { EmptyState } from '../ui/StateNotice.tsx';

interface OpeningGuideTabProps {
  context: OpeningContext;
  canPreview: boolean;
  onPreviewArrow: (uci: string, primary: boolean) => void;
}

export function OpeningGuideTab({
  context,
  canPreview,
  onPreviewArrow,
}: OpeningGuideTabProps) {
  return (
    <div className="flex max-h-72 flex-col gap-3 overflow-y-auto pr-1 lg:max-h-80">
      <div className="rounded-lg border border-[#c9b8fb]/30 bg-[#191622] p-3">
        <span className="inline-block rounded bg-[#2a223b] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#c9b8fb]">
          {context.inTheoryNow ? 'ĐANG TRONG SÁCH LÝ THUYẾT' : 'ĐÃ RẼ SANG TRUNG CUỘC TỰ DO'}
        </span>
        <h4 className="mt-1.5 text-sm font-bold text-[#f3efe6]">{context.currentOpeningName}</h4>
        <p className="mt-1 text-xs leading-relaxed text-[#c8c0b2]">{context.strategicSummary}</p>
      </div>

      {context.nextTheoryMoves.length === 0 && context.switchOptions.length === 0 && (
        <EmptyState
          title="Đã ra khỏi cây khai cuộc mẫu"
          description="Thế cờ hiện tại chuyển sang giai đoạn trung cuộc tự do."
        />
      )}

      {context.nextTheoryMoves.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-[#1e7e52]/40 bg-[#131f19] p-3">
          <span className="text-xs font-bold text-[#8de4b5]">
            Triển khai tiếp theo theo mạch chuẩn
          </span>
          {context.nextTheoryMoves.map((c) => (
            <button
              key={c.moveUci}
              type="button"
              disabled={!canPreview}
              onClick={() => onPreviewArrow(c.moveUci, true)}
              className="min-h-11 rounded-md border border-[#f3efe6]/10 bg-[#1a1815] px-2.5 py-1.5 text-left text-xs text-[#f3efe6] hover:border-[#8de4b5]/50 disabled:opacity-60"
            >
              <span className="font-notation font-bold text-[#8de4b5]">{c.moveSan}</span> →{' '}
              {c.resultingOpeningName}
              {c.sampleFollowUp && (
                <span className="text-[#9b9384]"> ({c.sampleFollowUp})</span>
              )}
            </button>
          ))}
        </div>
      )}

      {context.switchOptions.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-[#d49b38]/35 bg-[#1e1a12] p-3">
          <span className="text-xs font-bold text-[#e8be6c]">Nhánh rẽ / Đổi hướng khai cuộc</span>
          {context.switchOptions.map((alt) => (
            <button
              key={alt.moveUci}
              type="button"
              disabled={!canPreview || !context.inTheoryNow}
              onClick={() => onPreviewArrow(alt.moveUci, false)}
              className="min-h-11 rounded-md border border-[#f3efe6]/10 bg-[#1a1815] px-2.5 py-1.5 text-left text-xs text-[#e7e1d5] hover:border-[#d49b38]/50 disabled:opacity-60"
            >
              <span className="font-notation font-bold text-[#e8be6c]">{alt.moveSan}</span> →{' '}
              {alt.resultingOpeningName}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

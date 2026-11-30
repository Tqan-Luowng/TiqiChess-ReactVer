import type { PlayedMove } from '../../shared/chess/index.ts';
import { EmptyState } from '../ui/StateNotice.tsx';

export function MoveNotationTab({ moves }: { moves: readonly PlayedMove[] }) {
  if (moves.length === 0) {
    return (
      <EmptyState
        title="Chưa có nước đi nào"
        description="Chạm hoặc kéo quân trên bàn cờ để thực hiện nước mở màn."
      />
    );
  }

  const rows: Array<{ num: number; white: string; black: string }> = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({
      num: Math.floor(i / 2) + 1,
      white: moves[i]?.san ?? '',
      black: moves[i + 1]?.san ?? '',
    });
  }

  return (
    <div className="max-h-64 overflow-y-auto rounded-lg border border-[#f3efe6]/10 bg-[#141210] lg:max-h-80">
      <table className="font-notation w-full border-collapse text-xs">
        <thead className="sticky top-0 bg-[#1a1815] text-[#9b9384]">
          <tr className="border-b border-[#f3efe6]/10">
            <th className="w-10 px-2.5 py-2 text-right font-semibold">#</th>
            <th className="px-3 py-2 text-left font-semibold">Trắng</th>
            <th className="px-3 py-2 text-left font-semibold">Đen</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.num} className="border-b border-[#f3efe6]/5 last:border-0">
              <td className="px-2.5 py-1.5 text-right text-[#9b9384]">{r.num}.</td>
              <td className="px-3 py-1.5 font-semibold text-[#f3efe6]">{r.white}</td>
              <td className="px-3 py-1.5 font-semibold text-[#e7e1d5]">{r.black}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

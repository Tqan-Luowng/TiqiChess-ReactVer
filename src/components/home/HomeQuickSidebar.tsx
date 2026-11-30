import { Search, Settings } from 'lucide-react';

interface HomeQuickSidebarProps {
  hasRecentMatch: boolean;
  onOpenReview: () => void;
  onOpenSettings: () => void;
}

export function HomeQuickSidebar({
  hasRecentMatch,
  onOpenReview,
  onOpenSettings,
}: HomeQuickSidebarProps) {
  return (
    <aside className="flex w-full flex-col gap-3 rounded-xl border border-[#f3efe6]/10 bg-[#1a1815] p-4 lg:w-72">
      <h3 className="text-sm font-semibold text-[#f3efe6]">Phân tích & Tùy chỉnh</h3>
      <button
        type="button"
        onClick={onOpenReview}
        className="inline-flex min-h-11 items-center gap-2.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-3.5 text-left text-xs font-semibold text-[#f3efe6] hover:border-[#d49b38]/50 hover:bg-[#28241e]"
      >
        <Search className="h-4 w-4 text-[#d49b38]" />
        <span>{hasRecentMatch ? 'Xem lại ván vừa đấu' : 'Xem lại & Phân tích ván mẫu'}</span>
      </button>
      <button
        type="button"
        onClick={onOpenSettings}
        className="inline-flex min-h-11 items-center gap-2.5 rounded-lg border border-[#f3efe6]/15 bg-[#201d19] px-3.5 text-left text-xs font-semibold text-[#c8c0b2] hover:bg-[#28241e] hover:text-[#f3efe6]"
      >
        <Settings className="h-4 w-4 text-[#9b9384]" />
        <span>Giao diện, Quân cờ & Âm thanh</span>
      </button>
      <div className="mt-auto rounded-lg border border-[#f3efe6]/10 bg-[#141210] p-3 text-xs leading-relaxed text-[#9b9384]">
        Phiên bản web tập trung hoàn toàn vào Gameplay: Đấu Bot Stockfish 19, Chấm nước đi trực tiếp
        kiểu Chess.com, Đọc khai cuộc ECO và Thử biến giả định.
      </div>
    </aside>
  );
}

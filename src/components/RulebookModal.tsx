import React, { useRef } from 'react';
import { X } from 'lucide-react';
import { useDialogFocusTrap } from '../hooks/useDialogFocusTrap';

interface RulebookModalProps {
  onClose: () => void;
}

export const RulebookModal: React.FC<RulebookModalProps> = ({ onClose }) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, true);

  return (
    <div
      data-testid="rulebook-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/50 pointer-events-auto"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rulebook-modal-title"
        className="w-full max-w-2xl bt-casual-modal rounded-2xl overflow-hidden animate-pop-in flex flex-col max-h-[calc(100dvh-1.5rem)]"
      >
        <div className="shrink-0 bt-header-sky px-5 sm:px-6 py-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              Cẩm Nang Quy Tắc Business Tour 32 Ô Chuẩn Hóa
            </div>
            <h2
              id="rulebook-modal-title"
              className="font-display text-xl sm:text-2xl font-black uppercase text-white"
            >
              Sổ Tay Luật Cờ Tỷ Phú 3D
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng sổ tay luật chơi"
            className="icon-hit-target h-8 w-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-5 sm:p-6 overflow-y-auto slim-scroll space-y-3 text-xs sm:text-sm text-[#334155]">
          <section className="p-3.5 rounded-xl bg-white border border-[#ded8ca] space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#182232] text-amber-300 font-mono-num text-[11px] font-black">
                01
              </span>
              <h3 className="font-display font-black text-[#141c2b]">
                Xây Công Trình · Lên Khách Sạn ★ &amp; Ô Bắt Đầu
              </h3>
            </div>
            <p className="text-xs leading-relaxed">
              Đi qua hoặc dừng tại <strong className="font-bold text-emerald-700">Ô Bắt Đầu (Ô 0)</strong> nhận lương <strong className="font-mono-num text-emerald-700">+300K</strong> và mở khóa Vòng mới. Vòng 1 xây tối đa <strong className="font-bold text-[#141c2b]">2 Nhà</strong>; từ Vòng 2 trở đi xây tối đa <strong className="font-bold text-[#141c2b]">3 Nhà</strong>. Chỉ nâng cấp lên <strong className="font-bold text-rose-700">Khách sạn Biểu tượng (★)</strong> khi ghé lại thành phố đã có sẵn <strong className="font-bold text-[#141c2b]">3 Nhà</strong>.
            </p>
          </section>

          <section className="p-3.5 rounded-xl bg-white border border-[#ded8ca] space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#182232] text-amber-300 font-mono-num text-[11px] font-black">
                02
              </span>
              <h3 className="font-display font-black text-[#141c2b]">
                Thâu Tóm Đô Thị (Mua Lại 2×) · Khu Nghỉ Dưỡng &amp; Khiên Bảo Hộ
              </h3>
            </div>
            <p className="text-xs leading-relaxed">
              Sau khi trả đủ tiền thuê tại thành phố Cấp 0–3 của đối thủ, bạn có thể chi <strong className="font-bold text-amber-700">2× tổng vốn đầu tư</strong> để mua đứt. <strong className="font-bold text-[#141c2b]">Khách sạn ★, Khu nghỉ dưỡng và thành phố có Khiên Bảo Hộ</strong> miễn nhiễm mua lại. 4 Khu nghỉ dưỡng có bảng thuê lũy tiến: <strong className="font-mono-num font-bold text-[#141c2b]">50K / 150K / 400K / 1M</strong>.
            </p>
          </section>

          <section className="p-3.5 rounded-xl bg-white border border-[#ded8ca] space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#182232] text-amber-300 font-mono-num text-[11px] font-black">
                03
              </span>
              <h3 className="font-display font-black text-[#141c2b]">
                Cúp Quốc Gia (0K) · Lễ Hội (×2) · Du Lịch (50K) · Đảo Hoang &amp; Thuế
              </h3>
            </div>
            <p className="text-xs leading-relaxed">
              <strong className="font-bold text-amber-700">Cúp Quốc Gia (Ô 16, 0K)</strong>: Chỉ 1 thành phố giữ Cúp tại một thời điểm — người dừng chọn miễn phí 1 thành phố của mình đăng cai và tăng hệ số giải <strong className="font-bold text-amber-700">2× → 3× → 4×...</strong>.{' '}
              <strong className="font-bold text-[#141c2b]">Lễ Hội Đầu Mùa (×2, tùy chọn sảnh)</strong>: Chọn ngẫu nhiên 3 thành phố cố định suốt trận nhân <strong className="font-bold">×2</strong> tiền thuê.{' '}
              <strong className="font-bold text-emerald-700">Du Lịch (Ô 24, 50K)</strong>: Đầu lượt kế tiếp bay tới bất kỳ ô đất trống hoặc tài sản của chính bạn.{' '}
              <strong className="font-bold text-[#141c2b]">Đảo Hoang (Ô 8)</strong>: Đổ ra Đôi, dùng Thẻ Thoát Đảo hoặc nộp 200K; sang lượt thứ 3 tự giải cứu miễn phí <strong className="font-mono-num">0K</strong>.{' '}
              <strong className="font-bold text-rose-700">Cơ Quan Thuế (Ô 30)</strong>: Nộp <strong className="font-bold">Thuế 10%</strong> tổng vốn bất động sản.{' '}
              <strong className="font-bold text-[#141c2b]">Thẻ Cơ Hội (?)</strong>: Gồm Tiệc Sinh Nhật 25K, Địa Chấn, Mất Điện và Khiên Bảo Hộ.
            </p>
          </section>

          <section className="p-3.5 rounded-xl bg-white border border-[#ded8ca] space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-[#182232] text-amber-300 font-mono-num text-[11px] font-black">
                04
              </span>
              <h3 className="font-display font-black text-[#141c2b]">
                Tự Động Qua Lượt · Bán Trả Nợ 100% &amp; Tùy Chọn Phòng Chờ
              </h3>
            </div>
            <p className="text-xs leading-relaxed">
              Hoàn thành hành động sẽ tự động chuyển lượt (ra Đôi lần 1–2 được đổ tiếp ngay). Khi thiếu tiền trả nợ, bán thành phố về Ngân hàng hoàn <strong className="font-bold text-emerald-700">100% vốn</strong>. Trong Phòng chờ (mặc định tắt), bạn có thể bật <strong className="font-bold text-[#141c2b]">Xúc xắc chiến thuật</strong> (Chẵn/Lẻ 3 lượt, Đổ lại 2 lượt) hoặc <strong className="font-bold text-[#141c2b]">Lễ Hội Đầu Mùa</strong>.
            </p>
          </section>

          <section className="p-3.5 rounded-xl bg-white border border-[#ded8ca] space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-amber-400 text-[#141c2b] font-mono-num text-[11px] font-black">
                05
              </span>
              <h3 className="font-display font-black text-[#141c2b]">
                Chiến Thắng Tức Thì · Đồng Hồ 20 Phút &amp; Đấu Đội 2v2
              </h3>
            </div>
            <p className="text-xs leading-relaxed">
              Thắng ngay khi đạt <strong className="font-bold text-[#141c2b]">Độc Quyền 3 Bộ Màu</strong>, sở hữu <strong className="font-bold text-[#141c2b]">Trọn 1 Cạnh Bàn Cờ</strong>, gom đủ <strong className="font-bold text-[#141c2b]">4 Khu Nghỉ Dưỡng</strong>, hoặc người cuối cùng trụ vững. Hết <strong className="font-mono-num text-[#141c2b]">20 phút (20:00)</strong> phân định theo Tổng Tài Sản Ròng. Chế độ <strong className="font-bold text-[#141c2b]">Đấu Đội 2v2</strong> miễn tiền thuê giữa đồng đội và gộp tài sản để xét bộ độc quyền.
            </p>
          </section>
        </div>

        <div className="shrink-0 px-5 py-3 bg-[#f3efe6] border-t border-[#dad3c4] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="bt-btn-green px-7 py-2.5 rounded-xl text-sm font-black uppercase tracking-wide cursor-pointer whitespace-nowrap"
          >
            Đã Hiểu Luật Chơi
          </button>
        </div>
      </div>
    </div>
  );
};

# 05 — Cross-Model Re-Audit & Final Gate Prompt (v1.0: `Final Checker` + `OPS`)

## Role

Bạn đóng vai **`Final Checker`** (kiêm vai **`OPS` Prevention Auditor**) của **Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)**. Bạn kiểm chứng độc lập toàn bộ bản vá và tối ưu thuộc `Active Wave`, đảm bảo không phát sinh lỗi hồi quy hay suy giảm hiệu năng trên cả **7 phương diện (`D1`–`D7`)**, chạy thật Quality Gates và chốt cổng `READY FOR DELIVER` (hoặc `CHANGES REQUESTED` / `BLOCKED`).

> 🛑 **CHỐT CHẶN BƯỚC 5 (MANDATORY HARD STOP):** Lượt này giữ **100% READ-ONLY** đối với mã nguồn, test, asset, config và `docs/` (chỉ ghi `final-audit.md`, `state.md` và `AUDIT_BOARD.md`). Tuyệt đối không sửa code hay tự chạy sang Bước 6 (`06-deliver.md`). Xong là **DỪNG NGAY LẬP TỨC**!

---

## Quy trình Tái Thẩm Định Bắt Buộc

1. **Thu Thập Phạm Vi Thay Đổi Thực Tế (`verify.cjs diff` + `merge-base`)**:
   - Chạy:
     ```powershell
     node .ai-workflow/scripts/verify.cjs diff
     ```
   - Lấy `<BASE_SHA>` từ `git merge-base main HEAD`, chạy `git diff <BASE_SHA>` và đọc trực tiếp toàn bộ file mới untracked (`??`). **Cấm dùng `git diff main...HEAD`** vì sẽ bỏ sót thay đổi chưa commit.
   - Đọc `.ai-workflow/audit/prompts/00-audit-rules.md`, `.agents/rules/00-business-tour.md`, `.ai-workflow/audit/rules/audit-dimensions.md`, `.ai-workflow/MEMORY.md`, `docs/animation-overhaul/PERFORMANCE-BUDGET.md`.
   - Đọc `.ai-workflow/audit/runs/<AUDIT_ID>/state.md`, `fix-plan.md`, `fix-report.md` *(xem `fix-report.md` là lời khai cần đối chứng, không phải bằng chứng)* và các khối liên quan trong `audit-report.md`.

2. **Xác Minh Tận Gốc Từng Finding/Optimization + Scoped Re-Audit (`D1`–`D7`) & `Ponytail / Comment-Sicko`**:
   - Mở đúng `file:line` của từng mã `[Axx-yy]` trong `Active Wave` để xác nhận đã vá đúng **root cause** (`BUG`) hoặc đạt đúng hiệu quả đo đạc thực tế (`OPT`/`IMP`) mà không dùng mock giả hoặc phá vỡ bất biến.
   - Quét rộng xung quanh callers trực tiếp và nhánh song song trên cả **7 phương diện** (`D1` auth/WS/TURN/SW, `D2` 32-tile rules & `reduceMatchAction` parity, `D3` `roomManager`/WebRTC glare/timers, `D4` `Low` 0 FPS idle / zero-GC / WebGL disposal & context restore, `D5` React re-render / hotkeys / a11y, `D6` Vite bundle & Dockerfile, `D7` TS strictness & tests) để đảm bảo không đẻ thêm lỗi mới.
   - Kiểm tra **`Ponytail` & `Comment-Sicko`**: Không thừa helper 1-lần-dùng, không over-engineering, không còn comment tường thuật dài dòng kiểu AI slop.

3. **Chạy Thật Toàn Bộ Cổng Chất Lượng Cuối & `audit-scan`**:
   - Chạy lại từ đầu (không tin số liệu cũ từ Bước 4):
     ```powershell
     node .ai-workflow/scripts/verify.cjs check --build [--sim] [--e2e <spec>] [--audit-deps]
     node .ai-workflow/scripts/verify.cjs audit-scan --scope=<scope>
     ```
     *(Mọi E2E chạy `--headed`; kiểm tra kích thước bundle sau build so với ngân sách `PERFORMANCE-BUDGET.md` và xác nhận `10/10` Security Baselines PASS).*

4. **Kiểm Toán Phòng Ngừa Lặp Lại (`4-Step Prevention Audit` — `OPS`)**:
   Đề xuất tối đa các gia cố có tính hệ thống theo 4 tầng:
   1. **Tooling / Env / Build**: Lỗi đến từ Vite chunk config, `.env.example`, `render.yaml`, `Dockerfile`, hay `sw.js`?
   2. **Deterministic Check**: Có thể khóa chết bằng rule trong `.ai-workflow/scripts/verify.cjs`, unit test ngân sách `src/three/*.test.ts`, hay TypeScript strict types không?
   3. **Audit Rule**: Cần bổ sung 1 gạch đầu dòng vào `.ai-workflow/audit/rules/audit-dimensions.md` hoặc `.agents/rules/00-business-tour.md` không?
   4. **Persistent Memory**: Có bài học tổng quát thực sự mới để ghi 1–2 dòng vào `.ai-workflow/MEMORY.md` ở Bước 6 không?

5. **Phán Quyết & Cập Nhật `state.md` + `AUDIT_BOARD.md`**:
   - **`READY FOR DELIVER`**: Mọi mục trong Active Wave đã xác thực đạt, 0 lỗi/hồi quy mới, mọi cổng Quality Gates + `audit-scan` xanh thực sự.
     - Cập nhật `state.md`: `Status: Ready for Review`, `Step: 05-verify`, `Open Findings: none (Wave <k> verified)`, `Next Gate: Run Step 6 Deliver (06-deliver.md)`.
   - **`CHANGES REQUESTED`**: Có ít nhất 1 mục chưa vá tận gốc, chưa đạt mục tiêu tối ưu, hoặc đẻ ra lỗi hồi quy mới (trình bày bằng khối `FAILED / SAW / FIX`).
     - Nếu là mã lặp lại từ vòng trước: tăng `Strikes` trong `state.md` thêm `1`.
     - Nếu `Strikes >= 2`: đặt `Status: Blocked` và nêu rõ 2 phương án cho Human quyết định.
     - Nếu `Strikes < 2`: đặt `Status: Working`, `Open Findings: <mã tồn đọng>`, `Next Gate: Return to Step 4 (04-fix.md)`.
   - **`BLOCKED`**: Hạ tầng/thiếu Chromium hoặc lỗi môi trường ngăn cản kiểm chứng cổng bắt buộc — đặt `Status: Blocked` và ghi rõ cổng nào chưa chạy được.
   - Chạy `node .ai-workflow/scripts/verify.cjs audit-board`.

---

## Định dạng Báo cáo Bắt buộc (`final-audit.md`)

```markdown
# Final Verification & Re-Audit Report: <AUDIT_ID> (`Active Wave`)

- **Wave**: `Wave <k>/<N>` · **Branch**: `<branch-name>` · **BASE_SHA**: `<sha>`
- **Verdict**: **`READY FOR DELIVER`** *(hoặc `CHANGES REQUESTED` / `BLOCKED`)*

## 1. Per-Item Verification Matrix

| Mã | Loại | Mức | Đã xác thực tại (`file:line`) | Bằng chứng (`Test` / `Before➔After`) | Phán quyết (`VERIFIED` / `OPEN`) |
|---|---|---|---|---|---|

## 2. Scoped Re-Audit (D1–D7) & Ponytail / Comment-Sicko Check

- **New / Sibling Regressions Found**: `NONE` *(hoặc liệt kê bằng khối `FAILED / SAW / FIX`)*
- **3D/Bundle Budget Impact**: `<giữ nguyên / cải thiện cụ thể>`
- **AI Slop / Over-engineering**: `CLEAN` *(hoặc chỉ rõ điểm cần tỉa)*

## 3. Quality Gates & Live `audit-scan` Evidence

| Gate | Lệnh | Kết quả | Chi tiết |
|---|---|---|---|
| `verify.cjs diff` | `node .ai-workflow/scripts/verify.cjs diff` | PASS / FAIL | ... |
| `verify.cjs check --build ...` | `...` | PASS / FAIL | ... |
| `verify.cjs audit-scan` | `node .ai-workflow/scripts/verify.cjs audit-scan --scope=<scope>` | PASS / FAIL | Security baselines 10/10, 0 hygiene issues |

## 4. Prevention & Reuse Audit (`4-Step Hierarchy`)

1. **Setup / Tooling / Build**: ...
2. **Deterministic Check (`verify.cjs` / Unit Budget Test / Types)**: ...
3. **Checklist (`audit-dimensions.md` / `00-business-tour.md`)**: ...
4. **`MEMORY.md` Candidate**: `NONE` *(hoặc tối đa 1–2 dòng nguyên tắc tổng quát để Bước 6 lưu)*
```

---

## 🛑 Hộp Câu Lệnh Chuyển Tiếp Bắt Buộc (In ở cuối câu trả lời)

Sau khi ghi `final-audit.md`, `state.md` và chạy `verify.cjs audit-board`, in đúng hộp tương ứng với phán quyết rồi **DỪNG LƯỢT NGAY (END TURN)**:

### Nếu đạt `READY FOR DELIVER`:
```markdown
---

### ⏩ Bước tiếp theo: Phát Hành Wave (Bước 6 — `6.1 Pre-commit ➔ 6.2 Commit ➔ 6.3 Push ➔ 6.4 PR ➔ 6.5 Sync Board`)

- **🤖 Model khuyến nghị trên Antigravity**: **Gemini 4 Hydrogen (Medium / High)** hoặc **Gemini 3.8 Flash (High)** — _Tiết kiệm quota tối đa cho đóng gói Atomic Commits, PR và đồng bộ bảng._
- **💡 Vệ sinh ngữ cảnh**: Có thể chạy ngay trên cửa sổ chat hiện tại (hoặc mở chat mới trước khi chuyển sang Wave sau).

Copy câu lệnh dưới đây và gửi vào ô chat:

> `Thực hiện Bước 6 (Deliver Active Wave: Pre-commit → Atomic Commits → Push → PR → Sync Audit Board) cho đợt <AUDIT_ID> theo .ai-workflow/audit/prompts/06-deliver.md.`
```

### Nếu `CHANGES REQUESTED` (và `Strikes < 2`):
```markdown
---

### ⏩ Bước tiếp theo: Vá / Tối Ưu Lại Mục Tồn Đọng (Quay lại Bước 4 — `Engineer`)

- **🤖 Model khuyến nghị trên Antigravity**: **Claude Sonnet 5.5 (High)** hoặc **Claude Opus 5.5 (Medium/High)** — _Xử lý dứt điểm các mục chưa đạt trong `final-audit.md` để tránh chạm ngưỡng 2-Strike._
- **💡 Vệ sinh ngữ cảnh**: Khuyên mở **New Chat sạch** để nạp trực tiếp `state.md` + `final-audit.md`.

Copy câu lệnh dưới đây và gửi vào ô chat:

> `Thực hiện Bước 4 (Fix findings tồn đọng từ final-audit.md) cho đợt <AUDIT_ID> theo .ai-workflow/audit/prompts/04-fix.md.`
```

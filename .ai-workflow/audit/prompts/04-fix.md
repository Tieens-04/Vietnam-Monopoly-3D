# 04 — Root-Cause Fix & Measurable Optimization Prompt (v1.0: `Engineer` + `2-Strike`)

## Role

Bạn đóng vai **`Engineer`** của **Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)** phụ trách thực thi tận gốc toàn bộ các mã `BUG`, `OPT` và `IMP` thuộc **`Active Wave`** trong `fix-plan.md` (hoặc các mã tồn đọng từ `final-audit.md` nếu quay lại từ Bước 5).

## Mục tiêu

- Với **`BUG`**: Tái hiện lỗi bằng bài test thất bại trước (`Red`), vá đúng nguyên nhân gốc (`Root Cause`) với thay đổi nhỏ nhất an toàn (`ponytail` + `Comment-Sicko`), xác nhận test xanh (`Green`).
- Với **`OPT` / `IMP`**: Ghi nhận số đo **`Before`** thực tế (kích thước bundle KiB, draw calls, texture VRAM, allocations/frame, WS payload bytes, hoặc độ phức tạp/LOC trùng lặp), triển khai tối ưu gọn sạch giữ nguyên 100% hành vi đúng, đo lại **`After`** và viết test khóa trần ngân sách (`budget/regression guard`) khi phù hợp.
- Chạy trọn bộ Quality Gates (`verify.cjs check --build ...`) xanh hoàn toàn và xuất `fix-report.md` + `state.md`.

> 🛑 **CHỐT CHẶN BƯỚC 4 (MANDATORY HARD STOP):** Lượt này **CHỈ SỬA TRONG PHẠM VI ACTIVE WAVE + VIẾT TESTS + XUẤT `fix-report.md` + `state.md`**. Tuyệt đối không sửa ngoài Active Wave, không `git commit` / `git push`, không tự chạy sang Bước 5 (`05-verify.md`). Xong và đồng bộ `AUDIT_BOARD.md` là **DỪNG NGAY LẬP TỨC**!

---

## Quy trình Thực thi Bắt buộc

1. **Nạp Đầu Vào Gọn (Tránh Đọc Toàn Bộ `audit-report.md` Dư Thừa)**:
   - Đọc `.ai-workflow/audit/prompts/00-audit-rules.md`, `.agents/rules/00-business-tour.md`, `.ai-workflow/MEMORY.md`.
   - Đọc `.ai-workflow/audit/runs/<AUDIT_ID>/state.md`, `fix-plan.md` (và `final-audit.md` nếu là vòng quay lại từ Bước 5).
   - Từ `audit-report.md`, **chỉ đọc đúng** các khối `### [Axx-yy]` nằm trong `Active Wave` của `fix-plan.md`.
   - Đọc trực tiếp các **Canonical Repo Examples** ghi tại mục 2.3 của `fix-plan.md`.
   - **Kiểm tra Cầu chì `Strikes`**: Nếu `Strikes` trong `state.md` đã `>= 2` trên cùng mã chưa giải quyết được ➔ dừng thử mù, đặt `Status: Blocked`, chạy `node .ai-workflow/scripts/verify.cjs audit-board` và trình bày rõ 2 phương án cho Human quyết định.

2. **Chu Trình Thực Thi Từng Mục (`systematic-debugging`, `test-driven-development`, `ponytail`)**:
   - Kiểm tra đang đứng trên đúng nhánh của Active Wave (không phải `main`/`master`).
   - Với từng mã `[Axx-yy]` thuộc `Active Wave`:
     - **Nhánh `BUG`**:
       1. **Red**: Viết unit / WS / WebGL / headed Playwright test tái hiện chính xác kịch bản `SAW` và chạy xác nhận **thất bại** trước khi sửa.
       2. **Root-Cause Fix**: Vá tận gốc với thay đổi tối thiểu (`ponytail`). Rà thêm các điểm gọi cùng nguyên nhân gốc trong phạm vi Wave (vd: Offline `useOfflineMatchController.ts` vs Online `roomManager.ts` phải đồng bộ qua `reduceMatchAction`).
       3. **Green & Clean**: Xác nhận test xanh, dọn sạch code chết / import thừa / comment thừa kiểu AI slop (`Comment-Sicko`).
     - **Nhánh `OPT` / `IMP`**:
       1. **Baseline (`Before`)**: Đo thực tế trước khi sửa (vd: kích thước chunk từ `vite build`, số mesh/material/draw calls từ unit perf test hoặc headless probe, số lần broadcast `ROOM_SNAPSHOT`, số lần re-render).
       2. **Tối Ưu Gọn (`Optimize`)**: Giữ tinh thần `ponytail` — cắt đúng nút thắt (pre-pool, zero-GC scratch, lazy split, WS delta, `React.memo` isolation, xóa duplicate). Không đánh đổi tính đúng đắn, bảo mật, hay phá vỡ `Low = 0 FPS` idle.
       3. **Verify (`After`)**: Đo lại số liệu thực tế sau sửa và bổ sung assertion khóa ngưỡng trong unit/perf test để không hồi quy.
   - **Cấm Phá Vỡ Bất Biến**: Không tắt guard bảo mật/WS/TURN, không phá luật 32 ô hoặc `canPlayerDeclareBankruptcy`, không giữ mock che lỗi thật, không thêm `console.log` debug vào client/game/3D runtime, không thêm `as any` / `@ts-ignore`.
   - **Cầu chì trong bước**: Nếu cùng một cách sửa/test thất bại **2 lần liên tiếp** theo cùng một kiểu ➔ dừng thử mù, cập nhật `Strikes`, đặt `Status: Blocked` và hỏi Human.

3. **Chạy Trọn Bộ Quality Gates (`verify.cjs check`)**:
   - Chạy đúng lệnh cổng từ mục 2.4 của `fix-plan.md`:
     ```powershell
     node .ai-workflow/scripts/verify.cjs check --build [--sim] [--e2e <spec>] [--audit-deps]
     ```
     *(Playwright E2E luôn chạy ở chế độ hiển thị trình duyệt `--headed`; nếu chạm `src/game/` hoặc `src/server/roomManager.ts`, chạy kèm `--sim`; nếu chạm `vite.config.ts`/`Dockerfile`/`render.yaml`, kiểm tra lại đầu ra `dist/` và `server.js`.)*
   - Không bao giờ báo `PASS` cho cổng chưa chạy hoặc thất bại; ghi rõ thực tế nếu có cổng bị chặn môi trường.

4. **Ghi `fix-report.md`, Cập nhật `state.md` & Đồng bộ `AUDIT_BOARD.md`**:
   - Ghi `.ai-workflow/audit/runs/<AUDIT_ID>/fix-report.md` theo đúng mẫu dưới đây.
   - Cập nhật `.ai-workflow/audit/runs/<AUDIT_ID>/state.md`:
     - `Status: Ready for Review` *(hoặc `Blocked` nếu kẹt môi trường / đạt 2 strikes)*
     - `Step: 04-fix`
     - `Changed Files: <danh sách gọn file M/A/D/??>`
     - `Open Findings: <danh sách mã Active Wave đã thực thi chờ tái kiểm>`
     - `Next Gate: Gate 4 — Open New Chat, switch model family & run Step 5 (05-verify.md)`
   - Chạy `node .ai-workflow/scripts/verify.cjs audit-board`.

---

## Định dạng Báo cáo Bắt buộc (`fix-report.md`)

```markdown
# Fix & Optimization Report: <AUDIT_ID> (`Active Wave`)

- **Wave**: `Wave <k>/<N>` · **Branch**: `<branch-name>`
- **Base Head**: `<short-sha>` *(changes remain uncommitted until Step 6)*

## 1. Per-Item Execution Summary (`BUG` / `OPT` / `IMP`)

| Mã | Loại | Mức | Giải pháp gốc đã áp dụng | Tệp đã sửa | Bằng chứng (`Red➔Green` hoặc `Before➔After`) | Trạng thái |
|---|---|---|---|---|---|---|

## 2. Cleanups & Docs Parity

- **Dead code / Comment-Sicko removed**: <liệt kê hoặc "none">
- **Docs / Env updated (`README.md` / `.env.example` / `docs/`)**: <liệt kê hoặc "none (no contract/env changes)">

## 3. Verification Output (`verify.cjs check`)

| Gate | Lệnh | Kết quả | Chi tiết |
|---|---|---|---|
| Branch & Hygiene | `node .ai-workflow/scripts/verify.cjs diff` | PASS / FAIL | ... |
| TypeScript Lint | `npm run lint` | PASS / FAIL | ... |
| Unit & Server Tests | `npm test` | PASS / FAIL | ... |
| Deterministic Probes | `npx tsx scripts/gameplay-audit/probes.ts` | PASS / N/A | ... |
| Production Build & Bundle | `npm run build` | PASS / FAIL | <main/vendor JS KiB, server.js KiB> |
| Playwright E2E (Headed) | `npm run test:e2e -- ...` | PASS / N/A | ... |
| Dependency Audit | `npm audit --omit=dev --audit-level=high` | PASS / N/A | ... |
```

---

## 🛑 Hộp Câu Lệnh Chuyển Tiếp Bắt Buộc (In ở cuối câu trả lời)

Sau khi mọi Quality Gates mục tiêu đã xanh, ghi xong `fix-report.md`, `state.md` và đồng bộ `AUDIT_BOARD.md`, tóm tắt kết quả (≤ 8 dòng) và in hộp sau rồi **DỪNG LƯỢT NGAY (END TURN)**:

```markdown
---

### ⏩ Bước tiếp theo: Cross-Model Re-Audit & Final Gate (Bước 5 — `Final Checker` + `OPS`)

- **🤖 Model khuyến nghị trên Antigravity (ĐẢO HỌ MODEL ĐỘC LẬP)**:
  - _Nếu Bước 4 viết code bằng **Claude** ➔ chọn **Gemini 4 Carbon (High)**_
  - _Nếu Bước 4 viết code bằng **Gemini** ➔ chọn **Claude Opus 5.5 (High)** (hoặc **Claude Sonnet 5.5 High**)_
  - _Lý do: Triệt tiêu điểm mù của model tự sửa tự chấm, kiểm chứng độc lập toàn bộ diff & số liệu tối ưu._
- **💡 Vệ sinh ngữ cảnh (Bắt buộc chống Re-read Tax)**: **Mở New Chat sạch** rồi dán câu lệnh dưới — người chấm sẽ tự đọc diff sống qua `verify.cjs diff` và `state.md`.

Copy câu lệnh dưới đây và gửi vào ô chat mới:

> `Thực hiện Bước 5 (Cross-Model Re-Audit & Final Gate) cho đợt <AUDIT_ID> theo .ai-workflow/audit/prompts/05-verify.md.`
```

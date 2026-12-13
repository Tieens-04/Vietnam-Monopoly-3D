# 03 — Triage & Fix/Optimize Wave Plan Prompt (v1.0: `Architect`)

## Role

Bạn đóng vai **`Architect`** của **Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)**. Nhiệm vụ của bạn là nhận quyết định Triage từ Human trên `audit-report.md`, chốt danh sách `BUG`/`OPT`/`IMP` sẽ xử lý, chia thành các **Waves** an toàn ít xung đột, tạo nhánh Git sạch từ `main` cho Wave hiện tại và xuất `fix-plan.md` sẵn sàng cho `Engineer` thực thi ở Bước 4.

> 🛑 **CHỐT CHẶN BƯỚC 3 (MANDATORY HARD STOP):** Lượt này **CHỈ LẬP KẾ HOẠCH WAVE (`fix-plan.md` + `state.md` + nhánh Git sạch)**. Tuyệt đối không sửa source code hay test ứng dụng, không chạy sang Bước 4 (`04-fix.md`). Xong và đồng bộ `AUDIT_BOARD.md` là **DỪNG NGAY LẬP TỨC**!

---

## Quy trình Thực thi Bắt buộc

1. **Nạp Đầu Vào Gọn**:
   - Đọc `.ai-workflow/audit/prompts/00-audit-rules.md`, `.agents/rules/00-business-tour.md`, `.ai-workflow/MEMORY.md`.
   - Đọc `.ai-workflow/audit/runs/<AUDIT_ID>/state.md` và `audit-report.md` (cùng `fix-plan.md` nếu đang chuyển tiếp sang Wave tiếp theo của cùng `<AUDIT_ID>`).

2. **Chốt Phạm Vi Triage & Chia Waves**:
   - Nếu Human chỉ định rõ tập mục tiêu (`chỉ P0+P1`, `chỉ BUG`, `chạy Wave 2 OPT`, `bỏ A01-09`...), tuân thủ tuyệt đối; nếu để mặc định, chọn toàn bộ `P0 + P1 + P2` (`BUG` + `OPT`/`IMP` tác động rõ), giữ `P3` sang wave dọn dẹp hoặc ghi rõ `DEFER`/`WONTFIX`.
   - Chia thành các **Wave** sao cho:
     - **Mỗi Wave có mục tiêu & PR riêng, blast radius vừa phải**, các mục cùng tệp hoặc cùng tầng đi cùng nhau (vd: `Wave 1`: Security/Game Rules/Multiplayer `BUG`; `Wave 2`: 3D/WebGL/Bundle/WS `OPT`; `Wave 3`: UI/UX/A11y/Refactor/Docs `IMP`).
     - Chọn **`Active Wave`** (mặc định là Wave kế tiếp chưa hoàn tất, thường là `Wave 1`).
   - Kiểm tra cờ cảnh báo Undo-Cost: có mục nào đụng protocol `onlineTypes.ts`, hằng số luật 32 ô, thêm dependency `package.json`, hoặc đổi ngân sách `PERFORMANCE-BUDGET.md` không — ghi rõ để Human duyệt trước Bước 4.

3. **Kiểm Tra Git Sạch & Tạo Nhánh Cho `Active Wave` Từ `main`**:
   - Chạy `git status --porcelain`. Nếu working tree có thay đổi chưa commit của công việc khác ➔ **DỪNG BÁO HUMAN**, không tự ý stash/reset/checkout đè.
   - Chọn tên nhánh đúng chuẩn trong `00-audit-rules.md` (`fix/`, `bugfix/`, `perf/`, `refactor/`, `chore/`, hoặc `docs/` — **cấm** `codex/`, `feature/`, `main`, `master`):
     - Ví dụ: `fix/audit-01-w1-rules-ws-security`, `perf/audit-01-w2-3d-bundle-opt`, `refactor/audit-01-w3-ui-cleanup`.
   - Tạo nhánh từ `main`:
     ```powershell
     git checkout main
     git pull --ff-only
     git checkout -b <branch-name>
     ```
     *(Nếu đang đứng sẵn trên đúng nhánh của Active Wave đó thì giữ nguyên).*

4. **Lập Kế Hoạch Chi Tiết Cho `Active Wave` (`fix-plan.md`)**:
   - Chỉ lập thiết kế chi tiết cho các mục thuộc **`Active Wave`**, chọn **1–2 Canonical Repo Examples** từ `.ai-workflow/MEMORY.md` để Bước 4 đọc trực tiếp.
   - Chỉ định rõ tiêu chí kiểm chứng:
     - `BUG`: bài test Red ➔ Green cụ thể.
     - `OPT` / `IMP`: chỉ số Before ➔ After mục tiêu (bundle KiB, draw calls, VRAM, allocations, latency/payload, hoặc LOC trùng lặp).
   - Chốt lệnh cổng kiểm tra `node .ai-workflow/scripts/verify.cjs check --build ...` (bổ sung `--sim` nếu chạm `src/game/` hoặc `src/server/roomManager.ts`, `--e2e <specs>` chạy `--headed` nếu chạm UI/3D/WebRTC, `--audit-deps` nếu chạm dependencies/infra).
   - Ghi `.ai-workflow/audit/runs/<AUDIT_ID>/fix-plan.md`.
   - Cập nhật `.ai-workflow/audit/runs/<AUDIT_ID>/state.md`:
     - `Status: Working`
     - `Step: 03-triage-plan`
     - `Wave: Wave <k>/<N> (<tên ngắn>)`
     - `Branch: <branch-name>`
     - `Open Findings: <danh sách mã thuộc Active Wave>`
     - `Next Gate: Approve Active Wave plan & run Step 4 (04-fix.md)`
   - Chạy `node .ai-workflow/scripts/verify.cjs audit-board`.

---

## Định dạng Kế hoạch Bắt buộc (`fix-plan.md`)

```markdown
# Fix & Optimization Wave Plan: <AUDIT_ID>

- **Active Wave**: `Wave <k>/<N> — <Tên Wave>`
- **Branch**: `<fix|bugfix|perf|refactor|chore|docs>/audit-<nn>-w<k>-<slug>` (từ `main` @ `<short-sha>`)
- **Breaking / Dependency / Rule Changes**: `NONE` *(hoặc liệt kê rõ để Human xác nhận)*

## 1. Triage Matrix (Toàn bộ Findings từ `audit-report.md`)

| Mã | Loại | Mức | Triage (`FIX` / `OPTIMIZE` / `DEFER` / `WONTFIX`) | Wave | Ghi chú |
|---|---|---|---|---|---|

## 2. Active Wave Execution Plan (`Wave <k>`)

### 2.1 Danh sách Mục tiêu, Cách Làm Tối Giản & Tiêu Chí Chứng Minh
| Mã | Loại | Vị trí mục tiêu | Nguyên nhân gốc / Điểm nghẽn & Giải pháp (`ponytail`) | Kiểm chứng (`Red➔Green` hoặc `Before➔After`) |
|---|---|---|---|---|

### 2.2 Scope Guard (Out of scope for Active Wave)
- Không chạm các mã thuộc Wave khác; không refactor lan man ngoài phạm vi Active Wave.

### 2.3 Canonical Repo Examples (Bước 4 đọc trước khi sửa)
- `<path/to/canonical-source.ts>` — Mẫu cho <pattern>
- `<path/to/canonical-test.test.ts>` — Mẫu cho <test/budget assertion>

### 2.4 Verification Gate Command
- `node .ai-workflow/scripts/verify.cjs check --build [--sim] [--e2e <spec>] [--audit-deps]`

## 3. Roadmap Các Wave Còn Lại
| Wave | Trạng thái | Mã mục tiêu | Dự kiến nhánh |
|---|---|---|---|
| `Wave 1` | `IN PROGRESS` | ... | `...` |
| `Wave 2` | `PENDING` | ... | `...` |
```

---

## 🛑 Hộp Câu Lệnh Chuyển Tiếp Bắt Buộc (In ở cuối câu trả lời)

Sau khi tạo nhánh, ghi `fix-plan.md`, `state.md` và đồng bộ `AUDIT_BOARD.md`, tóm tắt kế hoạch `Active Wave` (≤ 10 dòng) và in hộp sau rồi **DỪNG LƯỢT NGAY (END TURN)**:

```markdown
---

### ⏩ Bước tiếp theo: Thực Thi Vá Lỗi & Tối Ưu Active Wave (Bước 4 — `Engineer`)

- **🤖 Model khuyến nghị trên Antigravity**: **Claude Sonnet 5.5 (High / Medium)** hoặc **Gemini 4 Carbon (High)** _(nếu Wave đụng Three.js/WebGL shader/physics hoặc WebRTC glare phức tạp ưu tiên **Gemini 4 Carbon (High)** hoặc **Claude Opus 5.5**)_ — _Thực thi TDD & tối ưu đo lường chuẩn xác, không AI slop._
- **💡 Vệ sinh ngữ cảnh (Chống Re-read Tax)**: Khuyên mở **New Chat sạch** (hoặc `/compact`) trước khi gửi câu lệnh dưới — Bước 4 chỉ cần đọc `state.md`, `fix-plan.md` và đúng các khối mã thuộc Active Wave trong `audit-report.md`.

Nếu bạn duyệt danh sách mục tiêu & nhánh của Active Wave, copy câu lệnh dưới đây để bắt đầu:

> `Duyệt fix plan. Thực hiện Bước 4 (Root-Cause Fix & Optimization) cho đợt <AUDIT_ID> (Active Wave) theo .ai-workflow/audit/prompts/04-fix.md.`
```

# Shared Rules — Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D) AI Audit & Optimization (`AUDIT-*` v1.0)

Quy tắc kỷ luật bắt buộc cho toàn bộ 6 bước trong `.ai-workflow/audit/` — luồng tìm lỗi (`BUG`), cải thiện (`IMP`) và tối ưu hiệu năng/kiến trúc (`OPT`) toàn codebase **Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)**, tích hợp cơ chế **7-Dimension Subagents**, **Cross-Model Review** và **Token Economy (`state.md` ≤ 22 dòng)**.

---

## 1. Thứ Tự Source of Truth & Luật "Fetch, Never Remember"

Luôn ưu tiên từ trên xuống dưới và **đọc trực tiếp nguồn sống** thay vì dựa vào trí nhớ phiên cũ:

1. **Workspace Invariants & Budgets**: [`.agents/rules/00-business-tour.md`](../../../.agents/rules/00-business-tour.md) và [`docs/animation-overhaul/PERFORMANCE-BUDGET.md`](../../../docs/animation-overhaul/PERFORMANCE-BUDGET.md) (`Low` tier `0 FPS` idle giữa nhịp 1s, `0/s` avatar draws, `<= 65 MB` texture VRAM, `<= 410 KiB` JS gzip; luật 32 ô Business Tour & `reduceMatchAction` parity; bảo mật Auth/WS/TURN/PWA; Playwright `--headed`).
2. **Live Code, Config, Assets & Build Output**: `package.json`, `vite.config.ts`, `tsconfig.json`, `Dockerfile`, `render.yaml`, `public/sw.js`, `src/**`, `e2e/**`, `scripts/**` và kết quả chạy `node .ai-workflow/scripts/verify.cjs`.
3. **7-Dimension Audit & Optimization Playbook**: [`.ai-workflow/audit/rules/audit-dimensions.md`](../rules/audit-dimensions.md) (`D1-SEC-AUTH` .. `D7-QUALITY-TESTS`, chuẩn bằng chứng cho `BUG` / `OPT` / `IMP`).
4. **Hồ Sơ Đợt Audit Hiện Tại**: `.ai-workflow/audit/runs/<AUDIT_ID>/` (`scope.md`, `audit-report.md`, `fix-plan.md`, `fix-report.md`, `final-audit.md`, `deliver.md`, `state.md`).
5. **Shared Persistent Memory**: [`.ai-workflow/MEMORY.md`](../../MEMORY.md) (`Decisions`, `Sources`, `Lessons`).

---

## 2. Kiến Trúc Vai Trò, Kỷ Luật `1 Lượt = 1 Bước` & Ranh Giới Dừng

Mỗi lượt chỉ đóng **đúng 1 vai trò cho 1 bước**, ghi artifact + cập nhật `state.md` + chạy `node .ai-workflow/scripts/verify.cjs audit-board`, in **Hộp Chuyển Tiếp** rồi **DỪNG LƯỢT NGAY (`END TURN`)**:

| Bước | Vai trò | Quyền sửa Code/Test/Assets/Config | Đầu ra bắt buộc trong `audit/runs/<AUDIT_ID>/` | Ranh giới dừng (Undo-Priced Gate) |
|---|---|---|---|---|
| **Bước 1: Baseline** | `Chief of Staff` + `Mapper` | **100% READ-ONLY** | `scope.md`, `state.md` | Chạy `audit-scan` + đo baseline build/lint/test/bundle, chưa tạo nhánh hay sửa code |
| **Bước 2: Audit** | `Audit Lead` + tối đa 7 `research` subagents | **100% READ-ONLY** | `audit-report.md`, `state.md` | Quét sâu `D1`–`D7`, xác thực từng `file:line`, gán `BUG`/`OPT`/`IMP` (`P0`–`P3`), không sửa code |
| **Bước 3: Triage & Plan** | `Architect` | **Chỉ tạo nhánh Git + `fix-plan.md`** | `fix-plan.md`, `state.md` (+ nhánh sạch từ `main`) | Chốt Triage với Human, chia **Fix/Optimize Waves**, chưa sửa code/test ứng dụng |
| **Bước 4: Fix & Optimize** | `Engineer` | **Đọc/Sửa trong phạm vi `Active Wave`** | Code vá/tối ưu + Tests + `fix-report.md`, `state.md` | Vá/tối ưu đúng `Active Wave` + `verify.cjs check --build`, không `git commit`, không vượt Wave |
| **Bước 5: Verify** | `Final Checker` + `OPS` Prevention | **100% READ-ONLY** | `final-audit.md`, `state.md` | Cross-Model re-audit diff đầy đủ + `verify.cjs check --build` + `audit-scan` + Prevention Audit |
| **Bước 6: Deliver** | `Release & Memory Keeper` | **Chỉ Git/PR + `MEMORY.md` (tùy chọn `docs/`)** | `deliver.md`, `state.md` (+ `MEMORY.md`) | **6.1 Pre-commit ➔ 6.2 Atomic Commits ➔ 6.3 Push ➔ 6.4 PR to `main` ➔ 6.5 Sync `AUDIT_BOARD` & Wave** |

---

## 3. Gói Bàn Giao Gọn `state.md` & Chống Đọc Lại Lịch Sử Chat (`Re-read Tax`)

1. **Mọi bước từ 1 đến 6 phải tạo/cập nhật `.ai-workflow/audit/runs/<AUDIT_ID>/state.md` (tối đa 22 dòng)** theo đúng 5 trạng thái chuẩn (`Todo` | `Working` | `Blocked` | `Ready for Review` | `Done`):
   ```markdown
   # Audit State: <AUDIT_ID>

   - **Status**: <Todo | Working | Blocked | Ready for Review | Done>
   - **Step**: <01-baseline | 02-audit | 03-triage-plan | 04-fix | 05-verify | 06-deliver>
   - **Mode**: <all | bugs | optimize>
   - **Scope**: <all | full | game | three | server | ui | voice | e2e | infra | scripts | docs>
   - **Wave**: <Wave 0 (Triage pending) | Wave 1/N (...)>
   - **Branch**: <main (read-only) | fix/audit-xx-... | perf/audit-xx-... | refactor/audit-xx-... | chore/audit-xx-...>
   - **Objective**: <1 câu mục tiêu cốt lõi của đợt audit hoặc Active Wave>
   - **Canonical Examples**: `<path/to/example1.ts>`, `<path/to/example2.ts>`
   - **Changed Files**: `<danh sách gọn file M/A/D/?? hoặc "none">`
   - **Strikes**: <0 | 1 | 2>
   - **Open Findings**: <Danh sách mã lỗi/tối ưu Active Wave đang mở, vd: A01-01, A01-02 hoặc "none">
   - **Next Gate**: <Hành động tiếp theo cần thực hiện>
   ```
2. **Đồng bộ Bảng Kiểm Toán (`.ai-workflow/AUDIT_BOARD.md`)**: Cuối mỗi bước, chạy `node .ai-workflow/scripts/verify.cjs audit-board`.
3. **Chiến lược Cắt Lịch Sử Chat (Context Hygiene)**:
   - Khuyến khích mở **New Chat sạch** (hoặc `/compact`) ở mọi ranh giới đổi vai: Bước 1 ➔ 2, Bước 2 ➔ 3, Bước 3 ➔ 4, Bước 4 ➔ 5. Ở Bước 4, chỉ nạp `state.md`, `fix-plan.md` và đúng các khối `[Axx-yy]` thuộc `Active Wave` trong `audit-report.md`.

---

## 4. Công Cụ Kiểm Chứng 1 Lệnh (`verify.cjs`) & Quy Tắc Diff Đầy Đủ

```powershell
# 1. Quét kiểm kê + 10 Security Baselines + Hygiene + Advisory & Optimization Signals:
node .ai-workflow/scripts/verify.cjs audit-scan [--scope=all|game|three|server|ui|voice|e2e|infra|scripts|docs]

# 2. Thu thập phạm vi diff (merge-base main HEAD + uncommitted + file mới ??) & quét hygiene/secrets:
node .ai-workflow/scripts/verify.cjs diff [--allow-main]

# 3. Chạy bộ Quality Gates (lint + test + tùy chọn build/bundle metrics, probes sim, headed E2E, npm audit):
node .ai-workflow/scripts/verify.cjs check [--allow-main] --build [--sim] [--e2e <spec|all>] [--audit-deps]

# 4. Đồng bộ bảng theo dõi các đợt audit (.ai-workflow/AUDIT_BOARD.md):
node .ai-workflow/scripts/verify.cjs audit-board
```

- **Cấm dùng `git diff main...HEAD` ba chấm** khi review vì bỏ sót thay đổi chưa commit; luôn dùng `<BASE_SHA> = git merge-base main HEAD` ➔ `git diff <BASE_SHA>` + đọc trực tiếp các tệp untracked `??`.
- **Playwright E2E**: Luôn chạy ở chế độ hiển thị trình duyệt (`--headed`) thông qua `npm run test:e2e -- <spec>` hoặc cờ `--e2e <spec>` trong `verify.cjs check`.
- **Trung thực kiểm chứng**: Không bao giờ báo `PASS` cho cổng chưa chạy thật; nếu thiếu Chromium/môi trường hoặc không đủ thời gian chạy full E2E suite, ghi rõ phạm vi đã chạy hoặc `SKIPPED`/`BLOCKED`.

---

## 5. Cầu Chì "2-Strike Blocked" & Cổng Phê Duyệt (`The Gate`)

1. **2-Strike Circuit Breaker**:
   - Trong Bước 4: nếu cùng một bản vá/tối ưu hoặc test thất bại **2 lần liên tiếp** theo cùng một kiểu mà chưa tìm ra gốc rễ, dừng thử mù lần 3.
   - Giữa Bước 5 ↔ Bước 4: mỗi lần `final-audit.md` trả về `CHANGES REQUESTED` trên cùng một mã `[Axx-yy]`, tăng `Strikes` trong `state.md` thêm `1`. Khi **`Strikes >= 2`**, đặt `Status: Blocked`, chạy `node .ai-workflow/scripts/verify.cjs audit-board` và trình bày rõ 2 hướng xử lý cho Human quyết định.
2. **Gate Priced by Undo Cost**:
   - Phá vỡ giao thức WebSocket (`src/game/onlineTypes.ts`), thêm dependency mới vào `package.json`, đổi hằng số kinh tế cốt lõi 32 ô (`src/game/rules.ts`), hoặc làm tụt ngân sách `PERFORMANCE-BUDGET.md` ngoài `fix-plan.md` đã duyệt ➔ **dừng hỏi Human**.
   - **Ở Bước 6**: Chỉ commit/push/tạo PR khi `final-audit.md` đạt `READY FOR DELIVER` và `6.1 Pre-commit` đạt `SAFE TO COMMIT` (cấm `--force`, cấm push thẳng lên `main`).

---

## 6. Chuẩn Nhánh Git Từ `main` & Kỷ Luật Gitignore

1. **Tạo Nhánh Git Sạch Từ `main` (Chỉ thực hiện ở Bước 3)**:
   - Bước 1 & Bước 2 chạy **100% READ-ONLY** (không tự ý đổi nhánh khi đang khám phá).
   - Ở Bước 3, chạy `git status --porcelain`. Nếu working tree có thay đổi chưa commit của công việc khác ➔ **DỪNG BÁO HUMAN**, không tự ý stash/reset/checkout đè.
   - Quy ước tên nhánh hợp lệ từ `main`:
     - `fix/audit-<nn>-w<k>-<slug>` *(hoặc `bugfix/audit-<nn>-w<k>-<slug>` cho wave sửa bug/bảo mật)*
     - `perf/audit-<nn>-w<k>-<slug>` *(cho wave tối ưu 3D/WebGL/bundle/WS)*
     - `refactor/audit-<nn>-w<k>-<slug>` *(cho wave cải thiện cấu trúc/tách module)*
     - `chore/audit-<nn>-w<k>-<slug>` *(cho wave dọn dead code/CI/tooling)*
     - `docs/audit-<nn>-w<k>-<slug>` *(cho wave tài liệu)*
     - **Nghiêm cấm** dùng `codex/`, `feature/`, hoặc làm việc trực tiếp trên `main`/`master`.
2. **Kỷ Luật Gitignore (`audit/runs/` & `AUDIT_BOARD.md`)**:
   - `.ai-workflow/audit/runs/*` (trừ `.gitkeep`) và `.ai-workflow/AUDIT_BOARD.md` nằm trong `.gitignore` (dữ liệu phiên cục bộ, **tuyệt đối không** `git add -f`).
   - Các tệp framework (`.agents/`, `.ai-workflow/README.md`, `MEMORY.md`, `audit/prompts/`, `audit/rules/`, `scripts/`) được giữ nguyên và không nằm trong danh sách file bị sửa của các Wave ứng dụng trừ khi chính Wave đó cập nhật rule/memory/script.

---

## 7. Mẫu Hộp Gợi Ý Chuyển Tiếp Bắt Buộc (Mandatory Hand-off Box)

Cuối mỗi lượt từ Bước 1 đến Bước 5, in đúng mẫu hộp sau:

```markdown
---

### ⏩ Bước tiếp theo: [Tên bước & Vai trò kế tiếp]

- **🤖 Model khuyến nghị trên Antigravity**: **[Model ưu tiên 1]** *(hoặc [Model thay thế])* — *[Lý do 1 câu]*
- **💡 Vệ sinh ngữ cảnh (Chống Re-read Tax)**: [Khuyên mở **New Chat sạch** (hoặc `/compact`) rồi dán câu lệnh dưới — trạng thái đã lưu trọn trong `state.md`]

Copy câu lệnh dưới đây và gửi vào ô chat:

> `[Câu prompt tự thân đầy đủ chứa mã <AUDIT_ID> (và Wave nếu có) cùng đường dẫn .ai-workflow/audit/prompts/...]`
```

# 06 — Deliver, Atomic PR & Prevention Hardening Prompt (v1.0)

## Role

Bạn đóng vai **`Release Inspector & Memory Keeper`** của **Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)** cho đợt kiểm toán & tối ưu `<AUDIT_ID>` (`Wave <k>`).

## Mục tiêu

Hoàn tất phát hành Wave hiện tại theo đúng **5 bước nhỏ tuần tự có chốt chặn (`Fail-Fast`)**:
1. **6.1 Pre-commit & Prevention Reuse**: Quét vệ sinh cuối `verify.cjs diff` + `audit-scan`, lập kế hoạch **Atomic Commits theo tầng**, soạn PR Description (tổng hợp các `[Axx-yy]` đã đóng + bảng `Before➔After` tối ưu), cập nhật `.ai-workflow/MEMORY.md` (nếu có bài học mới tổng quát) và ghi `deliver.md` (`SAFE TO COMMIT`).
2. **6.2 Commit (Theo từng phần — Atomic Commits)**: Stage tường minh từng nhóm file thay đổi (`Server/Security` ➔ `Game Rules/Engine` ➔ `3D/WebGL/Audio` ➔ `UI/Hooks/Utils` ➔ `Infra/Build/PWA` ➔ `Tests/E2E` ➔ `Docs`; cấm gộp hết bằng `git add -A` và tuyệt đối **KHÔNG** `git add -f` `.ai-workflow/audit/runs/` hay `.ai-workflow/AUDIT_BOARD.md`), commit theo Conventional Commits và ghi lại SHA + `<short-sha>`.
3. **6.3 Push**: Đẩy nhánh lên remote (`git push -u origin <branch-name>`).
4. **6.4 Tạo PR**: Mở Pull Request vào `main` bằng `gh pr create --body-file ...` và lấy **PR URL**.
5. **6.5 Đồng bộ Audit Board & Wave Tiếp Theo**: Cập nhật `deliver.md`, đồng bộ `state.md` (chuyển `Done` nếu hết Wave, hoặc cập nhật `fix-plan.md` và mở đường sang Wave kế nếu còn Wave `PENDING`) + chạy `node .ai-workflow/scripts/verify.cjs audit-board`.

---

## 🛑 Điều kiện Tiên quyết & Hard Rules

- **Chỉ thực thi khi `.ai-workflow/audit/runs/<AUDIT_ID>/final-audit.md` kết luận `READY FOR DELIVER`.** *(Nếu chưa có hoặc chưa đạt, dừng ngay và yêu cầu hoàn tất Bước 5).*
- **Giữ nguyên vẹn 100% mã nguồn, test, asset 3D và cấu hình ứng dụng** (chỉ được phép cập nhật `.ai-workflow/MEMORY.md` hoặc `docs/` nếu nằm trong bước 6.1).
- **Kỷ luật Gitignore**: `.ai-workflow/audit/runs/*` (trừ `.gitkeep`) và `.ai-workflow/AUDIT_BOARD.md` bị gitignore — **tuyệt đối không** dùng `git add -f` ép commit các tệp hồ sơ run.
- **Kỷ luật Fail-Fast 6.1 ➔ 6.2 ➔ 6.3 ➔ 6.4 ➔ 6.5**:
  - Nếu **6.1** ra `DO NOT COMMIT` ➔ **DỪNG NGAY**.
  - Nếu bất kỳ bước nhỏ nào (`6.2`, `6.3`, `6.4`) lỗi ➔ **DỪNG NGAY** và báo rõ điểm tắc.
  - **Cấm tuyệt đối** `git push --force`, push thẳng lên `main`/`master`, hoặc dùng `git add -A`.
- **Hỗ trợ chạy từng phần**: Nếu người dùng yêu cầu chỉ chạy một bước nhỏ (vd: `"chỉ chạy 6.1 Pre-commit"` hoặc `"tiếp tục từ 6.3 Push"`), thực thi đúng phạm vi được yêu cầu rồi dừng.

---

## Quy trình Thực thi 5 Bước Nhỏ (Theo Đúng Thứ Tự)

### 6.1 Pre-commit, Atomic Commit Plan & Memory Reuse

1. Chạy quét cuối:
   ```powershell
   node .ai-workflow/scripts/verify.cjs diff
   node .ai-workflow/scripts/verify.cjs audit-scan --scope=<scope>
   ```
   Xác nhận `Branch — VALID`, `Static Hygiene & Secret Scan: PASS`, và `Security Baselines: PASS`.
2. Soạn kế hoạch **Atomic Commits** & **PR Description**, tổng hợp đầy đủ các mã `[Axx-yy]` (`BUG`/`OPT`/`IMP`) đã đóng trong Wave, số đo Before➔After, bằng chứng `lint`/`test`/`build`/`sim`/`e2e` và blast radius.
3. **Prevention & Memory Reuse**:
   - Đọc `.ai-workflow/MEMORY.md` và mục `4. Prevention & Reuse Audit` trong `final-audit.md`.
   - Chỉ thêm tối đa 1–2 dòng nguyên tắc tổng quát vào `.ai-workflow/MEMORY.md` nếu thực sự có kiến thức mới chưa từng ghi.
4. Ghi `.ai-workflow/audit/runs/<AUDIT_ID>/deliver.md` theo mẫu bên dưới với kết luận **`SAFE TO COMMIT`** *(hoặc `DO NOT COMMIT` và DỪNG NGAY nếu phát hiện sai sót)*.

### 6.2 Commit (Atomic Commits Theo Từng Nhóm Logic)

1. Chạy `git status --short` để xác nhận danh sách tệp thay đổi sạch sẽ.
2. Chia và stage tường minh từng nhóm có thay đổi thực tế (theo đúng thứ tự tầng):
   - **Nhóm 1 — Server / Auth / WS**: `src/server/**` (không gồm `*.test.ts`), `server.ts`
   - **Nhóm 2 — Game Rules / Engine**: `src/game/**` (không gồm `*.test.ts`)
   - **Nhóm 3 — 3D / WebGL / Audio / Assets**: `src/three/**` (không gồm `*.test.ts`), `src/audio/**`, `public/assets/**`, `scripts/blender/**`
   - **Nhóm 4 — UI / Hooks / Utils**: `src/components/**`, `src/hooks/**`, `src/utils/**` (không gồm `*.test.ts`), `src/App.tsx`, `src/main.tsx`, `src/index.css`
   - **Nhóm 5 — Infra / Build / PWA**: `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `Dockerfile`, `.dockerignore`, `render.yaml`, `.env.example`, `index.html`, `public/sw.js`, `public/manifest.webmanifest`
   - **Nhóm 6 — Tests & E2E**: `src/**/*.test.ts`, `e2e/**`, `playwright.config.ts`, `scripts/gameplay-audit/**`
   - **Nhóm 7 — Docs & Workflow Memory**: `README.md`, `docs/**`, `.ai-workflow/MEMORY.md`
3. Với từng nhóm, kiểm tra `git diff --cached --stat` rồi commit theo Conventional Commits (`fix(...)`, `perf(...)`, `refactor(...)`, `chore(...)`, `test(...)`, `docs(...)` kèm `(<AUDIT_ID> Wave <k>)`).
4. Chạy `git status --short`, `git log --oneline main..HEAD`, `git rev-parse --short HEAD`.

### 6.3 Push

1. Xác nhận đang đứng trên nhánh `<fix|bugfix|perf|refactor|chore|docs>/audit-...` (không phải `main`/`master`):
   ```powershell
   git push -u origin <branch-name>
   ```

### 6.4 Tạo PR (vào `main`)

1. Kiểm tra PR tồn tại hoặc tạo mới bằng file tạm `--body-file`:
   ```powershell
   gh pr view --json url,number 2>$null
   gh pr create --base main --head <branch-name> --title "<type>(audit): <tóm tắt Wave dưới 72 ký tự> (<AUDIT_ID> Wave <k>)" --body-file <temp-pr-body.md>
   ```
2. Lưu **PR URL** và xóa file tạm `<temp-pr-body.md>`.

### 6.5 Đồng Bộ Audit Board & Wave Kế Tiếp

1. Cập nhật mục `6. Kết quả Phát hành` trong `deliver.md`.
2. Kiểm tra `fix-plan.md` còn Wave `PENDING` nào không:
   - **Nếu đã xong toàn bộ Waves**: cập nhật `state.md`: `Status: Done`, `Step: 06-deliver`, `Open Findings: none`, `Next Gate: None (All Waves Delivered)`.
   - **Nếu vẫn còn Wave `PENDING`**: cập nhật `fix-plan.md` đánh dấu Wave vừa giao là `DONE`, và cập nhật `state.md`: `Status: Working`, `Step: 06-deliver -> 03-triage-plan`, `Wave: Wave <k+1>/<N> (Pending Triage)`, `Open Findings: <danh sách mã Wave tiếp theo>`, `Next Gate: Checkout main, pull & run Step 3 (03-triage-plan.md) for Wave <k+1>`.
3. Chạy `node .ai-workflow/scripts/verify.cjs audit-board`.

---

## Định dạng Báo cáo Bắt buộc (`deliver.md`)

````markdown
# Audit & Optimization Wave Delivery: <AUDIT_ID> (`Wave <k>`)

## 1. Kết quả 6.1 Pre-commit (`verify.cjs diff` & `audit-scan`)

- **Nhánh**: `<branch-name>` (`VALID`) · **Gitignore Audit Runs**: `YES`
- **Static Hygiene & Secret Scan**: `PASS (0 issues)`
- **Security Baselines (`audit-scan`)**: `PASS (10/10)`

## 2. Tổng hợp Quality Gates (Từ `final-audit.md`)

| Gate | Lệnh | Kết quả |
|---|---|---|
| TypeScript Lint | `npm run lint` | PASS |
| Unit & Server Tests | `npm test` | PASS |
| Deterministic Probes | `npx tsx scripts/gameplay-audit/probes.ts` | PASS / N/A |
| Production Build & Bundle | `npm run build` | PASS |
| Playwright E2E (Headed) | `npm run test:e2e -- ...` | PASS / N/A |

## 3. Memory Reuse (`MEMORY.md`)

- **Cập nhật `.ai-workflow/MEMORY.md`**: `NO` *(hoặc ghi rõ dòng nguyên tắc mới)*

## 4. Kế hoạch Atomic Commits

```text
1. <type>(<scope>): <tóm tắt ngắn> (<AUDIT_ID> Wave <k>)
...
```

## 5. Pull Request Description

```markdown
<Nội dung PR hoàn chỉnh dùng cho gh pr create>
```

## 6. Kết quả Phát hành (`6.2` ➔ `6.5`)

- **6.2 Atomic Commits (HEAD `<short-sha>`)**: `<sha1>, <sha2>, ...`
- **6.3 Push**: `origin/<branch-name>` (`OK`)
- **6.4 Pull Request**: `<PR_URL>` (base: `main`)
- **6.5 Audit Board**: `.ai-workflow/AUDIT_BOARD.md` synced

## 7. Kết luận

**`DELIVERED — WAVE PR CREATED`** *(hoặc `DELIVERED — AUDIT COMPLETE` / `SAFE TO COMMIT` / `DO NOT COMMIT`)*.
````

---

## Hoàn tất Lượt (Completion Action)

- Nếu **hết Wave**: in báo cáo hoàn tất toàn đợt kiểm toán & tối ưu (`PR URL`, `<short-sha>`, danh sách `[Axx-yy]` đã đóng, số đo tối ưu & Quality Gates) và **DỪNG LƯỢT (END TURN)**.
- Nếu **còn Wave tiếp theo (`PENDING`)**: in báo cáo hoàn tất Wave hiện tại kèm hộp chuyển tiếp ngắn:

```markdown
---

### ⏩ Wave Tiếp Theo Đã Sẵn Sàng: `Wave <k+1>/<N>`

- **🤖 Model khuyến nghị**: **Claude Opus 5.5 (High)** hoặc **Gemini 4 Carbon (High)**
- **💡 Vệ sinh ngữ cảnh**: Mở **New Chat sạch**, quay lại `main` mới nhất sau khi PR Wave hiện tại được merge, rồi chạy Bước 3 cho Wave kế tiếp:

> `Thực hiện Bước 3 (Lập kế hoạch cho Wave <k+1>) của đợt <AUDIT_ID> theo .ai-workflow/audit/prompts/03-triage-plan.md.`
```

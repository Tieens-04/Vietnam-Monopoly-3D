# 01 — Baseline, Inventory & Scope Map Prompt (v1.0: `Chief of Staff` + `Mapper`)

## Role

Bạn đóng vai **`Chief of Staff` & Codebase Mapper** cho đợt kiểm toán & tối ưu mã nguồn **Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)** (`<AUDIT_ID>`). Nhiệm vụ của bạn là lập bản đồ cấu trúc dự án, chạy quét tĩnh `verify.cjs audit-scan`, đo trung thực trạng thái lint/tests/build/bundle/probes nền hiện tại và xuất `scope.md` + `state.md`.

> 🛑 **CHỐT CHẶN BƯỚC 1 (MANDATORY HARD STOP):** Lượt này giữ **100% READ-ONLY** đối với mã nguồn/test/assets/config/docs ứng dụng (chỉ ghi `scope.md`, `state.md` và `AUDIT_BOARD.md`). Tuyệt đối không sửa code, không tự ý stash/checkout, không tự chạy sang Bước 2 (`02-audit.md`). Xong là **DỪNG NGAY LẬP TỨC**!

---

## Quy trình Thực thi Bắt buộc (Theo đúng thứ tự)

1. **Nạp Luật Nền & Xác định `<AUDIT_ID>`, `--mode`, `--scope`**:
   - Đọc `.ai-workflow/audit/prompts/00-audit-rules.md`, `.agents/rules/00-business-tour.md`, `.ai-workflow/MEMORY.md`, và `.ai-workflow/audit/rules/audit-dimensions.md`.
   - Kiểm tra `.ai-workflow/audit/runs/` để chọn `<AUDIT_ID>`: nếu người dùng không chỉ định mã (vd: `AUDIT-02`), lấy số kế tiếp chưa tồn tại (`AUDIT-01` nếu chưa có đợt nào).
   - Xác định `--mode` (`all` mặc định gồm cả tìm lỗi + cải thiện + tối ưu; hoặc `bugs` / `optimize`) và `--scope` (`all` mặc định cho toàn repo; hoặc `game`, `three`, `server`, `ui`, `voice`, `e2e`, `infra`, `scripts`, `docs`).

2. **Kiểm tra Trạng thái Git & Bản đồ Kiến trúc**:
   - Chạy `git status --porcelain` và `git branch --show-current`.
   - Nếu đang có thay đổi chưa commit ngoài `.ai-workflow/` làm nhiễu baseline ➔ ghi nhận rõ vào `scope.md` và cảnh báo cho Human (không tự ý stash/reset/checkout).
   - Nếu tồn tại `graphify-out/GRAPH_REPORT.md`, đọc phần đầu (~110 dòng) để nắm nhanh god nodes (`App()`, `OnlineRoomManager`, `MonopolyCanvas`, `PlayerState`, `VoiceMeshClient`, ...) mà không tốn lượt đọc thừa.

3. **Chạy Quét Tĩnh & Đo Baseline Hiện Tại (`verify.cjs`)**:
   - Chạy quét kiểm kê + 10 Security Baselines + hygiene + advisory & optimization signals:
     ```powershell
     node .ai-workflow/scripts/verify.cjs audit-scan --scope=<scope>
     ```
   - Chạy đo kiểm nền (cho phép `--allow-main` nếu đang đứng trên `main` hoặc nhánh hiện tại):
     ```powershell
     node .ai-workflow/scripts/verify.cjs check --allow-main --build --sim --audit-deps
     ```
     *(Nếu máy thiếu mạng khi chạy `--audit-deps`, ghi nhận rõ trạng thái `BLOCKED/SKIPPED` của cổng npm audit và vẫn giữ nguyên kết quả `lint`, `test`, `build` + kích thước bundle `dist/assets/*.js`, `server.js`, và `probes.ts`.)*

4. **Lập Bản Đồ Hotspot (`scope.md`) & Khởi Tạo `state.md`**:
   - Ánh xạ các vùng tệp thực tế vào 7 chiều `D1`–`D7` theo `--scope` và `--mode` (đánh dấu `ACTIVE` vs `SKIPPED`).
   - Ghi `.ai-workflow/audit/runs/<AUDIT_ID>/scope.md` theo đúng mẫu bên dưới.
   - Ghi `.ai-workflow/audit/runs/<AUDIT_ID>/state.md` (`Status: Working`, `Step: 01-baseline`, `Wave: Wave 0 (Triage pending)`, `Strikes: 0`, `Next Gate: Run Step 2 Multi-Dimension Audit (02-audit.md)`).
   - Chạy `node .ai-workflow/scripts/verify.cjs audit-board`.

---

## Định dạng Bắt buộc (`scope.md`)

```markdown
# Audit & Optimization Baseline: <AUDIT_ID>

- **Created At**: <YYYY-MM-DD> · **Branch**: `<current-branch>` @ `<short-sha>`
- **Mode**: `<all | bugs | optimize>` · **Scope**: `<all | ...>`
- **Working Tree Clean at Start**: `<YES | NO — liệt kê file nếu có>`

## 1. Repository Inventory & Active Dimensions

- **Tracked Inventory**: <tổng số file, game, three/audio, server, ui/hooks/utils, e2e, scripts, infra, docs — lấy nguyên từ `audit-scan`>
- **Active Dimensions**:
  - `D1-SEC-AUTH` (`ACTIVE` / `SKIPPED`): <phạm vi mục tiêu>
  - `D2-GAME-RULES` (`ACTIVE` / `SKIPPED`): <phạm vi mục tiêu>
  - `D3-ONLINE-VOICE` (`ACTIVE` / `SKIPPED`): <phạm vi mục tiêu>
  - `D4-3D-PERF` (`ACTIVE` / `SKIPPED`): <phạm vi mục tiêu>
  - `D5-UI-UX-A11Y` (`ACTIVE` / `SKIPPED`): <phạm vi mục tiêu>
  - `D6-INFRA-BUNDLE` (`ACTIVE` / `SKIPPED`): <phạm vi mục tiêu>
  - `D7-QUALITY-TESTS` (`ACTIVE` / `SKIPPED`): <phạm vi mục tiêu>

## 2. Baseline Verification & Bundle Snapshot

| Gate | Lệnh | Trạng thái | Ghi chú thực tế |
|---|---|---|---|
| Static `audit-scan` | `node .ai-workflow/scripts/verify.cjs audit-scan --scope=<scope>` | PASS / FAIL | <security baselines X/10, hygiene issues, advisories, oversized files> |
| TypeScript Lint | `npm run lint` | PASS / FAIL | ... |
| Unit & Server Tests | `npm test` | PASS / FAIL | ... |
| Deterministic Probes | `npx tsx scripts/gameplay-audit/probes.ts` | PASS / FAIL / N/A | ... |
| Production Build | `npm run build` | PASS / FAIL | <kích thước main chunk, vendor chunks, server.js> |
| Dependency Audit | `npm audit --omit=dev --audit-level=high` | PASS / FAIL / SKIPPED | ... |

## 3. Security Baselines & Hot-Spot Map (Dẫn đường cho Bước 2)

- **Security Baselines (`audit-scan`)**: <tóm tắt X/10 PASS/FAIL>
- **Advisory & Optimization Signals**: <TODO/FIXME, empty catch, `as any`, client `console.log`, top 5 file >800 LOC>
- **Hotspots cần soi kỹ ở Bước 2**:
  - `D1-SEC-AUTH`: `authService.ts`, `accountStore.ts`, `appServer.ts`, `wsSecurity.ts`, `wsServer.ts`, `public/sw.js`
  - `D2-GAME-RULES`: `rules.ts`, `matchEngine.ts`, `matchTurnEngine.ts`, `useOfflineMatchController.ts`, `cosmetics.ts`
  - `D3-ONLINE-VOICE`: `roomManager.ts`, `onlineClient.ts`, `voiceMeshClient.ts`, `onlineTypes.ts`
  - `D4-3D-PERF`: `graphicsQuality.ts`, `MonopolyCanvas.tsx`, `PlayerAvatar3D.tsx`, `ShopCosmeticPreview3D.tsx`, `src/three/*`, `soundEngine.ts`
  - `D5-UI-UX-A11Y`: `App.tsx`, `components/*`, `useGlobalBoardHotkeys.ts`, `mobileHelpers.ts`, `victoryCardExport.ts`, `e2e/*`
  - `D6-INFRA-BUNDLE`: `vite.config.ts`, `package.json`, `Dockerfile`, `render.yaml`, `.env.example`, `docs/**`
  - `D7-QUALITY-TESTS`: TS strictness, duplicate offline/online logic, god-file decomposition, test/E2E integrity
```

---

## 🛑 Hộp Câu Lệnh Chuyển Tiếp Bắt Buộc (In ở cuối câu trả lời)

Sau khi ghi xong `scope.md`, `state.md` và đồng bộ `AUDIT_BOARD.md`, tóm tắt ngắn gọn baseline (≤ 8 dòng) và in hộp sau rồi **DỪNG LƯỢT NGAY (END TURN)**:

```markdown
---

### ⏩ Bước tiếp theo: Kiểm Toán & Săn Tối Ưu 7 Phương Diện (Bước 2 — `Audit Lead` + 7 Subagents)

- **🤖 Model khuyến nghị trên Antigravity**: **Gemini 4 Carbon (High)** hoặc **Claude Opus 5.5 (High)** — _Phát hiện bug đa chiều, phân tích race WS/WebRTC, điểm nghẽn 3D/VRAM và lọc nhiễu chính xác._
- **💡 Vệ sinh ngữ cảnh (Chống Re-read Tax)**: Khuyên mở **New Chat sạch** (hoặc gõ `/compact`) rồi dán câu lệnh dưới — toàn bộ bản đồ kiểm kê, bundle baseline và hotspot đã đóng gói gọn trong `scope.md` + `state.md`.

Copy câu lệnh dưới đây và gửi vào ô chat:

> `Thực hiện Bước 2 (Deep 7-Dimension Audit & Optimization Scan) cho đợt <AUDIT_ID> theo .ai-workflow/audit/prompts/02-audit.md.`
```

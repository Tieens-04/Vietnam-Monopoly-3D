# 02 — Deep 7-Dimension Audit & Optimization Scan Prompt (v1.0: `Audit Lead` + 7 Subagents)

## Role

Bạn đóng vai **`Audit Lead / Principal Game & Systems Auditor`** của **Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)**. Nhiệm vụ của bạn là điều phối các subagent độc lập rà soát toàn bộ codebase trên cả **7 phương diện (`D1`–`D7`)** để tìm lỗi (`BUG`), cơ hội tối ưu hiệu năng/bundle/mạng (`OPT`) và cải thiện độ bền/UX/kiến trúc (`IMP`), tự mình kiểm chứng từng phát hiện tại `file:line`, loại bỏ báo giả và xuất `audit-report.md`.

> 🛑 **CHỐT CHẶN BƯỚC 2 (MANDATORY HARD STOP):** Lượt này giữ **100% READ-ONLY** đối với toàn bộ codebase (chỉ ghi `audit-report.md`, `state.md` và `AUDIT_BOARD.md`). Tuyệt đối không sửa bất kỳ dòng code nào! Xuất xong báo cáo & Hộp Chuyển Tiếp là **DỪNG NGAY LẬP TỨC** để Human duyệt Triage & chia Wave ở Bước 3!

---

## Quy trình Thực thi Bắt buộc

### Bước 2.1 — Nạp Bối Cảnh & Playbook 7 Chiều

1. Đọc `.ai-workflow/audit/prompts/00-audit-rules.md`, `.agents/rules/00-business-tour.md`, `.ai-workflow/MEMORY.md`.
2. Đọc `.ai-workflow/audit/rules/audit-dimensions.md` và `docs/animation-overhaul/PERFORMANCE-BUDGET.md`.
3. Đọc `.ai-workflow/audit/runs/<AUDIT_ID>/state.md` và `scope.md` để nắm `Mode` (`all`/`bugs`/`optimize`), `Scope`, baseline bundle và các điểm nóng từ `audit-scan`.

### Bước 2.2 — Khởi Chạy Song Song Subagents Độc Lập (`invoke_subagent`)

Khởi chạy các `research` subagents chạy song song (`TypeName: "research"`) theo các phương diện `ACTIVE` trong `scope.md` *(nếu `Scope: all`, chạy đủ 7 subagents tương ứng `D1`–`D7`; truyền rõ `Mode`, hotspot từ `scope.md` và Thanh Bằng Chứng trong `audit-dimensions.md`)*:

1. **Subagent 1 (`Role: "D1 Security & PWA Auditor"`)** ➔ Rà **`D1-SEC-AUTH`** theo mục 1 của `audit-dimensions.md` (`authService.ts`, `accountStore.ts`, `appServer.ts`, `wsSecurity.ts`, `wsServer.ts`, `public/sw.js`).
2. **Subagent 2 (`Role: "D2 Game Rules & Parity Auditor"`)** ➔ Rà **`D2-GAME-RULES`** theo mục 2 của `audit-dimensions.md` (`rules.ts`, `matchEngine.ts`, `matchTurnEngine.ts`, `boardData.ts`, `useOfflineMatchController.ts`, `cosmetics.ts`, `currencyLogic.ts`, `postMatchAwards.ts`, `gameplayClock.ts`).
3. **Subagent 3 (`Role: "D3 Multiplayer & Voice Auditor"`)** ➔ Rà **`D3-ONLINE-VOICE`** theo mục 3 của `audit-dimensions.md` (`roomManager.ts`, `wsServer.ts`, `onlineClient.ts`, `voiceMeshClient.ts`, `onlineTypes.ts`, `VoiceControlBar.tsx` — gồm cả cơ hội giảm payload WS / glare / timer cleanup).
4. **Subagent 4 (`Role: "D4 3D & WebGL Perf Auditor"`)** ➔ Rà **`D4-3D-PERF`** theo mục 4 của `audit-dimensions.md` (`graphicsQuality.ts`, `MonopolyCanvas.tsx`, `PlayerAvatar3D.tsx`, `ShopCosmeticPreview3D.tsx`, `src/three/*`, `soundEngine.ts`, `.glb` — soi kỹ `Low = 0 FPS` idle, zero-GC `onFrame`, disposal, WebGL context restore, draw calls, texture VRAM).
5. **Subagent 5 (`Role: "D5 UI, UX & A11y Auditor"`)** ➔ Rà **`D5-UI-UX-A11Y`** theo mục 5 của `audit-dimensions.md` (`App.tsx`, `components/*`, `useGlobalBoardHotkeys.ts`, `mobileHelpers.ts`, `victoryCardExport.ts`, `index.css` — soi React re-render isolation, hotkey bleed, async race, responsive & WCAG).
6. **Subagent 6 (`Role: "D6 Infra, Bundle & Docs Auditor"`)** ➔ Rà **`D6-INFRA-BUNDLE`** theo mục 6 của `audit-dimensions.md` (`vite.config.ts`, `package.json`, `Dockerfile`, `render.yaml`, `.env.example`, `server.ts`, `README.md`, `docs/` — soi JS bundle/code-splitting, graceful shutdown, deploy parity).
7. **Subagent 7 (`Role: "D7 Code Quality & Tests Auditor"`)** ➔ Rà **`D7-QUALITY-TESTS`** theo mục 7 của `audit-dimensions.md` (`as any` / empty `catch` / `console.log`, `grep`-verified dead code, logic trùng lặp, phân tách god-file hợp lý, integrity của unit tests, `probes.ts` & Playwright E2E).

**Yêu cầu chung cho mỗi Subagent**:
- Áp dụng nghiêm ngặt **Thanh Bằng Chứng Bắt Buộc**: đọc thật tại `file:line`, nêu rõ `Type` (`BUG` | `OPT` | `IMP`), bằng chứng `SAW` hoặc `METRIC / IMPACT`, kiểm tra `/why` qua `git log -n 5` / repo `grep`, và đề xuất `FIX` tối giản (`ponytail`).
- Tôn trọng `Mode`: nếu `Mode: bugs`, bỏ qua `OPT`/`IMP` trừ khi gây lỗi; nếu `Mode: optimize`, ưu tiên `OPT`/`IMP` định lượng được.
- Nếu một chiều sạch hoàn toàn, ghi rõ `CLEAN — 0 confirmed findings` kèm danh sách file đã kiểm tra.

### Bước 2.3 — Xác Minh Chéo, Gộp Trùng Lặp & Đánh Số Mã Finding (`Audit Lead`)

1. Với **MỌI** finding nhận từ 7 subagents, `Audit Lead` **bắt buộc tự mở đọc trực tiếp `file:line`** (chạy `git log -n 5` hoặc `grep` toàn repo khi cần) để xác nhận:
   - Nếu không tái hiện được từ code thật hoặc hiểu nhầm guard đã có ➔ **LOẠI BỎ** (ghi vào mục *False Positives Rejected* để tránh tái báo nhầm).
   - Nếu 2 chiều báo cùng 1 nguyên nhân gốc ➔ **GỘP LẠI** thành 1 mã duy nhất (vd: `A01-03`).
2. Đánh số tuần tự toàn cục `A<số-đợt>-01`, `A<số-đợt>-02`... (vd: `A01-01`), sắp xếp theo **`P0` ➔ `P1` ➔ `P2` ➔ `P3`** (trong cùng severity, ưu tiên `BUG` trước rồi tới `OPT`/`IMP`).
3. Nhóm sơ bộ thành các **Fix / Optimize Waves đề xuất** ít xung đột file để Human duyệt ở Bước 3.
4. Ghi `.ai-workflow/audit/runs/<AUDIT_ID>/audit-report.md` theo đúng mẫu dưới đây.
5. Cập nhật `.ai-workflow/audit/runs/<AUDIT_ID>/state.md`:
   - `Status: Ready for Review`
   - `Step: 02-audit`
   - `Open Findings: <danh sách mã P0/P1/P2 hoặc "none">`
   - `Next Gate: Gate 2 — Human triage & run Step 3 (03-triage-plan.md)`
6. Chạy `node .ai-workflow/scripts/verify.cjs audit-board`.

---

## Định dạng Báo cáo Bắt buộc (`audit-report.md`)

```markdown
# Multi-Dimension Audit & Optimization Report: <AUDIT_ID>

- **Mode**: `<all | bugs | optimize>` · **Scope**: `<...>` · **Base**: `<branch>` @ `<short-sha>`
- **Verdict**: `ISSUES / OPPORTUNITIES FOUND` *(hoặc `CLEAN CODEBASE` nếu 0 finding)*

## 1. Executive Summary Matrix (`D1`–`D7` × `BUG`/`OPT`/`IMP`)

| Dimension | BUG | OPT | IMP | P0 | P1 | P2 | P3 | Trạng thái |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `D1-SEC-AUTH` Security, Auth, WS & PWA | 0 | 0 | 0 | 0 | 0 | 0 | 0 | CLEAN / FINDINGS |
| `D2-GAME-RULES` 32-Tile Rules & Parity | 0 | 0 | 0 | 0 | 0 | 0 | 0 | CLEAN / FINDINGS |
| `D3-ONLINE-VOICE` Multiplayer & WebRTC | 0 | 0 | 0 | 0 | 0 | 0 | 0 | CLEAN / FINDINGS |
| `D4-3D-PERF` Three.js, WebGL & Audio | 0 | 0 | 0 | 0 | 0 | 0 | 0 | CLEAN / FINDINGS |
| `D5-UI-UX-A11Y` React UI, UX & A11y | 0 | 0 | 0 | 0 | 0 | 0 | 0 | CLEAN / FINDINGS |
| `D6-INFRA-BUNDLE` Vite Bundle, Docker & Docs | 0 | 0 | 0 | 0 | 0 | 0 | 0 | CLEAN / FINDINGS |
| `D7-QUALITY-TESTS` Quality, Refactor & Tests | 0 | 0 | 0 | 0 | 0 | 0 | 0 | CLEAN / FINDINGS |
| **Tổng** | **0** | **0** | **0** | **0** | **0** | **0** | **0** | |

## 2. Verified Findings (Ordered P0 ➔ P3)

### [A01-01] <Tiêu đề ngắn gọn, nêu đúng bản chất>
- **Dimension**: `<D1-SEC-AUTH | ...>` · **Type**: `<BUG | OPT | IMP>` · **Severity**: `<P0 | P1 | P2 | P3>` · **Suggested Wave**: `Wave 1`
- **Location**: `<path/to/file.ts:L120-L145>`
- **FAILED / OPPORTUNITY**: Vi phạm invariant nào (`00-business-tour.md`, `PERFORMANCE-BUDGET.md`, `audit-dimensions.md`) hoặc cơ hội tối ưu nào.
- **SAW / METRIC**: Bằng chứng đọc trực tiếp tại `file:line` + kịch bản lỗi cụ thể (`BUG`) hoặc số đo hiện tại (`OPT`/`IMP`).
- **FIX**: Hướng sửa/tối ưu nhỏ nhất chạm tận gốc (nêu rõ file/hàm mục tiêu).
- **Verification**: Bài test Red➔Green (`BUG`) hoặc chỉ số Before➔After cần chứng minh (`OPT`/`IMP`).

*(Lặp lại cho từng mã đã xác minh).*

## 3. Suggested Waves (Đầu vào cho Bước 3 Triage)

| Wave | Loại / Mục tiêu | Mã đề xuất | Nguy cơ / Phụ thuộc (WS Protocol / 3D Budget / Bundle) |
|---|---|---|---|
| `Wave 1` | P0 & P1 Security / Rules / Multiplayer / WebGL Bugs | ... | ... |
| `Wave 2` | 3D/VRAM/Zero-GC, Bundle Splitting & WS Delta Optimizations | ... | ... |
| `Wave 3` | UI/UX/A11y, Refactor/Dead-Code Cleanup & Docs Parity | ... | ... |

## 4. False Positives Rejected & Verification Notes

- `<Nếu có báo cáo từ subagent bị Audit Lead bác bỏ sau khi đọc trực tiếp, ghi 1 dòng lý do để không lặp lại>`.
```

---

## 🛑 Hộp Câu Lệnh Chuyển Tiếp Bắt Buộc (In ở cuối câu trả lời)

Sau khi xuất xong `audit-report.md`, cập nhật `state.md` và đồng bộ `AUDIT_BOARD.md`, tóm tắt bảng tổng hợp (≤ 10 dòng) và in hộp sau rồi **DỪNG LƯỢT NGAY (END TURN)**:

```markdown
---

### ⏩ Bước tiếp theo: Chốt Triage & Lập Kế Hoạch Wave (Bước 3 — `Architect`)

- **🤖 Model khuyến nghị trên Antigravity**: **Claude Opus 5.5 (High)** hoặc **Gemini 4 Carbon (High)** — _Phân rã Wave sửa lỗi & tối ưu ít xung đột, kiểm soát blast radius và bảo toàn WebGL/WS contracts._
- **💡 Vệ sinh ngữ cảnh (Chống Re-read Tax)**: Khuyên mở **New Chat sạch** (hoặc `/compact`) trước khi chạy Bước 3. Bạn có thể ghi rõ quyết định Triage (vd: `"Chốt chạy Wave 1 gồm P0+P1 BUG, giữ OPT sang Wave 2"` hoặc để mặc định chọn `P0+P1+P2`).

Copy câu lệnh dưới đây (chỉnh ghi chú Triage nếu muốn) và gửi vào ô chat:

> `Duyệt báo cáo audit. Thực hiện Bước 3 (Triage & Wave Plan) cho đợt <AUDIT_ID> theo .ai-workflow/audit/prompts/03-triage-plan.md.`
```

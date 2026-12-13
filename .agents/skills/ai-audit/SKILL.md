---
name: ai-audit
description: >-
  Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D) 6-step, 7-dimension AI workflow for
  finding/fixing bugs (BUG), improving reliability/UX/a11y (IMP), and optimizing
  3D/WebGL/bundle/network performance (OPT) across the entire codebase
  (.ai-workflow/audit/ v1.0: Chief/Audit Lead/Architect/Engineer/Final Checker
  roles, D1-D7 dimensions, AUDIT-XX runs, state.md handoff, Wave fixes,
  verify.cjs audit-scan/audit-board, & AUDIT_BOARD.md). Activate when the user
  runs /ai-audit, "/ai-audit board", "/ai-audit AUDIT-XX", "/ai-audit --scope=...",
  "/ai-audit --mode=...", asks to audit/fix/optimize across the whole codebase,
  or sends a prompt referencing .ai-workflow/audit/prompts/01-baseline.md through
  06-deliver.md.
---

# Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D) — Full-Codebase Audit, Fix & Optimization Chief of Staff (v1.0)

Router skill (`Chief of Staff`) cho quy trình 6 bước rà soát lỗi (`BUG`), cải thiện (`IMP`) và tối ưu toàn diện (`OPT`) trên cả 7 phương diện (`D1`–`D7`) cho web game **Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)** — tích hợp cơ chế **Cross-Model**, **Subagents song song**, **Token Economy (`state.md` ≤ 22 dòng)**, và **Cổng kiểm soát từng bước**.

> 🛑 **QUY TẮC BẤT DI BẤT DỊCH — CHẠY TỪNG BƯỚC MỘT (STRICT STEP-BY-STEP):**
> - Mỗi tin nhắn của người dùng **CHỈ ĐƯỢC THỰC THI ĐÚNG 1 BƯỚC DUY NHẤT** trong bảng bên dưới.
> - **NGHIÊM CẤM** tự động nối Bước 1 sang Bước 2, Bước 2 sang Bước 3, Bước 3 sang Bước 4... trong cùng một lượt!
> - Khi đang chạy `/ai-audit`, **KHÔNG** gọi `brainstorming`, `writing-plans`, `executing-plans`, hay `subagent-driven-development` của plugin `superpowers` (tránh chạy xuyên bước).
> - Trong **Bước 1, 2, 5**, giữ **100% READ-ONLY** đối với mã nguồn/test/asset/config/docs của ứng dụng (chỉ ghi hồ sơ vào `.ai-workflow/audit/runs/<AUDIT_ID>/` và `.ai-workflow/AUDIT_BOARD.md`).
> - Làm xong đúng 1 bước ➔ ghi artifact + cập nhật `state.md` + chạy `node .ai-workflow/scripts/verify.cjs audit-board` ➔ in Hộp Chuyển Tiếp kèm Model khuyên chọn ➔ **DỪNG HẲN LƯỢT NGAY LẬP TỨC (END TURN)**.

## 1. Nạp quy tắc nền (Bắt buộc trước mọi hành động)

1. Đọc [`.ai-workflow/audit/prompts/00-audit-rules.md`](../../.ai-workflow/audit/prompts/00-audit-rules.md) để nắm luật **1 Lượt = 1 Bước**, gói bàn giao gọn `state.md` (≤ 22 dòng), **Thanh Bằng Chứng Bắt Buộc (Strict Evidence Bar)** cho `BUG`/`OPT`/`IMP`, cầu chì **2-Strike Blocked**, cơ chế **Wave Fix**, và **Hộp Chuyển Tiếp**.
2. Tuân thủ tuyệt đối mọi domain, bảo mật và ngân sách 3D/iGPU trong [`.agents/rules/00-business-tour.md`](../rules/00-business-tour.md) và [`docs/animation-overhaul/PERFORMANCE-BUDGET.md`](../../docs/animation-overhaul/PERFORMANCE-BUDGET.md).

## 2. Định tuyến Lượt thực thi (Chọn đúng 1 nhánh cho lượt hiện tại)

| Tín hiệu từ người dùng / Trạng thái `audit/runs/<AUDIT_ID>/` | Vai trò & Bước kích hoạt | Tài liệu đọc thực thi | Đầu ra duy nhất của lượt |
|---|---|---|---|
| `/ai-audit board` hoặc `/ai-audit status` | **Chief of Staff: Audit Board Sweep** | Chạy `node .ai-workflow/scripts/verify.cjs audit-board` | Cập nhật `.ai-workflow/AUDIT_BOARD.md` + tóm tắt ≤ 8 dòng các đợt audit đang mở/bị chặn |
| Đợt audit mới (`/ai-audit`, `/ai-audit AUDIT-XX`, `/ai-audit --scope=...`, `/ai-audit --mode=...`, chưa có `scope.md`) | **Bước 1: Baseline & Scope Map** (`Chief` + `Mapper`) | [`01-baseline.md`](../../.ai-workflow/audit/prompts/01-baseline.md) + [`MEMORY.md`](../../.ai-workflow/MEMORY.md) | `verify.cjs audit-scan` + baseline check/build + `scope.md` + `state.md` + sync `AUDIT_BOARD.md` *(READ-ONLY)* |
| Yêu cầu quét sâu 7 chiều (`"Thực hiện Bước 2..."`, `02-audit.md`) | **Bước 2: Deep Multi-Dimension Audit & Optimization Scan** (`Audit Lead` + tối đa 7 Subagents) | [`02-audit.md`](../../.ai-workflow/audit/prompts/02-audit.md) + [`audit-dimensions.md`](../../.ai-workflow/audit/rules/audit-dimensions.md) | `audit-report.md` (`[Axx-yy]` `BUG`/`OPT`/`IMP` `P0`–`P3`, đã xác minh `file:line`) + `state.md` + sync `AUDIT_BOARD.md` *(READ-ONLY)* |
| Chốt Triage & lập Wave Plan (`"Thực hiện Bước 3..."`, `03-triage-plan.md`) | **Bước 3: Triage & Wave Plan** (`Architect`) | [`03-triage-plan.md`](../../.ai-workflow/audit/prompts/03-triage-plan.md) + [`MEMORY.md`](../../.ai-workflow/MEMORY.md) | Nhánh Git sạch từ `main` (`fix\|perf\|refactor\|chore\|docs/audit-...`) + `fix-plan.md` + `state.md` + sync `AUDIT_BOARD.md` |
| Yêu cầu vá/tối ưu Active Wave (`"Thực hiện Bước 4..."`, `04-fix.md`) | **Bước 4: Root-Cause Fix & Optimization** (`Engineer`) | [`04-fix.md`](../../.ai-workflow/audit/prompts/04-fix.md) + [`MEMORY.md`](../../.ai-workflow/MEMORY.md) | Red➔Green TDD (`BUG`) / Before➔After đo lường (`OPT`/`IMP`) + `verify.cjs check --build` + `fix-report.md` + `state.md` |
| Yêu cầu tái thẩm định (`"Thực hiện Bước 5..."`, `05-verify.md`) | **Bước 5: Cross-Model Re-Audit & Final Gate** (`Final Checker` + `OPS`) | [`05-verify.md`](../../.ai-workflow/audit/prompts/05-verify.md) + [`audit-dimensions.md`](../../.ai-workflow/audit/rules/audit-dimensions.md) | `final-audit.md` (`verify.cjs check --build` + `audit-scan` + Prevention Audit) + `state.md` *(READ-ONLY)* |
| Yêu cầu phát hành Wave (`"Thực hiện Bước 6..."`, `06-deliver.md`) | **Bước 6: Deliver & Reuse** (`6.1 Pre-commit` ➔ `6.2 Atomic Commits` ➔ `6.3 Push` ➔ `6.4 PR to main` ➔ `6.5 Sync AUDIT_BOARD & Wave`) | [`06-deliver.md`](../../.ai-workflow/audit/prompts/06-deliver.md) + [`MEMORY.md`](../../.ai-workflow/MEMORY.md) | `deliver.md` + `MEMORY.md` (nếu có) + Atomic Commits + Push + GitHub PR + `state.md` + `AUDIT_BOARD.md` |

*(Nếu người dùng gõ `/ai-audit AUDIT-XX` cho một đợt đang chạy dở, đọc `.ai-workflow/audit/runs/<AUDIT_ID>/state.md` — hoặc chạy `node .ai-workflow/scripts/verify.cjs audit-board` nếu chưa có `state.md` — để báo trạng thái hiện tại và in ngay Hộp Chuyển Tiếp cho bước kế tiếp).*

## 3. Tiêu chuẩn hoàn tất lượt (Completion Criterion)

Lượt hiện tại hoàn tất ngay khi:
1. Artifact bắt buộc của bước đó cùng `state.md` đã được ghi vào `.ai-workflow/audit/runs/<AUDIT_ID>/`, và `node .ai-workflow/scripts/verify.cjs audit-board` đã đồng bộ `.ai-workflow/AUDIT_BOARD.md`.
2. Đã in **Hộp Gợi Ý Bước Tiếp Theo** (ở Bước 1–5, kèm khuyến nghị Model Antigravity, mẹo mở New Chat sạch và câu lệnh copy-paste) hoặc **Báo cáo Hoàn tất Wave / Đợt Audit** (ở Bước 6).
3. **Kết thúc lượt ngay lập tức (END TURN)** — dừng tại cổng kiểm soát để chờ người dùng duyệt.

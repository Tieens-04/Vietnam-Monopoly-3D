# Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D) — AI Audit, Fix & Optimize Workflow (`/ai-audit` v1.0)

Luồng kiểm toán, vá lỗi tận gốc (`BUG`), cải thiện (`IMP`) và tối ưu hiệu năng/kiến trúc (`OPT`) toàn codebase trên **7 phương diện (`D1`–`D7`)**, chạy theo kỷ luật **6 bước chuẩn · 1 lượt = 1 bước · Cross-Model · Token Economy**.

---

## 1. Các Lệnh Khởi Động Nhanh Trên Antigravity

| Mục đích | Câu lệnh gõ vào ô chat Antigravity |
|---|---|
| **Khởi động đợt kiểm toán & tối ưu toàn repo (Bước 1)** | `/ai-audit` *(hoặc `/ai-audit AUDIT-01`)* |
| **Chỉ săn lỗi (`BUG`) hoặc chỉ tối ưu (`OPT`/`IMP`)** | `/ai-audit --mode=bugs` hoặc `/ai-audit --mode=optimize` |
| **Tập trung vào một phân hệ cụ thể** | `/ai-audit --scope=three` *(hoặc `game`, `server`, `ui`, `voice`, `e2e`, `infra`, `scripts`, `docs`)* |
| **Xem bảng tiến độ các đợt audit (`AUDIT_BOARD`)** | `/ai-audit board` *(hoặc chạy terminal: `node .ai-workflow/scripts/verify.cjs audit-board`)* |
| **Kiểm tra trạng thái 1 đợt audit đang chạy dở** | `/ai-audit AUDIT-01` |

---

## 2. Vòng Đời 6 Bước, 7 Phương Diện & Wave Fix Loop

```text
[BẠN gõ: "/ai-audit"]
       │
       ▼
[Bước 1: Baseline & Scope Map — Chief + Mapper (01-baseline.md)]  [READ-ONLY]
  • Xác định AUDIT-XX, --mode (all | bugs | optimize) & --scope
  • Chạy `verify.cjs audit-scan` + đo baseline (`verify.cjs check --allow-main --build`)
  • Đo kích thước bundle (`dist/assets/*.js`, `server.js`) + god files
  • Xuất `scope.md` + `state.md`
       │
       ▼ ──► [GATE 1]: Mở New Chat sạch + Chọn Model Tier S (Gemini 4 Carbon / Claude Opus 5.5)
[Bước 2: Deep 7-Dimension Audit & Optimization Scan (02-audit.md)]  [READ-ONLY]
  • Khởi chạy song song tối đa 7 `research` subagents (`D1-SEC-AUTH` .. `D7-QUALITY-TESTS`)
  • Audit Lead xác thực từng `file:line`, loại báo giả, gắn nhãn `BUG` | `OPT` | `IMP` (`P0`–`P3`)
  • Xuất `audit-report.md` + `state.md` (`Ready for Review`)
       │
       ▼ ──► [GATE 2]: Human duyệt Triage ➔ Chạy Bước 3
[Bước 3: Triage & Wave Plan — Architect (03-triage-plan.md)]
  • Chốt phạm vi `FIX` / `DEFER` / `WONTFIX`, gom các Wave ít xung đột file
  • Tạo nhánh sạch từ `main` (`fix|perf|refactor|chore|docs/audit-<nn>-w<k>-<slug>`)
  • Chọn 1–2 Canonical Examples từ `MEMORY.md`, chốt lệnh gate `verify.cjs check`
  • Xuất `fix-plan.md` + `state.md`
       │
       ▼ ──► [GATE 3]: Duyệt Active Wave ➔ Chạy Bước 4
[Bước 4: Root-Cause Fix & Measurable Optimization — Engineer (04-fix.md)]
  • `BUG`: Red ➔ Root-Cause Fix ➔ Green TDD
  • `OPT` / `IMP`: Đo Before ➔ Tối ưu gọn (`ponytail`) ➔ Đo After + Test khóa ngân sách
  • Bảo toàn luật 32 ô, bảo mật server/WS và ngân sách iGPU `Low = 0 FPS` idle
  • Chạy `verify.cjs check --build ...` + xuất `fix-report.md` + `state.md`
       │
       ▼ ──► [GATE 4]: Mở New Chat sạch + ĐẢO HỌ MODEL (Gemini ↔ Claude)
[Bước 5: Cross-Model Re-Audit & Final Gate — Final Checker + OPS (05-verify.md)]  [READ-ONLY]
  • Thu thập toàn bộ diff (`git merge-base main HEAD` + working tree + untracked)
  • Xác thực root cause, đo lại số liệu Before/After, rà hồi quy trên 7 chiều
  • Chạy lại `verify.cjs check --build` + `audit-scan` + Prevention Audit 4 bước
  • Phán quyết `READY FOR DELIVER` (hoặc `CHANGES REQUESTED` / `BLOCKED` ở Strike >= 2)
       │
       ▼ ──► [GATE 5]: Đạt READY FOR DELIVER ➔ Chạy Bước 6
[Bước 6: Deliver, Atomic PR & Reuse — Release Keeper (06-deliver.md)]
  • 6.1 Pre-commit (`verify.cjs diff` + `audit-scan`) + cập nhật `MEMORY.md` (nếu có)
  • 6.2 Atomic Commits theo tầng (tuyệt đối không `git add -A`)
  • 6.3 Push nhánh ➔ 6.4 `gh pr create` vào `main` ➔ 6.5 Sync `AUDIT_BOARD.md` & Wave kế
```

---

## 3. Khuyến Nghị Chọn Model & Đảo Họ Cross-Model

| Bước | Vai trò | Model Khuyến Nghị Trên Antigravity | Lý Do |
|---|---|---|---|
| **Bước 1** | Chief + Mapper | **Gemini 4 Hydrogen (High)** hoặc **Flash** | Chạy `audit-scan`, baseline build & lập bảng kiểm kê nhanh, tiết kiệm quota |
| **Bước 2** | Audit Lead + 7 Subagents | **Gemini 4 Carbon (High)** hoặc **Claude Opus 5.5 (High)** | Săn bug race/WebGL/WS/rules đa chiều và phát hiện cơ hội tối ưu chuẩn xác |
| **Bước 3** | Architect | **Claude Opus 5.5 (High)** hoặc **Gemini 4 Carbon (High)** | Chia Wave theo tầng, giữ blast radius gọn và tránh xung đột merge |
| **Bước 4** | Engineer | **Claude Sonnet 5.5 (High/Med)** hoặc **Gemini 4 Carbon (High)** | Thực thi TDD (`BUG`) & tối ưu đo đạc (`OPT`) sạch sẽ, ít AI slop |
| **Bước 5** | Final Checker + OPS | **ĐẢO HỌ MODEL so với Bước 4** (Claude ↔ Gemini) | Triệt tiêu điểm mù tự sửa tự chấm, kiểm chứng độc lập trên diff sống |
| **Bước 6** | Release Keeper | **Gemini 4 Hydrogen (Med/High)** hoặc **Flash** | Đóng gói Atomic Commits, PR GitHub và đồng bộ `AUDIT_BOARD.md` nhanh gọn |

---

## 4. Công Cụ Kiểm Chứng 1 Lệnh (`verify.cjs`)

```powershell
# 1. Quét kiểm kê + 10 Security Baselines + Hygiene + Advisory & Optimization Signals:
node .ai-workflow/scripts/verify.cjs audit-scan --scope=all

# 2. Thu thập phạm vi diff đầy đủ (merge-base main HEAD + working tree + ??) & quét hygiene:
node .ai-workflow/scripts/verify.cjs diff

# 3. Chạy bộ Quality Gates (lint + unit/ws tests + tùy chọn build, probes sim, headed E2E, npm audit):
node .ai-workflow/scripts/verify.cjs check --build --sim --audit-deps
node .ai-workflow/scripts/verify.cjs check --build --e2e e2e/responsive-a11y-webgl.spec.ts

# 4. Đồng bộ bảng tiến độ các đợt audit (.ai-workflow/AUDIT_BOARD.md):
node .ai-workflow/scripts/verify.cjs audit-board

# 5. Tự kiểm thử chính verify.cjs:
node --test .ai-workflow/scripts/verify.test.cjs
```

---

## 5. Cấu Trúc Thư Mục

```text
.agents/
├── rules/00-business-tour.md             # Quy tắc bất biến Business Tour 3D & khóa 1 lượt = 1 bước
└── skills/ai-audit/SKILL.md              # Router skill cho /ai-audit
.ai-workflow/
├── README.md                             # Tài liệu vận hành tổng quan
├── MEMORY.md                             # Decisions, Canonical Sources & Lessons
├── AUDIT_BOARD.md                        # (Gitignored) Bảng tiến độ các đợt AUDIT-*
├── scripts/
│   ├── verify.cjs                        # CLI audit-scan, diff, check, audit-board
│   └── verify.test.cjs                   # Unit tests cho verify.cjs
└── audit/
    ├── rules/audit-dimensions.md         # Playbook 7 chiều D1-D7 & tiêu chuẩn BUG/OPT/IMP
    ├── prompts/
    │   ├── 00-audit-rules.md             # Luật nền, state.md, 2-Strike, git branch, handoff box
    │   ├── 01-baseline.md                # Bước 1: Baseline & Scope Map (READ-ONLY)
    │   ├── 02-audit.md                   # Bước 2: 7 Subagents Audit & Optimization Scan (READ-ONLY)
    │   ├── 03-triage-plan.md             # Bước 3: Triage & Wave Plan + Git branch
    │   ├── 04-fix.md                     # Bước 4: TDD Fixes & Measurable Optimizations
    │   ├── 05-verify.md                  # Bước 5: Cross-Model Re-Audit & Final Gate (READ-ONLY)
    │   └── 06-deliver.md                 # Bước 6: Pre-commit, Atomic Commits, Push, PR & Sync
    └── runs/                             # (Gitignored) Hồ sơ từng đợt AUDIT-XX/
```

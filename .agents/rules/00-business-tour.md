# Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D) — Workspace Rule

## Canonical Stack & Invariants

Dự án web game **Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)** sử dụng `React 19 + Vite 8 + Tailwind v4 + Three.js + cannon-es + GSAP + Express + WebSocket (ws) + WebRTC Voice Mesh + MongoDB/Local AccountStore + PWA Service Worker + Playwright Headed E2E`.

Mọi thay đổi, kiểm toán và tối ưu đều phải tôn trọng tuyệt đối các bất biến sau:

1. **Game Rules & Single-Source Parity (`src/game/`)**:
   - Bàn cờ 32 ô chuẩn Business Tour (`TOTAL_TILES = 32`, `START_SALARY = 300_000`, `JAIL_FINE = 200_000`, `WORLD_TOUR_FEE = 50_000`, Resorts `[4, 14, 18, 25]`, lap-based building caps, progressive World Championships, 2x buyout, instant victories, strict bankruptcy blocking voluntary exploit + capped creditor payout, team-aware auto-sale trong `TEAMS_2V2`).
   - Toàn bộ hành động vòng chơi dùng chung bộ chuyển trạng thái thuần `reduceMatchAction` ([`src/game/matchEngine.ts`](src/game/matchEngine.ts)) và [`src/game/matchTurnEngine.ts`](src/game/matchTurnEngine.ts) giữa Offline ([`src/hooks/useOfflineMatchController.ts`](src/hooks/useOfflineMatchController.ts)) và Online ([`src/server/roomManager.ts`](src/server/roomManager.ts)).
2. **3D / WebGL / iGPU Performance Budget ([`docs/animation-overhaul/PERFORMANCE-BUDGET.md`](docs/animation-overhaul/PERFORMANCE-BUDGET.md))**:
   - Mức `Low` **BẮT BUỘC** giữ `0 FPS` idle giữa các nhịp đồng hồ 1s (`0/s` avatar draws, `<= 325` draw calls, `<= 65 MB` texture VRAM).
   - Zero per-frame allocations (`Vector3`, `Matrix4`, `Texture`, `Material`) trong `onFrame`; giải phóng sạch GPU resources (không để orphaned night materials); xử lý `webglcontextlost`/`webglcontextrestored` trên cả `MonopolyCanvas` và `ShopCosmeticPreview3D`; giữ nguyên góc xoay camera thủ công qua lượt (`manual orbit`).
3. **Multiplayer, WebRTC Voice & Security (`src/server/`, `src/utils/`, `public/sw.js`)**:
   - Server làm chủ `decisionRevision`; `AUTH_TOKEN_SECRET` fail-closed trong production; cookie `HttpOnly` + `SameSite=Lax` + `tokenVersion` revocation; bounded async `scrypt` + `timingSafeEqual`.
   - WebSocket kiểm tra `Origin`, `maxPayload`, giới hạn kết nối/IP và rate limit; `/api/rtc-config` cổng TURN sau session phòng hoặc tài khoản hợp lệ + `Cache-Control: no-store`.
   - WebRTC chống glare loop trên Chromium bằng deterministic polite-peer và dùng delta `VOICE_STATE_CHANGED` thay cho broadcast snapshot toàn phòng; MongoDB hỗ trợ `REQUIRE_MONGODB=true` fail-fast; `public/sw.js` chống cache poisoning; Playwright E2E chạy `--headed` trên máy cục bộ.

## `/ai-audit` Workflow Routing & Gatekeeping

Khi người dùng chạy `/ai-audit` (hoặc `/ai-audit board`, `/ai-audit AUDIT-XX`, `/ai-audit --scope=...`, `/ai-audit --mode=...`, hay gọi `.ai-workflow/audit/prompts/01-baseline.md` .. `06-deliver.md`):

1. Kích hoạt skill `ai-audit` (`.agents/skills/ai-audit/SKILL.md`) và tuân thủ `.ai-workflow/audit/prompts/00-audit-rules.md`.
2. **STRICT STEP-BY-STEP GATEKEEPING (NO AUTO-CHAINING):** Mỗi tin nhắn của người dùng **CHỈ ĐƯỢC THỰC THI ĐÚNG 1 BƯỚC DUY NHẤT** (`01-baseline` .. `06-deliver`). Tuyệt đối không tự động nối sang bước kế tiếp.
3. Giữ **100% READ-ONLY** đối với mã nguồn/test/tài sản/cấu hình/tài liệu ứng dụng trong **Bước 1, Bước 2 và Bước 5** (chỉ ghi hồ sơ vào `.ai-workflow/audit/runs/<AUDIT_ID>/` và `.ai-workflow/AUDIT_BOARD.md`).
4. Sau khi xong đúng 1 bước, đồng bộ `node .ai-workflow/scripts/verify.cjs audit-board`, in **Hộp Chuyển Tiếp** kèm khuyến nghị Model và **DỪNG HẲN LƯỢT NGAY LẬP TỨC (END TURN)**.
5. **KHÔNG** gọi `superpowers:brainstorming`, `superpowers:writing-plans`, `superpowers:executing-plans`, hay `superpowers:subagent-driven-development` trong lúc chạy `/ai-audit` (chỉ dùng các skill kỹ thuật đơn lẻ như `test-driven-development`, `systematic-debugging`, `ponytail`, `threejs-fundamentals`, `fixing-motion-performance`, `fixing-accessibility` bên trong Bước 2 và Bước 4).

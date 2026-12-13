# Persistent Memory — Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)

Kho tri thức ngắn gọn chống mục nát qua các đợt `/ai-audit` (**Decisions**, **Canonical Sources**, **Verified Lessons**). Giữ cô đọng, chỉ bổ sung nguyên tắc tổng quát đã kiểm chứng thực tế.

---

## 1. Architectural Decisions (`Decisions`)

- **Pure Reducer Parity (`reduceMatchAction` & `matchTurnEngine`)**: Toàn bộ chuyển pha/quyết định ván đấu cốt lõi dùng chung [`src/game/matchEngine.ts`](../src/game/matchEngine.ts) và [`src/game/matchTurnEngine.ts`](../src/game/matchTurnEngine.ts) cho cả Offline ([`src/hooks/useOfflineMatchController.ts`](../src/hooks/useOfflineMatchController.ts)) lẫn Online ([`src/server/roomManager.ts`](../src/server/roomManager.ts)).
- **Dual Build trên 1 Cổng (`PORT`)**: [`vite.config.ts`](../vite.config.ts) đóng gói React/Three.js ra `dist/`, gắn hash build cho `dist/sw.js`, rồi build `server.js` bằng `esbuild`; Express (`appServer.ts`) phục vụ cả static SPA, `/api/*` và `/ws` WebSocket trên cùng HTTP server.
- **3-Tier Graphics & Demand-Driven Scheduler**: [`src/game/graphicsQuality.ts`](../src/game/graphicsQuality.ts) điều phối `low`/`medium`/`high` thông qua `BoardFrameScheduler`; mức `low` bắt buộc giữ `0 FPS` idle giữa các nhịp đồng hồ `1s` và `0/s` offscreen avatar draws.
- **Session Auth & TURN Gating**: Cookie `HttpOnly` (`bt_auth_token`) + kiểm tra `tokenVersion` trên [`src/server/accountStore.ts`](../src/server/accountStore.ts), bounded async `scrypt` (`src/server/authService.ts`), và cổng `/api/rtc-config` trả TURN credentials chỉ khi có room session hoặc tài khoản hợp lệ (`Cache-Control: no-store`).

---

## 2. Canonical Repo Examples (`Sources`)

- **Luật 32 ô & Reducer thuần**: [`src/game/rules.ts`](../src/game/rules.ts), [`src/game/matchEngine.ts`](../src/game/matchEngine.ts), [`src/game/matchTurnEngine.ts`](../src/game/matchTurnEngine.ts), [`src/game/matchEngine.test.ts`](../src/game/matchEngine.test.ts)
- **Bảo mật HTTP/WS & SW**: [`src/server/appServer.ts`](../src/server/appServer.ts), [`src/server/authService.ts`](../src/server/authService.ts), [`src/server/wsSecurity.ts`](../src/server/wsSecurity.ts), [`src/server/wsServer.ts`](../src/server/wsServer.ts), [`src/server/securityAndSwRouting.test.ts`](../src/server/securityAndSwRouting.test.ts)
- **Ngân sách & Test 3D/WebGL**: [`src/game/graphicsQuality.ts`](../src/game/graphicsQuality.ts), [`src/three/performanceAssets.test.ts`](../src/three/performanceAssets.test.ts), [`src/three/hybrid3dOptimization.test.ts`](../src/three/hybrid3dOptimization.test.ts), [`docs/animation-overhaul/PERFORMANCE-BUDGET.md`](../docs/animation-overhaul/PERFORMANCE-BUDGET.md)
- **WebRTC Voice & Online Client**: [`src/utils/voiceMeshClient.ts`](../src/utils/voiceMeshClient.ts), [`src/utils/voiceMeshClient.test.ts`](../src/utils/voiceMeshClient.test.ts), [`src/utils/onlineClient.ts`](../src/utils/onlineClient.ts)
- **Headed Playwright E2E**: [`e2e/helpers.ts`](../e2e/helpers.ts), [`e2e/responsive-a11y-webgl.spec.ts`](../e2e/responsive-a11y-webgl.spec.ts), [`e2e/online-voice-webrtc.spec.ts`](../e2e/online-voice-webrtc.spec.ts)

---

## 3. Verified Lessons (`Lessons`)

- **Strict Bankruptcy & Creditor Payout Cap**: Không cho phép tuyên bố phá sản tự nguyện khi tổng tài sản thanh lý còn trang trải được nợ (`canPlayerDeclareBankruptcy`), và luôn chặn trần tiền trả chủ nợ theo giá trị thực trả (`calculateBankruptcyCreditorPayout`).
- **WebRTC Glare & Delta Broadcast**: Trên Chromium cần cơ chế polite-peer xác định (`isPolitePeer`) để dập vòng lặp glare khi renegotation; cập nhật trạng thái mic/voice dùng bản tin delta `VOICE_STATE_CHANGED` thay vì gửi lại toàn bộ snapshot phòng.
- **3D Memory & WebGL Context Restore**: Mọi material đêm/chủ đề phải được prune/dispose sạch; particle/treasury dùng sẵn `InstancedMesh` pool; cả `MonopolyCanvas` lẫn `ShopCosmeticPreview3D` phải xử lý `webglcontextlost`/`webglcontextrestored`, dựng lại `EffectComposer` trên tầng bật post-processing kèm đồng bộ `skyDomeUniforms.uLinearOutput = composer ? 1 : 0`, và giữ góc orbit thủ công qua lượt.
- **Proxy-Hop Parity & Idempotent Logout**: Raw HTTP `upgrade` (`wsServer.ts`) phải dùng chung `resolveTrustProxyHops` lấy IP từ hop bên phải của `X-Forwarded-For` đồng bộ với Express `trust proxy`; `/api/auth/logout` phải đối chiếu `tokenVersion` (`authenticateRequest`) trước `revokeSessions` để chặn replay JWT cũ gây ghi DB lặp.
- **Service Worker Cache Safety**: `public/sw.js` tuyệt đối không cache `/api/`, `/ws`, `/sw.js`, hay response `text/html` cho đường dẫn asset tĩnh (tránh cache poisoning sau deploy).
- **Playwright Headed Rule**: Luôn chạy E2E trên máy cục bộ bằng chế độ hiển thị trình duyệt (`npm run test:e2e`, tức `playwright test --headed`).
- **Eager Bundle Split & 1Hz Clock Isolation**: Giữ các cầu nối UI/preferences (`motionPrefs`, `cameraPrefs`, `avatarBridge`, `matchClockStore`) 0-import `three`/`gsap` (kèm replay state khi chunk 3D nạp muộn), bọc `LazyMonopolyCanvas` + HUD cùng `<Suspense>` và `BoardViewportReadySignal` để chỉ bật `body[data-state="playing"]` khi viewport sẵn sàng, và đẩy đồng hồ `1Hz` qua `useSyncExternalStore` (`MatchClockPill`) + imperative `MonopolyCanvasHandle.updateTurnClock` để giữ `0` re-render mỗi giây trên `<App>`.
- **Zero-GC `syncSceneFromState` & WS Delta Snapshots**: Giữ `MonopolyCanvas` `syncSceneFromState` ở mức `0` steady-state heap allocations bằng double-buffered `Set`, dirty-check `0..TOTAL_TILES-1` tại chỗ, và pool `Vector3`/player tái sử dụng (được khóa bằng static guard trong `m3Fixes.test.ts`); lược bỏ trường đã stream tăng dần (`chatHistory?`) khỏi `ROOM_SNAPSHOT` giữa ván (`playing`/`gameover`) trong khi luôn gửi đủ ở `ROOM_JOINED`, `lobby` và `RESPOND_BOT_TAKEOVER`.
- **Runtime vs Build Dependency Split & PaaS `--include=dev` Parity**: Giữ `dependencies` chỉ chứa gói runtime thực (server `esbuild --packages=external` + client runtime để `npm audit --omit=dev` vẫn quét đủ), chuyển toolchain build (`vite`, `esbuild`, `tailwindcss`, `@types/*`) sang `devDependencies` (giảm `node_modules` `--omit=dev` xuống `107.23 MB`), truyền `npm ci --include=dev` trên PaaS bật sẵn `NODE_ENV=production` (`render.yaml`), và khóa đồng bộ `package.json` ↔ `server.js` ↔ `README.md` bằng `src/server/infraConfigParity.test.ts`.

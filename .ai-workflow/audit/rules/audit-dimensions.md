# Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D) — 7-Dimension Audit & Optimization Playbook (`D1`–`D7`)

Sổ tay rà soát toàn diện mã nguồn **Cờ Tỷ Phú 3D Việt Nam (Business Tour 3D)** để tìm lỗi (`BUG`), cải thiện độ tin cậy/UX/kiến trúc (`IMP`) và tối ưu hiệu năng/bundle/mạng (`OPT`) trên cả **7 phương diện**. Được sử dụng bởi tối đa 7 `research` subagents ở **Bước 2 (`02-audit.md`)** và tái kiểm ở **Bước 5 (`05-verify.md`)**.

---

## 0. Thanh Bằng Chứng Bắt Buộc, Phân Loại `BUG`/`OPT`/`IMP` & Thang Mức Độ

Mọi finding từ bất kỳ chiều nào **PHẢI** thỏa đủ 4 điều kiện sau; nếu thiếu, **loại bỏ ngay**:

1. **Vị trí xác thực (`file:line`)**: Đọc trực tiếp dòng code/config/asset thực tế (không suy đoán từ tên file hoặc trí nhớ).
2. **Bằng chứng cụ thể (`SAW` hoặc `METRIC / IMPACT`)**:
   - Với **`BUG`**: Chỉ ra chính xác input, chuỗi gọi hàm, gói tin WS/WebRTC, trạng thái WebGL context, hoặc điều kiện đồng thời nào gây sai luật, kẹt lượt, crash, rò rỉ GPU/memory hoặc lỗ hổng bảo mật.
   - Với **`OPT` / `IMP`**: Chỉ ra điểm nghẽn định lượng hoặc bằng chứng cấu trúc cụ thể (số allocations mỗi frame, draw calls thừa, texture VRAM dư, kích thước bundle, payload WS thừa, logic trùng lặp giữa Offline/Online hoặc file phình to gây khó bảo trì). **Cấm** đề xuất kiểu cảm tính *"nên tối ưu thêm..."* không kèm bằng chứng code thật.
3. **Kiểm tra chéo lịch sử (`/why`)**: Kiểm tra `git log -n 5` trước khi kết luận về guard bảo mật, tài chính, WebGL hay WebRTC glare; trước khi gắn nhãn "dead code", `grep` toàn repo (gồm `src/`, `e2e/`, `scripts/`, `package.json`, `vite.config.ts`, `public/`).
4. **Biện pháp nhỏ nhất (`FIX`)**: Vá đúng nguyên nhân gốc hoặc cắt gọn đúng nút thắt; giữ tinh thần `ponytail`, không thêm framework, thư viện hay lớp trừu tượng rườm rà ngoài nhu cầu thực tế.

### Phân Loại Finding (`Type`)
- **`BUG`**: Lỗi logic luật chơi, kẹt vòng lặp lượt/phase, lỗi đồng bộ Offline/Online, race condition, memory/GPU leak, crash WebGL context, lỗi WebRTC voice, hoặc lỗ hổng bảo mật/DoS.
- **`OPT`**: Tối ưu định lượng được (giảm draw calls/VRAM/GC frame-time 3D, giảm kích thước bundle JS/`.glb`, giảm băng thông WS/snapshot, tăng tốc test/simulation hoặc thu gọn lookup hot path).
- **`IMP`**: Cải thiện độ bền, khả năng phục hồi, accessibility (WCAG), responsive mobile, chất lượng kiểm thử, hoặc tách module hợp lý khi lợi ích bảo trì rõ ràng.

### Thang Mức Độ (`Severity`) & Mã Lỗi (`A<nn>-<seq>`, vd: `A01-01`)
- **`P0` (Critical)**: Vượt quyền Auth/token/TURN, crash server không phục hồi, khai thác phá sản/tiền giả/double-action Online, kẹt ván đấu vĩnh viễn không thoát được, hoặc rò rỉ bí mật thật.
- **`P1` (High)**: Sai luật 32 ô Business Tour hoặc lệch Online vs Offline, WebGL context loss không phục hồi/tụt FPS nghiêm trọng vi phạm ngân sách `Low` (`0 FPS` idle), kẹt thoại WebRTC trên Chromium/4G, race điều khiển/UI nghiêm trọng, build/SW poisoning.
- **`P2` (Medium)**: Hỏng edge-case ít gặp, phân bổ GC dư trong vòng `onFrame` 3D, duplicate state giữa client/server chưa gom về `matchEngine`, over-render React HUD làm sụt mượt mà, thiếu phủ E2E/unit ở nhánh nhạy cảm, overflow mobile nhỏ/a11y chưa chuẩn.
- **`P3` (Low)**: Dead code đã xác minh bằng `grep`, tài liệu lệch nhẹ so với runtime, cleanups nhỏ không ảnh hưởng correctness hay FPS.

---

## 1. `D1-SEC-AUTH` — Security, Auth, WebSocket Limits, TURN & PWA Hardening

- **Auth Token, Scrypt & Cookie (`src/server/authService.ts`, `src/server/accountStore.ts`, `src/server/appServer.ts`)**:
  - `resolveAuthTokenSecret`: bắt buộc fail-closed khi `NODE_ENV === 'production'` trừ khi bật rõ `ALLOW_EPHEMERAL_AUTH_SECRET=true`.
  - Mật khẩu băm bằng `crypto.scrypt` qua hàng đợi giới hạn đồng thời (`MAX_CONCURRENT_SCRYPT`, `MAX_QUEUED_SCRYPT`), so sánh `crypto.timingSafeEqual`, lỗi hàng đợi đầy trả `503 AUTH_BUSY`.
  - Cookie `bt_auth_token` có `HttpOnly`, `SameSite=Lax`, gắn `Secure` khi HTTPS/trust proxy; kiểm tra `tokenVersion` qua `accountStore.getTokenVersion` để thu hồi phiên cũ.
  - Chuẩn hóa `sanitizeDisplayName`, kiểm tra `validateUsername`/`validatePassword`, không trả `passwordHash` hay thông tin nhạy cảm trong JSON response.
- **MongoDB vs Local File Store (`src/server/accountStore.ts`, `src/server/appServer.ts`)**:
  - Kiểm tra `REQUIRE_MONGODB=true` / `ALLOW_MONGO_LOCAL_FALLBACK=false` fail-fast đúng; xử lý atomic write/lock ở `LocalFileAccountStore`, xử lý trùng username/race khi mua cosmetic hoặc đổi loadout (`equipLoadout`, `purchaseCosmeticItem`).
- **WebSocket Origin, Payload & Rate Limits (`src/server/wsSecurity.ts`, `src/server/wsServer.ts`)**:
  - `isAllowedWebSocketOrigin`: từ chối origin lạ khi production, giữ `MAX_WS_PAYLOAD_BYTES` (32KB), `maxClientsPerIp`, `createFixedWindowIpLimiter` cho `CREATE_ROOM` và bucket tách biệt cho `RTC_SIGNAL` (không để trickle ICE làm nghẽn thao tác game).
  - Kiểm tra `extractClientIp` và `trustProxy` khi chạy sau proxy Render/Cloud PaaS; dọn sạch map `connectionsByIp` và bucket limiter tránh rò rỉ bộ nhớ.
- **TURN `/api/rtc-config` & `/api/bot-quip` (`src/server/appServer.ts`)**:
  - `/api/rtc-config` phải đặt `Cache-Control: no-store`, rate-limit theo IP, và **chỉ** trả TURN credentials khi có room session hợp lệ (`hasValidParticipantSession`) hoặc tài khoản hợp lệ; khách lạ chỉ nhận STUN mặc định.
  - `/api/bot-quip` phải `sanitizePromptField`, kiểm tra `isValidEventKind`, giới hạn `express.json({ limit: '32kb' })`, timeout khi gọi Gemini SDK và fallback sạch khi thiếu `GEMINI_API_KEY`.
- **Express Security Headers & PWA Service Worker (`src/server/appServer.ts`, `public/sw.js`, `vite.config.ts`)**:
  - Headers `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`.
  - Static asset 404 trả `404 text/plain` thay vì fallback `index.html`; `public/sw.js` bỏ qua `/api/`, `/ws`, `/sw.js`, từ chối cache `text/html` dưới đường dẫn asset tĩnh, và `vite.config.ts` đóng dấu hash build mới vào `CACHE_VERSION`.

---

## 2. `D2-GAME-RULES` — 32-Tile Rules, Reducer Parity, Economy & Clock Integrity

- **Luật 32 Ô Chuẩn Business Tour (`src/game/rules.ts`, `src/game/boardData.ts`)**:
  - Kiểm tra đầy đủ bất biến: `TOTAL_TILES = 32`, `START_SALARY = 300_000`, `JAIL_FINE = 200_000`, `WORLD_TOUR_FEE = 50_000`, 4 Resort `[4, 14, 18, 25]` (`RESORT_RENTS`), thuế ô 30 (`TAX_TILE_INDEX`), giới hạn cấp nhà theo số vòng (`lap`-based building cap), World Championships lũy tiến (`applyChampionshipHost`), buyout 2x (`canBuyoutProperty`), Đảo Hoang (`LOST_ISLAND_TILE_INDEX = 8`), Du lịch Thế giới (`WORLD_TOUR_TILE_INDEX = 24`).
  - Thử thách thắng tức thì (`evaluateMatchWinner`): 3 cặp màu (`TRIPLE_MONOPOLY`), toàn bộ Resort (`RESORT_MONOPOLY`), 1 cạnh (`LINE_MONOPOLY`), loại hết đối thủ, và hết giờ theo `effectiveNetWorth` (`evaluateTimeLimitWinner`).
- **Phá Sản Nghiêm Ngặt, Auto-Sale 2v2 & Chuỗi Nợ (`src/game/rules.ts`, `src/game/matchEngine.ts`, `src/game/matchTurnEngine.ts`)**:
  - Không cho phép phá sản tự nguyện khi tổng tài sản thanh lý trang trải được nợ (`canPlayerDeclareBankruptcy`); chặn trần tiền trả chủ nợ (`calculateBankruptcyCreditorPayout`) tránh bơm tiền vô hạn.
  - `computeOptimalAutoSale`: nhận thức đồng đội trong `TEAMS_2V2`, trừ sạch modifier/chủ sở hữu (`clearDisownedModifiers`) khi bán hoặc phá sản.
  - Hàng đợi `pendingDebtQueue` (vd: thẻ thu tiền từ nhiều người chơi `buildCollectFromAllDebtQueue`) xử lý lần lượt đúng thứ tự và trả lượt về `debtReturnToPlayerIndex`.
- **Single Source of Truth Parity (`src/game/matchEngine.ts` vs `useOfflineMatchController.ts` vs `roomManager.ts`)**:
  - Mọi action dùng chung `reduceMatchAction` (`PAY_JAIL_FINE`, `USE_JAIL_CARD`, `BUY_PROPERTY`, `UPGRADE_PROPERTY`, `CONFIRM_BUYOUT`, `CONFIRM_CHAMPIONSHIP`, `APPLY_TACTICAL_CARD`, `SELL_AND_PAY_DEBT`, `DECLARE_BANKRUPTCY`, `COMPLETE_TURN`, ...).
  - Rà các luồng chưa gom vào `reduceMatchAction` hoặc xử lý lệch giữa Offline và Online (xúc xắc đôi, thẻ chiến thuật, World Tour, hết giờ).
- **Kinh Tế Cosmetic & Đồng Hồ Độc Đáo (`src/game/cosmetics.ts`, `src/game/currencyLogic.ts`, `src/game/gameplayClock.ts`)**:
  - Chống farm xu đa ghế trong cùng phòng (`countUniqueHumanParticipants`); tính toán phần thưởng trận và `postMatchAwards.ts` chuẩn xác; đồng hồ đơn điệu `gameplayClock.ts` không nhảy thời gian sau tab suspend.

---

## 3. `D3-ONLINE-VOICE` — Multiplayer Sync, Room Lifecycle, WebRTC Voice & Bandwidth

- **Authoritative Server State & Race Guards (`src/server/roomManager.ts`, `src/game/onlineTypes.ts`)**:
  - Mọi thao tác client phải đối chiếu `decisionRevision`, đúng `playerId` đang tới lượt, đúng `turnPhase`; trả `INVALID_STATE` / `INVALID_ACTION` rõ ràng cho hành động quá hạn (`stale`).
  - Thứ tự ghế và lượt `TEAMS_2V2` (xen kẽ đội), AFK auto-play/bot takeover (`PendingBotTakeoverRequest`), đổi ghế lobby (`PendingSeatSwapRequest`), spectator & hot-join takeover, và kết nối lại giữa nhịp animation (`mid-beat sync`).
  - **Timer & Memory Hygiene**: `botActionTimer`, `pendingTimers`, tick interval, và idle room TTL (`dispose()`) dọn sạch khi phòng trống hoặc server đóng; giới hạn độ dài chat history, game logs, và match replay data.
- **Tối Ưu Giao Thức Mạng (`OPT` trọng tâm cho `roomManager.ts` & `onlineClient.ts`)**:
  - Tìm các chỗ vẫn phát full `ROOM_SNAPSHOT` / `MATCH_SNAPSHOT` lặp lại không cần thiết khi chỉ đổi trường nhỏ (như voice state, ping, chat, timer tick) thay vì delta message gọn.
  - Rà reconnect backoff, duplicate WS listener cleanup trong `onlineClient.ts`, và tránh JSON parse/serialize khổng lồ lặp lại mỗi tick.
- **WebRTC Voice Mesh (`src/utils/voiceMeshClient.ts`, `src/components/VoiceControlBar.tsx`)**:
  - Ngăn glare loop trên Chromium qua `isPolitePeer()` xác định, xử lý `negotiationneeded` an toàn không bắn bão SDP khi đang idle, ICE restart khi `iceConnectionState` failed/disconnected, dọn zombie `RTCPeerConnection` và `MediaStreamTrack.stop()` khi tắt mic/rời phòng.
  - Fallback STUN khi TURN lỗi hoặc quá hạn, xác thực trạng thái speaking detector (`AnalyserNode` + timer cleanup).

---

## 4. `D4-3D-PERF` — Three.js, WebGL, iGPU Budget, Shaders, Physics & Audio

- **Tuân Thủ Ngân Sách Hiệu Năng ([`docs/animation-overhaul/PERFORMANCE-BUDGET.md`](../../../docs/animation-overhaul/PERFORMANCE-BUDGET.md))**:
  - **`Low` tier (iGPU)**: Nghỉ giữa giây bắt buộc **`0 FPS` (`<= 1` draw/s tick đồng hồ)**, **`0/s` avatar offscreen draws**, board **`<= 325` draw calls**, texture VRAM **`<= 65 MB`**.
  - **`Medium` / `High` tier**: Kiểm tra giới hạn avatar draws/s, shadow map dirty gating (không vẽ lại toàn cảnh tĩnh 2048px khi chỉ particle/decal nhỏ đổi), lazy `GTAOPass`/post-processing chỉ khởi tạo ở `High`.
- **Zero-GC & Hot Loop Discipline (`src/components/MonopolyCanvas.tsx`, `src/three/*`, `src/game/graphicsQuality.ts`)**:
  - Tuyệt đối không cấp phát `new THREE.Vector3()`, `Matrix4`, `Quaternion`, `Color`, `Texture`, `Material`, hay array/object lớn bên trong `onFrame` / `requestAnimationFrame` / `BoardFrameScheduler`.
  - Pre-pool `InstancedMesh` cho treasury (`treasurySystem.ts`), confetti/hạt sự kiện (`specialEventEffects.ts`), đạn taunt (`tauntProjectiles.ts`); giới hạn số hạt tối đa theo tầng đồ họa.
- **GPU Resource Disposal & WebGL Context Recovery (`MonopolyCanvas.tsx`, `ShopCosmeticPreview3D.tsx`, `PlayerAvatar3D.tsx`, `src/three/*`)**:
  - Kiểm tra mọi `dispose()` trong unmount / đổi theme ngày-đêm (`visualTheme.ts`) / đổi loadout không bỏ sót geometry, material, texture, render target (`orphaned night materials`).
  - Kiểm tra xử lý `webglcontextlost` (`e.preventDefault()`, dừng loop/RAF) và `webglcontextrestored` (khôi phục renderer/scene sạch) ở **cả** `MonopolyCanvas` lẫn `ShopCosmeticPreview3D`, và `occlude` canvas bàn cờ khi mở Shop preview.
- **Animation, Camera, Physics & Assets (`animationDirector.ts`, `cameraDirector.ts`, `characterRigController.ts`, `buildingAnimator.ts`, `physicsEngine.ts`, `gltfAssetPool.ts`, `textures.ts`)**:
  - `gameplayAnimDt` tách rời khỏi FPS render để không làm trễ `Promise` di chuyển/xúc xắc khi tab lag hoặc FPS thấp; `manual orbit` của người chơi được giữ nguyên giữa các lượt.
  - `cannon-es` physics deterministic cho xúc xắc; fallback procedural khi `.glb` (`public/assets/models/*.glb`) chưa tải xong hoặc lỗi; kích thước texture hợp lý (`generateMipmaps = false` cho thẻ phẳng không nghiêng); WebAudio `SoundEngine` (`src/audio/soundEngine.ts`) tôn trọng mute + `prefers-reduced-motion` và không chồng tiếng SFX.

---

## 5. `D5-UI-UX-A11Y` — React 19 UI, Re-Render Isolation, Responsive, A11y & E2E UX

- **React 19 Re-Render Isolation (`OPT` trọng tâm cho `src/App.tsx`, `src/components/*`)**:
  - Tách biệt tick `1s` / animation ticks / voice level meter ra khỏi cây UI nặng (`React.memo`, local state cô lập hoặc ref-commit) để không re-render toàn `App` mỗi giây hay mỗi frame.
  - Kiểm tra `useEffect` dependency arrays, missing cleanup (`clearTimeout`, `removeEventListener`, `AbortController`, WS unsub), stale closures.
- **Tương Tác Modal, Hotkeys & Double-Submit (`src/hooks/useGlobalBoardHotkeys.ts`, `BusinessTourActionModals.tsx`, `TileModalAndDialogs.tsx`, `AccountShopModal.tsx`, `OnlineLobbyPanel.tsx`)**:
  - Khi người chơi đang gõ vào `<input>`/`<textarea>` (chat, tên phòng, đăng nhập) hoặc mở modal, phím tắt bàn cờ (`Space`/`Enter`/phím số) **phải** bị chặn (`modal hotkey bleed guard`).
  - Nút hành động mạng (đăng nhập, mua cosmetic, tạo/vào phòng, bán/mua đất) có trạng thái pending/disable tránh gửi trùng; form lỗi hiển thị thông báo rõ ràng.
- **Responsive, A11y & Export (`src/utils/mobileHelpers.ts`, `src/utils/victoryCardExport.ts`, `src/utils/fontLoader.ts`, `src/index.css`)**:
  - Không tràn ngang (`horizontal overflow`) hay chồng chéo nút ở viewport hẹp (`360px` mobile / `768px` tablet / `1440px` desktop), tiêu đề `StartModal` / HUD / ActionDock xuống dòng sạch.
  - Modal có `role="dialog"`, `aria-modal="true"`, phím `Escape`, focus management; tôn trọng `prefers-reduced-motion`; `victoryCardExport.ts` giải phóng `ObjectURL` / canvas tạm sau xuất PNG.

---

## 6. `D6-INFRA-BUNDLE` — Vite Bundle, Code Splitting, Docker, Render & Docs Parity

- **JS Bundle & Code Splitting (`vite.config.ts`, `package.json`, `index.html`)**:
  - Theo dõi ngân sách bundle chính (`<= 410 KiB` gzip trong `PERFORMANCE-BUDGET.md`), kiểm tra các chunk `vendor-three`, `vendor-motion`, `vendor-react`, và cơ hội `React.lazy` cho các modal ít dùng ngay lúc vào trang (`AccountShopModal`, `RulebookModal`, `ShopCosmeticPreview3D`) hoặc `GLTFLoader`.
  - Đảm bảo `vite build` luôn build ra cả `dist/` (với `sw.js` hash mới) lẫn `server.js` sạch; `package.json` `engines.node` (`22.x`) khớp `Dockerfile` (`node:22-alpine`).
- **Docker, Render & Graceful Shutdown (`Dockerfile`, `.dockerignore`, `render.yaml`, `.env.example`, `server.ts`, `appServer.ts`)**:
  - `Dockerfile`: multi-stage build, `npm ci --omit=dev --ignore-scripts`, `USER node`, quyền ghi `/app/.data`, không lọt `.env` hay file test vào image (`.dockerignore`).
  - `SIGTERM`/`SIGINT` đóng `wsHandle`, `accountStore`, `httpServer` trong `<= 8s` với `forceTimer.unref()`.
  - Đồng bộ `render.yaml`, `.env.example`, `README.md` và `public/manifest.webmanifest` với biến môi trường thực tế (`MONGODB_URI`, `REQUIRE_MONGODB`, `ALLOW_MONGO_LOCAL_FALLBACK`, `AUTH_TOKEN_SECRET`, TURN env vars, `GEMINI_API_KEY`).

---

## 7. `D7-QUALITY-TESTS` — Code Cleanliness, Type Safety, Refactoring & Test Integrity

- **TypeScript Strictness & Anti-Slop (`tsconfig.json`, `src/**`)**:
  - `strict: true` sạch lỗi `tsc --noEmit`; rà soát `as any`, `@ts-ignore`, `@ts-expect-error`, ép kiểu không an toàn che lỗi runtime, `catch {}` nuốt lỗi im lặng ở đường dẫn nghiệp vụ/mạng, và `console.log` thừa trong code client/game/3D.
- **Dead Code & Cấu Trúc Module (`ponytail` & `Comment-Sicko`)**:
  - Xóa export/helper/component/asset config mồ côi đã kiểm chứng bằng `grep` toàn repo; phát hiện logic trùng lặp giữa Offline/Online hoặc giữa các modal để gom gọn về helper dùng chung.
  - Với file phình to (`roomManager.ts`, `rules.ts`, `App.tsx`, `MonopolyCanvas.tsx`, `textures.ts`), chỉ đề xuất tách (`IMP`) khi phân tích rõ ranh giới cohesive module (giảm xung đột & tải context) chứ không tách vụn vô ích.
- **Test Integrity & Coverage (`src/**/*.test.ts`, `scripts/gameplay-audit/probes.ts`, `e2e/*.spec.ts`)**:
  - Không để sót `.only`/`.skip`; kiểm thử game/server dùng RNG deterministic có seed (`simulation.test.ts`), test concurrency/glare/WebGL restore không dùng mock vô nghĩa che lỗi thật.
  - Playwright E2E (`playwright.config.ts`) giữ `headless: isCI` (luôn `--headed` trên local qua `npm run test:e2e`), gắn guard zero-console-error / zero-pageerror (`attachZeroErrorGuard`).

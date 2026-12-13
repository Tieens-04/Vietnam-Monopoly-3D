# Cờ Tỷ Phú Việt Nam 3D (Luật Business Tour · Offline & Multiplayer Online)

Game Cờ Tỷ Phú 3D phong cách Low-Poly Isometric (Three.js + React 19 + Tailwind v4 + Express + WebSocket + WebRTC Voice) hỗ trợ chơi **Offline (Solo với Bot AI / Pass & Play)** và **Multiplayer Online theo Phòng Riêng (2–4 người + tùy chọn bù Bot AI)**.

## 1. Chạy phát triển trên máy (Local Dev)

**Yêu cầu:** `Node.js 22.x` (khớp `engines.node` trong [package.json](package.json) và `node:22-alpine` trong [Dockerfile](Dockerfile))

```bash
npm install   # hoặc npm ci
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

- *(Tùy chọn)* Sao chép `.env.example` thành `.env` và điền `GEMINI_API_KEY=...` nếu muốn Bot AI bình luận bằng Gemini. Nếu bỏ trống, game và chế độ Online vẫn hoạt động bình thường với kho câu thoại offline.

## 2. Chơi thử Online nhanh qua LAN hoặc Tunnel

1. Build và chạy production server:
   ```bash
   npm run build
   # Trên production (NODE_ENV=production), cần đặt AUTH_TOKEN_SECRET (hoặc ALLOW_EPHEMERAL_AUTH_SECRET=true để test tạm)
   npm start
   ```
2. **Chơi cùng Wi-Fi (LAN):** Chia sẻ `http://<IP-máy-của-bạn>:3000`.
3. **Chơi từ xa qua Internet (không cần deploy):** Mở tunnel tới cổng `3000` (ví dụ `cloudflared tunnel --url http://localhost:3000` hoặc `ngrok http 3000`) rồi gửi link cho bạn bè.

## 3. REST API & WebSocket Endpoints

Server dùng chung **1 cổng duy nhất (`PORT`, mặc định `3000`)** cho static SPA (`dist/`), REST API và WebSocket (`/ws`):

| Endpoint | Mô tả |
|---|---|
| `GET /api/health` | Trạng thái server, số phòng hoạt động và `accountBackend` (`local` / `mongodb`) |
| `GET /api/cosmetics/catalog` | Danh sách vật phẩm mỹ phẩm trong Shop / Loadout |
| `POST /api/auth/register` | Đăng ký tài khoản mới và cấp cookie phiên `HttpOnly` (`bt_auth_token`) |
| `POST /api/auth/login` | Đăng nhập tài khoản và cấp cookie phiên `HttpOnly` |
| `POST /api/auth/logout` | Đăng xuất, tăng `tokenVersion` thu hồi phiên cũ và xóa cookie |
| `GET /api/auth/me` | Lấy thông tin tài khoản hiện tại theo phiên hợp lệ (`Cache-Control: no-store`) |
| `PATCH /api/account/profile` | Cập nhật tên hiển thị tài khoản |
| `PUT /api/account/loadout` | Lưu trang bị mỹ phẩm đã sở hữu |
| `POST /api/shop/purchase` | Mua vật phẩm mỹ phẩm bằng Xu |
| `GET /api/rtc-config` | Trả cấu hình ICE/STUN/TURN (chỉ cấp TURN khi có phiên phòng hợp lệ hoặc tài khoản đăng nhập, `Cache-Control: no-store`) |
| `POST /api/bot-quip` | Tạo câu bình luận Bot AI qua Gemini (fallback offline khi không có key) |
| `WS /ws` | Kênh WebSocket multiplayer (tạo/vào phòng, đồng bộ trạng thái ván, chat và WebRTC `RTC_SIGNAL`) |

## 4. Biến môi trường (Environment Variables)

- **Server & Runtime**: `PORT` (mặc định `3000`), `NODE_ENV` (`development` | `production`).
- **Auth (Bắt buộc ở production)**:
  - `AUTH_TOKEN_SECRET`: Khóa bí mật ký token phiên (`fail-closed` khi `NODE_ENV=production`).
  - `ALLOW_EPHEMERAL_AUTH_SECRET`: Đặt `true` nếu muốn dùng khóa tạm theo process khi thiếu `AUTH_TOKEN_SECRET` (phiên bị reset khi restart).
- **MongoDB / Lưu trữ cục bộ**:
  - `MONGODB_URI`: Chuỗi kết nối MongoDB (bỏ trống sẽ dùng file cục bộ `.data/accounts.json`).
  - `REQUIRE_MONGODB`: Đặt `true` để fail-fast nếu thiếu `MONGODB_URI`.
  - `ALLOW_MONGO_LOCAL_FALLBACK`: Đặt `true` để fallback về `.data/accounts.json` nếu kết nối MongoDB lỗi sau retry (chỉ có hiệu lực khi `REQUIRE_MONGODB` khác `true`).
- **Proxy & WebSocket Origin**:
  - `TRUST_PROXY`: Số proxy hop tin cậy (`true`/`1`, `false`/`0`, hoặc số nguyên; mặc định `1` khi `NODE_ENV=production`) cho Express `trust proxy` và kiểm tra IP trên `/ws`.
  - `ALLOWED_ORIGINS`: Danh sách origin cho phép cách nhau bởi dấu phẩy khi kết nối `/ws` từ domain khác.
- **Gemini AI (Tùy chọn)**:
  - `GEMINI_API_KEY`: Khóa API Gemini cho `/api/bot-quip` và Bot AI trong phòng Online.
- **WebRTC TURN (Voice Chat qua 4G / NAT đối xứng)**:
  - **Metered TURN:** `METERED_TURN_DOMAIN` + `METERED_API_KEY`
  - **Cloudflare Calls TURN:** `CF_TURN_KEY_ID` + `CF_TURN_API_TOKEN`
  - **Static TURN:** `TURN_URLS` (cách nhau dấu phẩy), `TURN_USERNAME`, `TURN_CREDENTIAL`
  - **Custom ICE Endpoint:** `RTC_ICE_CONFIG_URL`

## 5. Deploy lên Cloud PaaS (Render / Railway / Fly.io)

### Render (Khuyên dùng — có sẵn `render.yaml`)
1. Đẩy mã nguồn lên GitHub.
2. Vào Render Dashboard → **New +** → **Blueprint** (hoặc **Web Service**) và trỏ tới repository này.
3. Render tự đọc [render.yaml](render.yaml):
   - **Build Command:** `npm ci --include=dev && npm run build` *(cần `--include=dev` vì `render.yaml` bật `NODE_ENV=production`)*
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - `AUTH_TOKEN_SECRET` được khai báo `generateValue: true` sẵn trong `render.yaml`.
4. Thêm `GEMINI_API_KEY`, `MONGODB_URI` (nếu dùng DB ngoài) và một trong các bộ biến TURN ở mục 4 vào **Render → Environment** khi cần.

### Railway hoặc Fly.io (dùng `Dockerfile` có sẵn)
- [Dockerfile](Dockerfile) build multi-stage trên `node:22-alpine`: stage `build` chạy `npm ci` + `npm run build`, stage `runtime` chạy `npm ci --omit=dev --ignore-scripts` dưới `USER node` trên cổng `3000`.
- **Railway:** Tạo project mới từ GitHub repo, Railway sẽ tự nhận [Dockerfile](Dockerfile).
- **Fly.io:** Chạy `fly launch` tại thư mục gốc để dùng trực tiếp [Dockerfile](Dockerfile).

## 6. Kiểm tra & Build

```bash
npm run lint      # TypeScript typecheck
npm test          # Unit tests luật chơi, 3D/VRAM budget & tích hợp HTTP/WebSocket
npm run build     # Build client (dist/) + server bundle (server.js)
npm run test:e2e  # Playwright E2E ở chế độ hiển thị trình duyệt (--headed)
```

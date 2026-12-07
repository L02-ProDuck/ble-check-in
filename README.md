# 📱 BLE Check-in — Ứng dụng Điểm danh gần bằng Bluetooth (Monorepo)

> **Dự án môn học (`L02-ProDuck` — CO3043):** Ứng dụng mobile điểm danh gần bằng Bluetooth Low Energy (BLE proximity check-in) cho câu lạc bộ và nhóm hoạt động sinh viên.

| Liên kết | Đường dẫn |
| :--- | :--- |
| **Landing page** | https://l02-produck.github.io/ble-check-in/ |
| **Mã nguồn chính thức** | https://github.com/L02-ProDuck/ble-check-in |
| **Figma (thiết kế)** | [MOBILE-APP-UI](https://www.figma.com/design/fHnErTBBjMs503SmiZFgF9/MOBILE-APP-UI?node-id=1480-0) |
| **Behance case study** | [BLE Check-in Case Study](https://www.behance.net/gallery/258911103/BLE-Check-in-Mobile-Attendance-App-UIUX-Case-Study) |
| **Kịch bản kiểm thử Swagger** | [backend/SWAGGER_TESTING_FLOW.md](./backend/SWAGGER_TESTING_FLOW.md) |

---

## 🗂️ Cấu trúc Monorepo

```text
ble-check-in/
├── backend/       # NestJS + Prisma ORM + Neon PostgreSQL + Swagger UI (deploy trên Render)
├── mobile/        # Expo (React Native) Mobile App — BLE Advertising/Scanning, QR, Offline Queue, APK build
├── landing/       # Landing page tĩnh (GitHub Pages)
├── render.yaml    # Cấu hình Render Web Service (rootDir: backend)
└── README.md
```

---

## 🔗 Kiến trúc tích hợp Hybrid (Mobile + Backend API + Firebase)

- **Firebase Auth & Firestore (`mobile/`):** Đăng ký/đăng nhập, quản lý CLB (`joinCode`), cập nhật danh sách điểm danh realtime, hàng đợi offline, xuất CSV.
- **NestJS + Neon PostgreSQL (`backend/`):**
  - Khi chủ nhiệm **mở phiên** trên Mobile (có thể chọn ngưỡng RSSI `-70 / -80 / -90 dBm`), app đồng bộ tạo phiên lên `POST /api/v1/sessions` và lưu `backendSessionId`.
  - Khi thành viên **điểm danh bằng BLE**, app đo `event.rssi` thực tế từ sóng Bluetooth và gọi `POST /api/v1/check-in` để server xác thực độ gần (RSSI $\ge$ ngưỡng) và ước lượng khoảng cách (m). Nếu ở quá xa (`TOO_FAR`), app hiển thị cảnh báo yêu cầu đứng gần hơn.
  - Khi **đóng phiên**, app đồng bộ gọi `PATCH /api/v1/sessions/:id/status` (`CLOSED`).
  - Trong tab **Cá nhân → Máy chủ Backend (Render / Neon)**, bạn có thể đổi URL Backend và bấm **Kiểm tra** ngay trên APK mà không cần build lại.

---

## 📦 1. Hướng dẫn Build file APK Android (`mobile/`)

> App sử dụng module native Bluetooth (`react-native-ble-lite`) và Camera (`expo-camera`), nên build bằng **EAS Build** (chạy trên cloud của Expo, miễn phí, không cần cài Android SDK cục bộ).

### Bước 1: Chuẩn bị môi trường
```bash
cd mobile
npm install
```

### Bước 2: Cấu hình địa chỉ Backend Render
Tạo file `mobile/.env` (dựa trên `mobile/.env.example`):
```env
EXPO_PUBLIC_API_URL=https://<ten-app-render-cua-ban>.onrender.com
```
*(Nếu bỏ qua bước này, bạn vẫn có thể nhập URL Backend trực tiếp bên trong app tại tab **Cá nhân → Máy chủ Backend**).*

### Bước 3: Đăng nhập Expo & Build file `.apk`
```bash
npx eas login
npx eas init
npx eas build --profile preview --platform android
```
- Chọn **Yes** nếu EAS hỏi tạo Android Keystore mới.
- Chờ khoảng 5–15 phút để cloud build xong $\rightarrow$ EAS sẽ trả về **link tải file `.apk`** (và mã QR để quét tải trực tiếp lên điện thoại Android).
- Xem hướng dẫn chi tiết thêm (Firebase rules, máy ảo, BLE 2 máy) tại [mobile/HUONG_DAN_CHAY.md](./mobile/HUONG_DAN_CHAY.md).

---

## ☁️ 2. Hướng dẫn Deploy Backend lên Render (`backend/`)

Vì dự án dùng cấu trúc Monorepo, trên **Render Dashboard → Settings**:
- **Root Directory:** `backend`
- **Build Command:** `npm install --include=dev && npx prisma generate && npm run build`
- **Start Command:** `npx prisma db push && npx prisma db seed && npm run start:prod`
- **Environment Variables:**
  - `DATABASE_URL`: Chuỗi kết nối Neon PostgreSQL (`?sslmode=require`)
  - `NODE_ENV`: `production`

Sau khi deploy thành công, mở Swagger UI tại:
```text
https://<ten-app-render-cua-ban>.onrender.com/docs
```

### Chạy Backend ở Local
```bash
cd backend
npm install
cp .env.example .env
npx prisma db push
npm run db:seed
npm run start:dev
```

---

## 👥 Nhóm thực hiện (`L02-ProDuck` — CO3043)

- **GVHD:** Hoàng Lê Hải Thanh
- **Thành viên:**
  - Trần Anh Hào (`2310856`)
  - Tào Nguyễn Tâm Phúc (`2312716`)
  - Nguyễn Miên Phú (`2312658`)
  - Hà Trọng Sơn (`2312958`)
  - Trịnh Đức Sơn (`2353056`)

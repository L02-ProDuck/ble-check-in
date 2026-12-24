# Kiến trúc hệ thống & Hiện thực — BLE Proximity Check-in

> Tài liệu này mô tả **kiến trúc thực tế** dựa trực tiếp trên mã nguồn hiện tại của dự án (`mobile/` và `backend/`), bao gồm kiến trúc phân lớp, luồng dữ liệu, quản lý trạng thái, chiến lược lưu trữ, thiết kế Backend/Database, danh sách thư viện và lý giải quyết định kỹ thuật.

---

## 1. Sơ đồ kiến trúc tổng thể (System Architecture)

Hệ thống áp dụng **kiến trúc Hybrid Client–Server + Realtime BaaS**:
- **Mobile App (`mobile/`)**: Expo SDK 57 / React Native 0.86 (TypeScript) đóng vai trò cả thiết bị phát sóng BLE (**Host/Chủ nhiệm**) lẫn thiết bị quét sóng BLE/QR (**Thành viên**).
- **Firebase (Authentication + Cloud Firestore)**: Xử lý định danh người dùng, quản lý CLB, đồng bộ danh sách điểm danh thời gian thực (`onSnapshot`), đồng hồ chuẩn (`serverTimestamp`) và phân quyền qua `firestore.rules`.
- **Backend REST API (`backend/`)**: NestJS 11 + Prisma ORM 6 + Neon Serverless PostgreSQL (deploy trên Render), chịu trách nhiệm nghiệp vụ xác thực độ gần BLE (**RSSI Proximity Verification**), ước lượng khoảng cách, chống điểm danh trùng lặp ở mức quan hệ (`@@unique`), và cung cấp Swagger UI (`/docs`) cho kiểm thử/tích hợp mở rộng.

```mermaid
flowchart TB
    subgraph Devices["Thiết bị di động (Expo / React Native 0.86)"]
        subgraph Host["Thiết bị Chủ nhiệm (Host)"]
            H_UI["OpenSessionScreen"]
            H_BLE["BLE Advertiser (Service UUID 16-bit)"]
            H_QR["QR Generator (react-native-qrcode-svg)"]
        end

        subgraph Member["Thiết bị Thành viên (Member)"]
            M_UI["CheckInScreen / HistoryScreen / ProfileScreen"]
            M_BLE["BLE Scanner (Đo UUID + RSSI)"]
            M_CAM["QR Scanner (expo-camera)"]
            M_QUEUE["Offline Queue (AsyncStorage + NetInfo)"]
        end
    end

    subgraph Cloud_BaaS["Firebase BaaS"]
        FB_AUTH["Firebase Auth (Email/Password)"]
        FB_FS["Cloud Firestore (Realtime onSnapshot + Security Rules)"]
    end

    subgraph Cloud_Backend["Render Cloud + Neon DB"]
        API["NestJS 11 REST API (Swagger /docs)"]
        PRISMA["Prisma ORM 6"]
        NEON["Neon Serverless PostgreSQL"]
    end

    Host -- "Phát sóng BLE 16-bit Service UUID" --> M_BLE
    H_QR -. "QR dự phòng (clubId + sessionId)" .-> M_CAM

    H_UI -- "Đăng nhập / Quản lý CLB / Realtime" --> FB_FS
    M_UI -- "Đăng nhập" --> FB_AUTH
    M_QUEUE -- "Đồng bộ bản ghi & Lịch sử" --> FB_FS

    H_UI -- "POST /api/v1/sessions & PATCH status" --> API
    M_UI -- "POST /api/v1/check-in (Xác thực RSSI)" --> API
    M_QUEUE -- "Flush check-in khi có mạng lại" --> API

    API --> PRISMA --> NEON
```

---

## 2. Kiến trúc bên trong ứng dụng Mobile (`mobile/`)

Ứng dụng di động được tổ chức theo **kiến trúc phân lớp (Layered Architecture)** tách biệt rõ giao diện, điều hướng, trạng thái toàn cục, lớp truy xuất dữ liệu và lớp phần cứng native:

```mermaid
flowchart TD
    UI["Tầng Presentation (Screens & UI Components)\nsrc/screens/*, src/components/*, src/theme/*, src/ui/*"]
    NAV["Tầng Navigation\nRootNavigator (Native Stack + Custom BubbleTabBar)"]
    STATE["Tầng Global State & Lifecycle Hooks\nAuthContext, ThemeProvider, DialogProvider, ToastProvider, useSessionHousekeeping"]
    DATA["Tầng Data & Sync Services\nsrc/data/ (clubs, sessions, checkin, history, offlineQueue, serverClock, reportExport)\nsrc/api/backendApi.ts"]
    NATIVE["Tầng Native & Hardware Bridges\nsrc/ble/ (advertiser, constants, permissions)\nreact-native-ble-lite, expo-camera, expo-file-system, expo-sharing, expo-haptics"]
    STORAGE["Tầng Lưu trữ cục bộ\nAsyncStorage + File Cache"]

    UI --> NAV
    UI --> STATE
    UI --> DATA
    STATE --> DATA
    STATE --> NATIVE
    DATA --> NATIVE
    DATA --> STORAGE
```

### Chi tiết các phân hệ trong `mobile/src/`

| Phân hệ | Đường dẫn | Vai trò thực tế trong mã nguồn |
| :--- | :--- | :--- |
| **Điều hướng (Navigation)** | `src/navigation/` | `RootNavigator.tsx` kết hợp `NativeStackNavigator` (14 màn hình) và `BottomTabNavigator` (3 tab: `Home`, `History`, `Profile` với thanh tab tùy biến `BubbleTabBar`). Tự động phân nhánh luồng `Onboarding → Welcome/Login/Signup` khi chưa đăng nhập và luồng chính khi đã xác thực. |
| **Xác thực (Auth)** | `src/auth/AuthContext.tsx` | Bọc Firebase Auth (`signIn`, `signUp`, `resetPassword`, `signOut`), lắng nghe `onAuthStateChanged`, đồng bộ `studentId` theo thời gian thực và đồng bộ độ lệch đồng hồ (`syncServerClock`). |
| **Giao thức BLE** | `src/ble/` | `constants.ts` mã hóa `bleCode` (4 ký tự hex `a000–afff`) vào Bluetooth Base 16-bit Service UUID (`0000aXXX-0000-1000-8000-00805f9b34fb`). `advertiser.ts` giữ trạng thái phát sóng ở **module level** để chủ nhiệm rời màn hình `OpenSessionScreen` mà điện thoại vẫn tiếp tục phát BLE. `permissions.ts` xin quyền tương thích Android < 12 (`ACCESS_FINE_LOCATION`) và Android 12+ (`BLUETOOTH_SCAN`, `BLUETOOTH_ADVERTISE`, `BLUETOOTH_CONNECT`). |
| **Dữ liệu & Đồng bộ** | `src/data/` | Tách biệt theo miền nghiệp vụ: `clubs.ts`, `sessions.ts`, `checkin.ts`, `history.ts`, `offlineQueue.ts`, `serverClock.ts`, `reportExport.ts` (xuất CSV có BOM UTF-8 cho Excel), `onboarding.ts`. |
| **REST Client Backend** | `src/api/backendApi.ts` | Gọi NestJS API trên Render với `AbortController` timeout (10–15s), phân loại lỗi rõ ràng (`BackendProximityError` cho `TOO_FAR`, `BackendSessionError` cho phiên đóng/hết hạn), cho phép đổi URL runtime qua `AsyncStorage`. |
| **Giao diện & Design System** | `src/theme/`, `src/components/`, `src/ui/` | Hệ thống design token sáng/tối (`lightColors`, `darkColors`, `spacing`, `typography`, `radius`), phản hồi xúc giác (`haptics.ts`), animation bằng `react-native-reanimated` (`BubbleTabBar`, `CountUp`, `AnimatedCheck`, `useSlidingBubble`). |

---

## 3. Luồng dữ liệu thực tế (Data Flow)

### 3.1. Luồng Chủ nhiệm mở phiên & Sinh viên điểm danh bằng BLE

```mermaid
sequenceDiagram
    actor Host as Chủ nhiệm (Mobile)
    participant API as NestJS Backend (Render)
    participant Neon as Neon PostgreSQL
    participant FS as Cloud Firestore
    actor Member as Thành viên (Mobile)

    Note over Host: 1. Mở phiên điểm danh (chọn phòng, thời lượng, ngưỡng RSSI)
    Host->>Host: randomSessionCode() -> bleCode (VD: a3f2)
    Host->>API: POST /api/v1/sessions (beaconUuid, minRssiThreshold)
    API->>Neon: INSERT club_sessions
    Neon-->>API: session.id (backendSessionId)
    API-->>Host: 201 Created (backendSessionId)
    Host->>FS: setDoc clubs/{clubId}/sessions/{id} (bleCode, backendSessionId, minRssiThreshold)
    Host->>Host: BLE.startAdvertising(serviceUuid = 0000a3f2-...)

    Note over Member: 2. Thành viên mở màn hình điểm danh
    FS-->>Member: onSnapshot activeSession (nhận bleCode, backendSessionId, minRssiThreshold)
    Member->>Member: BLE.startScanning(serviceUuid = 0000a3f2-...)
    Host-->>Member: Gói quảng bá BLE (event.uuid, event.rssi, event.deviceId)

    Note over Member: 3. Xác thực độ gần BLE (Proximity Verification)
    Member->>API: POST /api/v1/check-in (backendSessionId, studentId, beaconData.rssi)
    alt RSSI < minRssiThreshold
        API-->>Member: 400 Bad Request (code: TOO_FAR, rssi, minRssiThreshold)
        Member->>Member: Hiển thị màn hình "Bạn đang ở quá xa"
    else RSSI >= minRssiThreshold
        API->>API: Tính distance = 10^((txPower - rssi) / 20)
        API->>Neon: INSERT check_in_records (@@unique sessionId+studentId)
        API-->>Member: 200 OK (VERIFIED_NEARBY, distanceEstimatedMeters)
        Member->>Member: enqueueCheckIn() -> AsyncStorage
        Member->>FS: Ghi checkins/{uid} & users/{uid}/checkinHistory/{id}
        FS-->>Host: onSnapshot cập nhật danh sách realtime + Haptic feedback
        Member->>Member: Hiển thị biên nhận "Bạn đã có mặt!" (kèm RSSI & khoảng cách)
    end
```

### 3.2. Luồng dự phòng khi Mất mạng (Offline-First Queue) & QR Fallback
1. **Khi mất mạng (Offline):**
   - `CheckInScreen` nếu không gọi được Backend API sẽ tự fallback kiểm tra ngưỡng `event.rssi < minRssiThreshold` ngay tại thiết bị.
   - Bản ghi điểm danh (kèm `backendSessionId`, `beaconUuid`, `rssi`, `syncedBackend: false`) được đẩy vào `AsyncStorage` (`pendingCheckins.v1`) trước khi gọi mạng.
   - `App.tsx` kích hoạt `startOfflineQueueSync()` lắng nghe `NetInfo.addEventListener`: ngay khi có kết nối mạng trở lại, `flushPendingCheckIns()` tự động đồng bộ lần lượt lên **cả NestJS Backend lẫn Cloud Firestore**, tránh mất dữ liệu điểm danh.
2. **Khi không dùng được Bluetooth (QR Fallback & Manual):**
   - Chủ nhiệm bấm **Hiện QR** $\rightarrow$ mã QR chứa JSON `{ clubId, sessionId }`.
   - Thành viên quét bằng `expo-camera` $\rightarrow$ kiểm tra khớp `clubId` & `sessionId` $\rightarrow$ gọi `POST /api/v1/check-in` với `method: "qr"` (bỏ qua kiểm tra RSSI) và ghi nhận lên Firestore.
   - Trường hợp máy sinh viên hết pin, chủ nhiệm mở `ManualCheckInScreen` để đánh dấu `method: "manual"` đồng bộ cả Firestore và Backend.

---

## 4. Quản lý trạng thái (State Management)

Thay vì dùng một store nặng như Redux/MobX, ứng dụng phân tách rõ **4 nhóm trạng thái** theo vòng đời sử dụng:

| Loại trạng thái | Cơ chế sử dụng trong code | Phạm vi & Lý do |
| :--- | :--- | :--- |
| **Global App State** | React Context API (`AuthProvider`, `ThemeProvider`, `DialogProvider`, `ToastProvider`) lồng tại `App.tsx` | Chỉ giữ trạng thái ít thay đổi và dùng xuyên suốt toàn app (user session, `studentId`, chế độ sáng/tối, hộp thoại/toast dùng chung). |
| **Server / Realtime State** | Firestore `onSnapshot` subscriptions trong `useEffect` (`subscribeMyClubs`, `subscribeActiveSession`, `subscribeCheckins`, `subscribeMyHistory`) | Dữ liệu phòng họp và danh sách điểm danh cần cập nhật tức thời giữa máy chủ nhiệm và máy thành viên; Firestore SDK đã có sẵn bộ nhớ đệm (cache) và push-based listener. |
| **Hardware / Singleton State** | Module-level singleton (`src/ble/advertiser.ts`, `src/data/serverClock.ts`, `cachedBaseUrl` trong `backendApi.ts`) | Trạng thái phát sóng BLE (`current`, `starting`) phải sống độc lập với vòng đời React screen để không bị ngắt sóng khi chủ nhiệm chuyển màn hình; tránh gọi `startAdvertising` trùng lặp khi screen re-mount. |
| **Local UI / Screen State** | `useState`, `useRef`, `useMemo` tại từng màn hình | Trạng thái form, bộ lọc tìm kiếm, trạng thái máy trạng thái điểm danh (`Phase`: `idle → scanning → recording → too-far / nosignal / expired / failed`), khóa chống double check-in (`handledRef`, `qrScanLockRef`). |

---

## 5. Chiến lược lưu trữ (Storage & Database Architecture)

### 5.1. Lưu trữ cục bộ trên thiết bị (`AsyncStorage` & File Cache)

| Key / Vị trí | File quản lý | Dữ liệu lưu trữ | Mục đích |
| :--- | :--- | :--- | :--- |
| `pendingCheckins.v1` | `src/data/offlineQueue.ts` | Danh sách JSON `PendingCheckIn[]` | Hàng đợi chống mất điểm danh khi mất mạng; tự động flush khi NetInfo báo có kết nối. |
| `themeMode.v1` | `src/theme/useTheme.tsx` | `'system' \| 'light' \| 'dark'` | Lưu giao diện sáng/tối; app đợi đọc xong mới render frame đầu để tránh chớp trắng (FOUC). |
| `onboardingDone.v1` | `src/data/onboarding.ts` | `'1'` | Đánh dấu người dùng đã xem 3 màn hình giới thiệu ở lần mở đầu tiên. |
| `backendApiUrl.v1` | `src/api/backendApi.ts` | URL chuỗi máy chủ Render | Cho phép đổi địa chỉ Backend API ngay trong APK mà không cần build lại app. |
| Firebase Auth Persistence | `src/firebase/config.ts` | Auth refresh token (qua `getReactNativePersistence(AsyncStorage)`) | Giữ phiên đăng nhập bền vững giữa các lần đóng/mở app. |
| `Paths.cache/*.csv` | `src/data/reportExport.ts` | File CSV tạm có BOM UTF-8 (`\uFEFF`) | Xuất báo cáo điểm danh theo phiên hoặc cả CLB rồi mở native Share Sheet (`expo-sharing`). |

### 5.2. Cơ sở dữ liệu Cloud

#### A. Cloud Firestore (NoSQL Realtime — `mobile/firestore.rules`)
Cấu trúc phân cấp dạng cây kết hợp **denormalization** (nhân bản có chủ đích) để tối ưu số lượt đọc trên mobile:
- `users/{uid}`: Hồ sơ người dùng (`displayName`, `email`, `studentId`, `clockProbe`).
  - `users/{uid}/clubs/{clubId}`: Danh mục CLB đã tham gia (index riêng của user để tải Trang chủ tức thì).
  - `users/{uid}/checkinHistory/{clubId}_{sessionId}`: Lịch sử điểm danh cá nhân của user.
- `clubs/{clubId}`: Thông tin CLB (`name`, `joinCode`, `ownerId`, `ownerName`, `createdAt`).
  - `clubs/{clubId}/members/{uid}`: Danh sách thành viên và vai trò (`owner` / `member`).
  - `clubs/{clubId}/sessions/{sessionId}`: Phiên điểm danh (`title`, `room`, `status`, `bleCode`, `durationMin`, `backendSessionId`, `minRssiThreshold`).
    - `clubs/{clubId}/sessions/{sessionId}/checkins/{uid}`: Bản ghi có mặt (`displayName`, `studentId`, `method`, `rssi`, `distanceMeters`, `checkedInAt`).

#### B. Neon Serverless PostgreSQL (Relational DB — `backend/prisma/schema.prisma`)

```mermaid
erDiagram
    CLUB_SESSIONS ||--o{ CHECK_IN_RECORDS : "has many (Cascade Delete)"

    CLUB_SESSIONS {
        uuid id PK
        string title
        string clubCode
        string description
        datetime startTime
        datetime endTime
        string status "ACTIVE | CLOSED | CANCELLED"
        string beaconUuid
        int major
        int minor
        int minRssiThreshold "default -80 dBm"
        string secretToken
        datetime createdAt
        datetime updatedAt
    }

    CHECK_IN_RECORDS {
        uuid id PK
        uuid sessionId FK
        string studentId "UNIQUE(sessionId, studentId)"
        string studentName
        string deviceId
        int scannedRssi "dBm"
        float distanceEstimated "meters"
        string status "SUCCESS"
        datetime checkInTime
        string note
    }
```

---

## 6. Kiến trúc Backend (`backend/`)

Backend xây dựng bằng **NestJS 11** theo kiến trúc module hóa (Modular Architecture) với 2 API Collections chính, chuẩn OpenAPI 3.0 (Swagger tại `/docs`) và global `ValidationPipe` (`whitelist: true`, `transform: true`, `forbidNonWhitelisted: true`):

| Module | Prefix | Các Endpoint chính | Nghiệp vụ cốt lõi |
| :--- | :--- | :--- | :--- |
| `AppModule` / `AppController` | `/` | `GET /` (redirect `/docs`), `GET /health` | Health check cho Render và nút "Kiểm tra kết nối" trên Mobile App. |
| `PrismaModule` (`@Global()`) | — | `PrismaService` | Quản lý vòng đời kết nối Neon PostgreSQL (`OnModuleInit` / `OnModuleDestroy`). |
| `SessionsModule` | `/api/v1/sessions` | `POST /`, `POST /seed-demo`, `GET /`, `GET /:id`, `PATCH /:id/status`, `GET /:id/attendees`, `DELETE /:id` | Tạo/đóng/xóa phiên kèm tham số BLE (`beaconUuid`, `major`, `minor`, `minRssiThreshold`), lọc phiên, xem danh sách tham dự, nạp dữ liệu mẫu kiểm thử. |
| `CheckInModule` | `/api/v1/check-in` | `POST /`, `GET /student/:studentId`, `GET /record/:id`, `DELETE /record/:id` | Xác thực phiên `ACTIVE` & khung giờ, khớp UUID/Major/Minor, kiểm tra `rssi >= minRssiThreshold` (trả `TOO_FAR` nếu yếu), tính khoảng cách theo mô hình Log-distance Path Loss ($d = 10^{(\text{TxPower} - \text{RSSI})/(10 \times 2.0)}$), chống trùng lặp (HTTP 409). |

---

## 7. Danh mục thư viện & Công nghệ sử dụng

### 7.1. Mobile (`mobile/package.json`)
| Nhóm | Thư viện & Phiên bản | Công dụng cụ thể |
| :--- | :--- | :--- |
| **Core Framework** | `expo` `57.0.23`, `react-native` `0.86.3`, `react` `19.2.3`, `typescript` `~6.0.3`, `expo-dev-client` `~57.0.19` | Nền tảng đa nền tảng Android/iOS, hỗ trợ custom native module (BLE, Camera) và build APK qua EAS. |
| **BLE & Camera / QR** | `react-native-ble-lite` `^1.1.0`, `expo-camera` `~57.0.5`, `react-native-qrcode-svg` `^6.3.24`, `react-native-svg` `15.15.4` | Phát sóng & quét quảng bá BLE (đọc UUID + RSSI), tạo và quét mã QR dự phòng. |
| **Firebase BaaS** | `@firebase/app` `^0.16.2`, `@firebase/auth` `^1.13.6`, `@firebase/firestore` `^4.17.2` | Xác thực Email/Password, lưu trữ và đồng bộ dữ liệu thời gian thực (dùng modular scoped packages để giảm bundle size). |
| **Navigation & UI/Animation** | `@react-navigation/native` `^7.4.1`, `native-stack` `^7.19.1`, `bottom-tabs` `^7.22.0`, `react-native-reanimated` `4.5.1`, `react-native-gesture-handler` `~2.32.0`, `expo-haptics` `~57.0.3` | Điều hướng native mượt, hiệu ứng chuyển động 60fps trên UI thread, phản hồi rung. |
| **Offline & File Export** | `@react-native-async-storage/async-storage` `2.2.0`, `@react-native-community/netinfo` `12.0.1`, `expo-file-system` `~57.0.7`, `expo-sharing` `~57.0.20` | Hàng đợi offline bền vững, phát hiện mạng, ghi file CSV UTF-8 BOM và chia sẻ file qua hệ điều hành. |

### 7.2. Backend (`backend/package.json`)
| Nhóm | Thư viện & Phiên bản | Công dụng cụ thể |
| :--- | :--- | :--- |
| **Framework & API Docs** | `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express` `^11.0.1`, `@nestjs/config` `^4.0.0`, `@nestjs/swagger` `^11.0.3`, `swagger-ui-express` `^5.0.1` | Xây dựng REST API phân module, tự sinh tài liệu OpenAPI/Swagger tương tác trực tiếp tại `/docs`. |
| **Validation** | `class-validator` `^0.14.1`, `class-transformer` `^0.5.1` | Kiểm tra chặt dữ liệu đầu vào DTO, chặn field lạ (`forbidNonWhitelisted`), ép kiểu tự động. |
| **ORM & Database** | `prisma` `^6.4.0`, `@prisma/client` `^6.4.0` + **Neon PostgreSQL** | Truy vấn type-safe, tự đồng bộ schema (`prisma db push`), ràng buộc toàn vẹn quan hệ (`@@unique`). |
| **Triển khai (Deploy)** | **Render** (`render.yaml`, `rootDir: backend`) & **EAS Build** (`eas.json`, `buildType: apk`) | Triển khai Backend tự động qua GitHub + build APK Android không cần cấu hình Android SDK cục bộ. |

---

## 8. Lý giải quyết định lựa chọn giải pháp kỹ thuật (Technical Rationale)

### 1. Vì sao chọn Expo SDK + Dev Client (`react-native-ble-lite`) thay vì Expo Go hoặc Native thuần (Kotlin/Swift)?
- **Không dùng được Expo Go** vì Bluetooth Low Energy (cả chế độ Peripheral/Advertiser lẫn Central/Scanner) đòi hỏi native module cấp hệ điều hành mà Expo Go không đóng gói sẵn.
- **Chọn Expo Dev Client + TypeScript** giúp dùng chung một mã nguồn cho cả Android và iOS, tích hợp EAS Build để xuất file `.apk` cài đặt nhanh cho nhiều máy thử nghiệm mà không phải viết riêng 2 codebase Kotlin và Swift.
- **`react-native-ble-lite`** hỗ trợ **cả phát sóng (advertising) lẫn quét (scanning)** trong cùng một thư viện gọn nhẹ (nhiều thư viện BLE phổ biến như `react-native-ble-plx` chỉ hỗ trợ quét, không hỗ trợ phát sóng).

### 2. Vì sao mã hóa mã phiên (`bleCode`) vào 16-bit Service UUID thay vì truyền trong Service Data hay iBeacon?
- Như ghi chú trực tiếp trong `mobile/src/ble/constants.ts`:
  - **Hạn chế của iOS (CoreBluetooth):** Ứng dụng iOS không được phép phát *Service Data* hay *Local Name* tùy ý ở chế độ nền/hạn chế, mà chỉ phát ổn định **Service UUID**.
  - **Hạn chế gói tin 31-byte trên Android (Legacy Advertising):** Nếu nhồi đồng thời một UUID 128-bit (16 byte) + Service Data vào gói quảng bá 31 byte sẽ gây tràn gói tin và bị Android âm thầm hủy phát sóng.
  - **Giải pháp:** Dùng dải **16-bit UUID chưa được Bluetooth SIG cấp phát (`0xA000–0xAFFF`)**, chỉ chiếm **2 byte** trên sóng vô tuyến, hỗ trợ tới **4.096 mã phiên** (`a000`–`afff`), giúp cả 4 tổ hợp Android/iOS (Host/Member) giao tiếp bằng cùng một giao thức và cho phép bộ lọc phần cứng (hardware scan filter) lọc đúng 1 phiên duy nhất.

### 3. Vì sao chọn kiến trúc Hybrid (Firebase + NestJS/Neon PostgreSQL)?
- **Firebase Auth & Firestore** giải quyết cực tốt bài toán **realtime** (chủ nhiệm thấy danh sách sinh viên nhảy số ngay lập tức mà không cần tự dựng WebSocket server/Redis pub-sub) và quản lý xác thực người dùng nhanh gọn.
- **NestJS + Prisma + Neon PostgreSQL** giải quyết bài toán mà Firestore thuần (client-side) bị yếu:
  - **Xác thực nghiệp vụ phía máy chủ (Server-side Proximity Verification):** Kiểm tra ngưỡng RSSI (`minRssiThreshold`), tính khoảng cách ước lượng, kiểm tra trạng thái phiên và khung giờ trên server thay vì tin hoàn toàn vào client.
  - **Toàn vẹn dữ liệu quan hệ & Chống trùng lặp:** Ràng buộc `@@unique([sessionId, studentId])` và `onDelete: Cascade` đảm bảo dữ liệu nhất quán ở mức DB.
  - **API chuẩn hóa & Dễ kiểm thử độc lập:** Swagger UI (`/docs`) giúp giảng viên và các hệ thống khác kiểm thử trực tiếp mọi trường hợp biên (ở gần, ở quá xa, trùng lặp, đóng phiên) mà không cần cài app.
- **Graceful Degradation (Chịu lỗi êm ái):** Khi máy mất mạng hoặc server Render free-tier đang ngủ (cold start), app không bị treo mà tự động fallback sang kiểm tra ngưỡng RSSI cục bộ + hàng đợi `AsyncStorage` rồi đồng bộ lại sau.

### 4. Vì sao dùng React Context + Firestore `onSnapshot` thay vì Redux?
- Phần lớn dữ liệu của app (CLB, phiên đang mở, danh sách người tham dự, lịch sử) là **dữ liệu từ server có tính realtime**. Việc sao chép dữ liệu realtime từ Firestore vào Redux store tạo ra boilerplate thừa và nguy cơ lệch đồng bộ (stale state).
- React Context (`AuthProvider`, `ThemeProvider`, `DialogProvider`, `ToastProvider`) đủ gọn cho 4 trạng thái toàn cục nhẹ, giúp mã nguồn dễ đọc, dễ bảo trì và giữ hiệu năng render tốt.

### 5. Vì sao cần `serverClock.ts`, `offlineQueue.ts` và cơ chế QR dự phòng?
- **Chống lệch giờ giữa các điện thoại (`serverClock.ts`):** Đồng hồ trên điện thoại người dùng có thể bị chỉnh nhanh/chậm; đo độ lệch (`offsetMs`) với `serverTimestamp()` của Firestore một lần sau khi đăng nhập đảm bảo mọi máy đều tính giờ hết hạn phiên thống nhất.
- **Phòng học/hội trường sóng yếu (`offlineQueue.ts`):** Khi đông sinh viên điểm danh cùng lúc ở khu vực Wi-Fi/4G chập chờn, việc ghi vào `AsyncStorage` trước rồi tự động flush qua `NetInfo` đảm bảo không sinh viên nào bị mất lượt điểm danh hợp lệ.
- **Độ tin cậy thực tế (QR + Manual Fallback):** Một số thiết bị gặp lỗi phần cứng Bluetooth hoặc người dùng từ chối quyền BLE $\rightarrow$ QR dự phòng và điểm danh thủ công đảm bảo buổi sinh hoạt CLB luôn vận hành trơn tru 100%.

### 6. Vì sao chọn NestJS + Prisma + Neon + Render cho Backend?
- **Đồng nhất ngôn ngữ TypeScript** xuyên suốt cả Mobile lẫn Backend (dễ chia sẻ tư duy model/DTO trong nhóm).
- **NestJS** có DI, phân tách Controller–Service–DTO rõ ràng và tích hợp `@nestjs/swagger` sinh tài liệu tự động từ decorator.
- **Neon Serverless PostgreSQL** tương thích chuẩn PostgreSQL, có free tier ổn định, không cần tự quản trị VPS/Docker DB.
- **Render** hỗ trợ `render.yaml` (Infrastructure as Code), deploy trực tiếp từ thư mục `backend/` trong Monorepo trên GitHub mỗi khi push code.

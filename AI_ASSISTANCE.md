# AI Assistance & Contribution Disclosure (`AI_ASSISTANCE.md`)

> Tài liệu công khai mức độ sử dụng công cụ AI trong mã nguồn theo yêu cầu Mục 5.3 (CO3043 — Mobile Application Development).  
> Mọi mã nguồn có sự hỗ trợ của AI đều được thành viên nhóm xem xét, chỉnh sửa, tích hợp và kiểm chứng thông qua build, kiểm thử tự động và thử nghiệm thực tế.

---

## 1. Thang phân loại mức độ đóng góp của AI

| Cấp độ | Định nghĩa |
| :---: | :--- |
| **L0 — Independent Work** | Sinh viên thực hiện hoàn toàn độc lập, không có hỗ trợ từ AI. |
| **L1 — AI-Assisted Work** | AI hỗ trợ gợi ý, giải thích, rà soát hoặc gỡ lỗi; sinh viên thực hiện phần việc chính. |
| **L2 — AI-Generated with Substantial Student Contributions** | AI sinh một phần mã khởi tạo; sinh viên đóng góp đáng kể qua phát triển, chỉnh sửa, tích hợp và kiểm chứng. |
| **L3 — Predominantly AI-Generated Work** | AI sinh phần lớn mã nguồn với chỉnh sửa hạn chế từ sinh viên. |

---

## 2. Bảng công khai sử dụng AI theo Module / File

| Module / Đường dẫn | Công cụ AI & Cấp độ | Đóng góp của AI | Đóng góp & Kiểm chứng của Sinh viên | Thành viên phụ trách | Minh chứng Commit / PR |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Backend REST API (Sessions, Check-in, Prisma, Swagger)**<br>`backend/src/**`, `backend/prisma/**`, `render.yaml` | Gemini (Antigravity) — **L2** | Khởi tạo khung NestJS, Prisma schema, DTO Swagger và cấu hình deploy Render. | Thiết kế bài toán 2 API collections, tạo & cấu hình database Neon PostgreSQL, deploy & troubleshoot trên Render, kiểm thử toàn bộ luồng trên Swagger UI (`/docs`). | Trần Anh Hào (`2310856`) | `0a37ff6`, `ce7de5d`, `63d5827`, `d86cf5f` |
| **Mobile Core UI, BLE Protocol & Firebase Integration**<br>`mobile/src/ble/**`, `mobile/src/screens/**`, `mobile/src/data/**`, `mobile/firestore.rules` | Claude / ChatGPT — **L2** | Gợi ý cấu trúc component React Native, hỗ trợ xử lý giới hạn gói quảng bá BLE 16-bit trên iOS/Android và quy tắc Firestore. | Thiết kế UI/UX trên Figma, xây dựng luồng người dùng hoàn chỉnh, cấu hình Firebase Auth/Firestore, thử nghiệm thực tế trên máy ảo & thiết bị Android, tinh chỉnh UI sau usability testing. | Trịnh Đức Sơn (`2353056`), Tào Nguyễn Tâm Phúc (`2312716`) | `e34876c`, PR `#43` |
| **Tích hợp Hybrid Mobile ↔ NestJS API & Monorepo**<br>`mobile/src/api/backendApi.ts`, cập nhật `OpenSessionScreen`, `CheckInScreen`, `offlineQueue.ts` | Gemini (Antigravity) — **L2** | Sinh mã client `backendApi.ts`, đồng bộ tạo/đóng phiên và xác thực RSSI `TOO_FAR` giữa Mobile và Backend. | Định hướng kiến trúc Hybrid giữ Firebase realtime + xác thực phía server, cấu hình `eas.json`/`app.json`, kiểm chứng `npm run typecheck`, `npm run build` và test tích hợp với Render. | Trần Anh Hào (`2310856`), Trịnh Đức Sơn (`2353056`) | `fb019f1` |
| **Giám sát ứng dụng (Sentry Telemetry)**<br>`mobile/src/monitoring/telemetry.ts`, tích hợp tại `App.tsx`, `AuthContext.tsx`, `CheckInScreen.tsx`, `backendApi.ts` | Gemini (Antigravity) — **L2** | Viết lớp wrapper Sentry (`initMonitoring`, tracking sự kiện điểm danh, đo độ trễ API, bắt crash/error). | Tạo project Sentry, cấu hình DSN, chọn danh sách metrics phù hợp mục tiêu đánh giá, thu thập và tự phân tích số liệu trên Sentry Dashboard. | Trần Anh Hào (`2310856`) | `128b475` |
| **Automated Tests & CI Workflow**<br>`backend/src/**/*.spec.ts`, `backend/test/app.e2e-spec.ts`, `mobile/src/**/*.test.ts`, `.github/workflows/ci.yml` | Gemini (Antigravity) — **L2** | Hỗ trợ viết bộ unit/e2e tests cho các kịch bản biên (RSSI quá xa, trùng lặp 409, QR/manual, UUID 16-bit) và workflow GitHub Actions CI. | Rà soát toàn bộ test cases theo yêu cầu nghiệp vụ, chạy và xác minh kết quả test/coverage cục bộ và trên GitHub Actions. | Trần Anh Hào (`2310856`) | `128b475` |
| **UI Polish sau review thiết bị thật, khóa font `Be Vietnam Pro`, Splash/Icon & Poster A0**<br>`mobile/App.tsx`, `mobile/src/theme/index.ts`, `mobile/src/components/ui.tsx`, `mobile/src/screens/**`, `mobile/assets/**`, `docs/L02-ProDuck_poster_A0.pdf` | Gemini (Antigravity) — **L2** | Phân tích khung hình từ video test thiết bị thật (`test.mp4`), sửa lỗi cắt chữ/bàn phím/loading/dark mode `BLE lab test`, khóa font `Be Vietnam Pro`, cập nhật URL Render live (`ble-check-in.onrender.com`), sinh icon/splash branded và HTML/PDF Poster A0. | Trực tiếp quay video kiểm thử trên điện thoại Android, phản biện và duyệt từng lỗi UI/UX, xác nhận URL Render hoạt động, kiểm tra thị giác Poster A0 và verify lại trên file APK `v1.0.0`. | Nguyễn Miên Phú (`2312658`) | PR `#53` (`2ab1ec6`) |
| **Landing Page & Tài liệu kiến trúc**<br>`landing/**`, `ARCHITECTURE.md`, `README.md` | Gemini / Claude — **L1** | Hỗ trợ soạn thảo cấu trúc tài liệu kiến trúc từ mã nguồn thực tế và cập nhật HTML/CSS landing page. | Chuẩn bị nội dung sản phẩm, chụp ảnh màn hình thực tế, xuất poster A0, kiểm tra liên kết tải APK và deploy GitHub Pages. | Tào Nguyễn Tâm Phúc (`2312716`), Nguyễn Miên Phú (`2312658`), Hà Trọng Sơn (`2312958`) | `e34876c`, `128b475` |
| **Soạn thảo báo cáo & Sơ đồ kiến trúc (Ass3)** | Gemini (Antigravity) — **L2** | Hỗ trợ dựng khung LaTeX, phác thảo sơ đồ kiến trúc và rà soát mâu thuẫn kỹ thuật. | Cung cấp số liệu, đối chiếu mã nguồn thật, chỉnh lại văn phong, chèn minh chứng thực tế và chịu trách nhiệm toàn bộ nội dung nộp. | Nguyễn Miên Phú (`2312658`), cả nhóm | *(Báo cáo PDF)* |
| **Thử nghiệm người dùng (User Testing ≥ 5 người) & Phân tích phản hồi** | None — **L0** | Không sử dụng AI. | Trực tiếp tổ chức buổi dùng thử với người dùng ngoài nhóm, ghi nhận quan sát, tổng hợp khảo sát và đề xuất cải tiến sản phẩm. | Cả nhóm `L02-ProDuck` | *(Minh chứng trong báo cáo PDF)* |

---

## 3. Quy trình kiểm chứng mã nguồn có hỗ trợ AI

1. **Kiểm tra tĩnh & biên dịch:** Mọi thay đổi ở `backend/` phải vượt qua `npm run build` (`prisma generate && nest build`); mọi thay đổi ở `mobile/` phải vượt qua `npm run typecheck` (`tsc --noEmit`).
2. **Kiểm thử tự động (Automated Testing):** Chạy Jest unit & e2e tests ở cả `backend/` và `mobile/` thông qua GitHub Actions CI (`.github/workflows/ci.yml`).
3. **Kiểm thử thủ công & thiết bị thật:** Kiểm thử toàn bộ API trên Swagger UI (`/docs`), cài đặt file `.apk` độc lập trên Android 13+, xác minh sự kiện đổ về Sentry Dashboard và dữ liệu lưu trên Neon PostgreSQL + Firestore.

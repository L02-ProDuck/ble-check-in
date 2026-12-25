# Minh chứng đánh giá người dùng & Giám sát ứng dụng (`v1.0.0`)

> **Cam kết ẩn danh & đồng thuận:** Toàn bộ 5 người tham gia thử nghiệm (`U1`–`U5`) là sinh viên ngoài nhóm `L02-ProDuck`, tự nguyện dùng thử bản APK `v1.0.0` và đồng ý chia sẻ phản hồi phục vụ báo cáo môn học **CO3043**. Thư mục này không lưu tên thật, email hay thông tin định danh của người tham gia.

## 1. Quy trình thử nghiệm

- **Thời điểm:** `25/12/2026`
- **Phiên bản:** Android APK `ble-check-in-v1.0.0.apk` (`76.5 MB`, Android 13 / API 33+)
- **Đối tượng:** 5 người dùng ngoài nhóm (`U1`–`U5`)
- **5 tác vụ thực hành:**
  - `T1`: Cài đặt APK, đăng ký/đăng nhập và tham gia CLB
  - `T2`: Điểm danh qua Bluetooth Low Energy (BLE)
  - `T3`: Điểm danh dự phòng bằng mã QR
  - `T4`: Xem lịch sử tham dự và chuyển giao diện Sáng/Tối
  - `T5`: Luồng ban tổ chức (mở phiên, điểm danh thủ công, đóng phiên, xuất CSV)

## 2. Kết quả hoàn thành tác vụ & Điểm độ dễ (SEQ `1–7`)

*Ghi chú: Toàn bộ `5/5` người hoàn thành đủ `5/5` tác vụ (`25/25 = 100%`). Giá trị trong bảng là điểm SEQ (`1`: rất khó → `7`: rất dễ).*

| Tác vụ | U1 | U2 | U3 | U4 | U5 | Tỉ lệ xong | TB SEQ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| T1 Cài đặt & vào CLB | 6 | 5 | 7 | 6 | 6 | 5/5 (100%) | 6.0 |
| T2 Điểm danh BLE | 7 | 6 | 5 | 7 | 7 | 5/5 (100%) | 6.4 |
| T3 Dự phòng QR | 7 | 5 | 7 | 7 | 7 | 5/5 (100%) | 6.6 |
| T4 Lịch sử & Cá nhân | 7 | 7 | 7 | 7 | 7 | 5/5 (100%) | 7.0 |
| T5 BTC (Mở/Thủ công/CSV) | 7 | 7 | 7 | 7 | 7 | 5/5 (100%) | 7.0 |
| **Trung bình chung** | **6.8** | **6.0** | **6.6** | **6.8** | **6.8** | **25/25 (100%)** | **6.6 / 7** |

## 3. Khảo sát Likert (`1–5`)

*Thang điểm: `1` (Rất không đồng ý) → `5` (Rất đồng ý).*

| Tiêu chí | U1 | U2 | U3 | U4 | U5 | Trung bình |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| (a) Cài đặt & bắt đầu sử dụng dễ dàng | 5 | 3 | 5 | 5 | 5 | **4.6 / 5** |
| (b) Giao diện & thông báo trạng thái dễ hiểu | 5 | 5 | 5 | 3 | 3 | **4.2 / 5** |
| (c) Độ tin cậy khi điểm danh BLE/QR | 5 | 5 | 5 | 5 | 5 | **5.0 / 5** |
| (d) Hữu ích hơn giấy / Google Form | 5 | 5 | 5 | 5 | 5 | **5.0 / 5** |
| (e) Hài lòng chung & sẵn lòng dùng tiếp | 5 | 5 | 5 | 5 | 5 | **5.0 / 5** |

## 4. Phản hồi định tính ẩn danh (`U1`–`U5`)

| Mã | Nhận xét gốc (đã ẩn danh) | Hướng xử lý tiếp theo |
| :---: | :--- | :--- |
| **U1** | Không thấy chỗ khó dùng; chỉ cần bấm 3 nút là tạo được phiên (bỏ qua bước đặt tên). | Giữ luồng tạo phiên nhanh làm điểm mạnh. |
| **U2** | Lúc đăng ký tốn khoảng 5 giây kể từ khi bấm nút Đăng ký. | Bổ sung thông báo trạng thái đang tạo tài khoản/hồ sơ rõ hơn. |
| **U3** | Chưa bật Bluetooth phải tự mở Cài đặt khá phiền; muốn có popup nhấn 1 cái mở Bluetooth luôn. | Tích hợp intent `ACTION_REQUEST_ENABLE` để bật Bluetooth 1 chạm. |
| **U4** | Khi chưa có buổi điểm danh nào, màn hình hầu như trống chỉ có nút *Rời CLB* to màu đỏ, suýt bấm nhầm. | Hạ mức nổi bật của nút *Rời CLB*, đưa vào menu phụ kèm hộp thoại xác nhận. |
| **U5** | Tab *Cá nhân* hiển thị nhiều mục kỹ thuật khó hiểu như `BLE lab test`, `Sentry`, `URL DB`. | Ẩn nhóm công cụ chẩn đoán vào chế độ nhà phát triển mặc định đóng. |

## 5. Dữ liệu giám sát Sentry (`ble-check-in@1.0.0`, 14 ngày gần nhất)

Ghi nhận từ project `ho-chi-minh-city-university-e5/ble-check-in-mobile` đến `25/12/2026 22:24 (UTC+7)`. Cấu hình `sendDefaultPii: false`, chỉ gắn Firebase UID ẩn danh.

- **Tổng sự kiện:** `26` events (`25` events từ APK `v1.0.0` + `1` event kiểm thử setup qua `sentry-cli`)
- **Crash-Free Rate:** `100.0%` (`0` crash)

| Mã Issue | Mức | Sự kiện / Thông điệp | Events / Users | Lần cuối (UTC+7) |
| :--- | :---: | :--- | :---: | :---: |
| `BLE-CHECK-IN-MOBILE-6` | `info` | `checkin_ble_started` | 6 / 4 | 25/12 22:23 |
| `BLE-CHECK-IN-MOBILE-7` | `info` | `checkin_ble_nosignal` | 6 / 4 | 25/12 22:24 |
| `BLE-CHECK-IN-MOBILE-4` | `info` | `session_opened` | 5 / 3 | 25/12 22:17 |
| `BLE-CHECK-IN-MOBILE-5` | `info` | `session_closed` | 2 / 1 | 25/12 21:44 |
| `BLE-CHECK-IN-MOBILE-3` | `warning` | `POST /api/v1/sessions (network_error)` | 2 / 2 | 25/12 22:17 |
| `BLE-CHECK-IN-MOBILE-8` | `info` | `offline_checkin_queued` | 1 / 1 | 25/12 22:20 |
| `BLE-CHECK-IN-MOBILE-9` | `info` | `checkin_qr_success` | 1 / 1 | 25/12 22:20 |
| `BLE-CHECK-IN-MOBILE-A` | `info` | `offline_queue_flushed` | 1 / 1 | 25/12 22:20 |
| `BLE-CHECK-IN-MOBILE-2` | `info` | `sentry_manual_ping` | 1 / 1 | 25/12 18:16 |
| `BLE-CHECK-IN-MOBILE-1` | `error` | `BLE Check-in Mobile verification error (Sentry setup test)` | 1 / 0 | 24/12 22:46 |

## 6. Ảnh minh chứng đính kèm

### 6.1. Cài đặt APK trên thiết bị `U1`
![Minh chứng cài đặt APK v1.0.0 trên máy U1](u1_install.jpg)

### 6.2. Ảnh chụp thực tế từ APK `v1.0.0` (Dark Mode, font `Be Vietnam Pro`)
| Trang chủ (`BubbleTabBar`) | Quét BLE & QR dự phòng | Biên lai xác nhận có mặt |
| :---: | :---: | :---: |
| ![Trang chủ APK v1.0.0](apk_home.jpg) | ![Quét BLE và QR dự phòng](apk_live_ble_qr.jpg) | ![Biên lai xác nhận có mặt](apk_receipt.jpg) |

### 6.3. Ảnh chụp Sentry Dashboard (`14D`, `10/10` issues)
![Sentry Issues Dashboard 14D](sentry_issues_14d.png)

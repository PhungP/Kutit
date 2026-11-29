# KutitPlay cho Samsung S95B — trình phát nhạc UPnP độc lập

TV tự làm tất cả: tìm loa UPnP/DLNA, điều khiển bằng SOAP, **tự phục vụ nhạc từ USB, máy chủ DLNA, WebDAV và ổ đám mây** (Google Drive/OneDrive, thêm bằng mã QR trên điện thoại) qua HTTP, giao diện 4 ngôn ngữ (VI/EN/中文/한국어) và hiển thị giao diện D-pad. Không có bridge, máy chủ ngoài hay thiết bị trung gian.

- Cài đặt: `INSTALL.md` · **Tự ký và cài lên TV của bạn:** `BUILD_YOURSELF.md` · Sử dụng: `USER_GUIDE.md` · Ghi chú phát hành: `RELEASE_NOTES.md`
- Trạng thái từng tính năng (đã kiểm trên TV / chỉ test / chưa làm): `FEATURE_IMPLEMENTATION_STATUS.md` · Đám mây (Google Drive/OneDrive): `CLOUD_SETUP.md`
- Giới hạn: `KNOWN_LIMITATIONS.md` · Bảo mật: `SECURITY.md` · Hiệu năng: `PERFORMANCE.md`
- Tương thích loa: `COMPAT_JBL_L75ms.md` (Yamaha WXC-50 **chưa thử**) · Ma trận nền tảng: `CAPABILITY_MATRIX.md`
- Kiến trúc: `ARCHITECTURE.md` · Báo cáo khả thi: `PHASE1_FEASIBILITY_REPORT.md` · Kiểm thử: `TEST_REPORT.md`
- Số đo chi tiết từng giai đoạn: `PHASE4_STATUS.md`, `PHASE5_STATUS.md`, `PHASE6_STATUS.md`, `PHASE8_STATUS.md` · Lộ trình: `ROADMAP.md`

Mã nguồn: `app/` (giao diện + `service/`), `src/core/` (lõi dùng chung), `test/` (229 test), `scripts/build-release.sh`, gói: `release/`. Các thư mục `poc/`, `playtest/`, `server/`, `ipprobe/`, `svcpoc/` là bản thử nghiệm kỹ thuật theo thời gian, **không** nằm trong gói phát hành.

**Trạng thái trung thực:** đã nghe được trên JBL L75ms (MP3, FLAC 16/44.1, 24/44.1, 24/192, DSD64) do người dùng xác nhận; chưa thử Yamaha WXC-50.

## Tác giả
**KutitPlay** — Developed by **Phan Kim Phụng** · GitHub: https://github.com/PhungP/Kutit
© 2026 Phan Kim Phụng. All rights reserved.

Ghi chú tên: các bản 1.1.x–1.3.x dùng tên làm việc *SamPlayer*; từ bản này tên ứng dụng là **KutitPlay**. Mã định danh gói (`GrapePlay1`) và các khóa lưu `g2p.*` được giữ nguyên để cài đè không mất dữ liệu.

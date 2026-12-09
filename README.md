# KutitPlay

Trình phát nhạc qua mạng cho **Samsung TV S95B (Tizen 6.5)**: giao diện web (Chromium 85) + dịch vụ nền Node 12.16.3. Phát **tệp gốc, không chuyển mã** tới ba đích: loa **UPnP/DLNA**, loa **Google Cast**, và **loa của chính TV**. Nguồn nhạc: USB, máy chủ DLNA, WebDAV, Google Drive, OneDrive.

- Phiên bản hiện hành: **2.1.4** (`app/config.xml`). Giấy phép: xem `LICENSE` (bảo lưu mọi quyền).
- Tự dựng gói chưa ký và cài lên TV: `docs/BUILD_YOURSELF.md`. Gói chưa ký có trong trang Releases.
- Trạng thái trung thực của từng tính năng (đã kiểm trên TV thật / chỉ test / chưa kiểm): `docs/FEATURE_IMPLEMENTATION_STATUS.md`, giới hạn: `docs/KNOWN_LIMITATIONS.md`, bảo mật: `docs/SECURITY.md`, kiểm toán mới nhất: `docs/AUDIT_2.1.0.md`.
- Kiểm thử: `node --test test/` (Node 26 trên máy phát triển; **chưa chạy trên Node 12 thật**, xem `docs/NODE12_TESTING.md`), `node scripts/check-syntax.js` (cú pháp Node 12 / Chromium 85).
- Mã nguồn: `app/` (giao diện + `service/`), `src/core/` (lõi dùng chung, sao chép vào `app/core/` khi dựng), `test/`, `scripts/`.
- Không có khẳng định "bit-perfect": ứng dụng gửi nguyên byte tệp; loa có thể tự hạ mẫu.

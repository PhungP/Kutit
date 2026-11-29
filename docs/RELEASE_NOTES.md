# Ghi chú phát hành

## KutitPlay 1.6.1 (bản dựng hiện tại; chưa phát hành chính thức, chưa commit/tag)
- **Từ 1.0.0:** đổi tên KutitPlay + nhận diện; DLNA và WebDAV; hàng đợi/danh sách phát/yêu thích/lịch sử/danh sách thông minh; lời bài hát; hiển thị codec; cài đặt theo nhóm, nhật ký lỗi, kiểm cập nhật; **giao diện EN/中文/한국어**; **Google Drive/OneDrive qua mã QR**; **chỉ mục IndexedDB** (≈64 MB); **sao lưu/khôi phục qua điện thoại**; bìa album DLNA và thư mục dạng lưới.
- Ảnh bìa nhúng ở Đang phát; hàng đợi và vị trí được lưu; chống lưu ảnh OLED.
- Đã xác nhận trên TV: USB/DLNA, điều khiển phát, loa, hàng đợi/danh sách, giao diện, codec, nhật ký/Giới thiệu. **Chưa xác nhận:** đám mây (tài khoản thật), WebDAV (NAS thật), IndexedDB/sao lưu/bìa thư mục (1.6.x vừa cài), lời bài hát và vài định dạng (không có tệp). Chi tiết từng mục: `FEATURE_IMPLEMENTATION_STATUS.md`; thay đổi: `../CHANGELOG.md`.

---

# GRAPE2Play 1.0.0 (Samsung S95B) — bản đã đóng gói trước khi đổi tên

## Có gì
- Ứng dụng độc lập chạy trên TV: **TV tự** tìm loa (SSDP), điều khiển (SOAP), phục vụ nhạc từ USB qua HTTP và hiển thị giao diện D-pad. Không dùng bridge hay thiết bị trung gian.
- Thư viện từ USB (bài hát, nghệ sĩ, album, thể loại, yêu thích, gần đây, tìm kiếm, playlist) và phát **tệp gốc** (không chuyển mã): MP3, FLAC (16–24 bit tới 192 kHz), DSD64 (DSF).
- Service nền Node: giữ phiên phát khi bấm Home, tự phục hồi khi loa ngắt luồng, tự chuyển bài, tự tìm lại loa khi đổi cổng.
- Nhận diện loa theo UDN, nhận diện ổ USB theo volume id; xác minh 6 mức, mức *playback* chỉ do người dùng xác nhận.

## Đã kiểm
JBL L75ms (người dùng xác nhận nghe): MP3, FLAC 16/44.1, 24/44.1, 24/192, DSD64. 105 test tự động. Chi tiết: `TEST_REPORT.md`.

## Chưa có / biết trước
Yamaha WXC-50 chưa thử; ảnh bìa chưa hiển thị; M4A/ALAC/WAV/DSD128 chưa kiểm; nhạc dừng khi TV standby; xem `KNOWN_LIMITATIONS.md`.

## Gói
`release/GRAPE2Play-1.0.0.wgt` (SHA-256 kèm theo). Ký bằng chứng chỉ phân phối gắn DUID của TV đã khai báo. Cài đặt: `INSTALL.md`.

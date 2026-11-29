# Ma trận năng lực nền tảng cho các tính năng nâng cấp (Phase 0)

Số đo thật về nền tảng nằm ở `CAPABILITY_MATRIX.md` (S95B, Tizen 6.5, Node 12.16.3 trong service, Chromium 85). Tài liệu này đánh giá **các tính năng mới** theo yêu cầu. Nhãn: ✅ đã đo trên S95B · 🔎 cần nghiên cứu/đo · ⚠ hạn chế đã biết · ⛔ ngoài phạm vi/không khả thi · ⏸ hoãn (ngoài phạm vi đợt này).

| Năng lực | Đánh giá | Căn cứ / việc cần làm |
|---|---|---|
| Ảnh bìa nhúng | ✅ mã (chưa đo TV) | `/api/cover` + test Node; cần đo thời gian/RAM khi hiện hàng trăm bìa; có thể cần thu nhỏ (Node 12 không có thư viện ảnh → 🔎 giải mã/thu nhỏ trong UI bằng `<canvas>`) |
| Ảnh bìa thư mục (`cover.jpg`…) | 🔎 | Node `fs` đọc được; cần mở rộng scanner |
| Bộ nhớ đệm bìa | 🔎 | Quyết định nơi lưu (tệp trong service vs IndexedDB); chưa đo dung lượng ghi được |
| Lưu chỉ mục lớn / nguyên tử / sao lưu | 🔎 | `localStorage` ~4,5 MB đã chạm; thử `fs` trong service (ghi tệp + rename) và IndexedDB |
| Duyệt DLNA/UPnP server | 🔎 | Lõi SOAP/XML đã có; cần Browse + DIDL parser; phát URL của server khác cho loa |
| SMB | 🔎 / có thể ⛔ | Node 12 không có SMB sẵn; cần tự cài giao thức qua `net` (lớn, rủi ro) |
| WebDAV, HTTP audio | 🔎 | Dùng `http` của Node; cần proxy qua service để loa lấy được hoặc đưa URL trực tiếp |
| Google Drive / OneDrive | 🔎 | OAuth device flow khả thi lý thuyết; cần mạng ra Internet và kiểm quyền; ưu tiên thấp |
| Internet radio / URL stream | 🔎 | Phát URL trực tiếp qua `SetAVTransportURI`; loa phải hỗ trợ codec/ICY — **chưa thử** |
| Tag M4A/ALAC/OGG/Opus/DFF | 🔎 | Bổ sung `tags.js`; nghe trên JBL chưa thử |
| Gapless (`SetNextAVTransportURI`) | 🔎 | Phụ thuộc loa; JBL chưa thử |
| DSD native / DoP / PCM | ✅ DSD64 native đã nghe; chuyển đổi ⛔ | Không chuyển mã (giữ byte gốc). DoP/PCM chỉ là nghiên cứu, không làm |
| Lời bài hát (LRC/nhúng) | ✅ khả thi | Chỉ đọc tệp; hiển thị là việc UI |
| Phổ/visualization | ⛔ mặc định | TV không giải mã mẫu âm thanh thật; không hiển thị giả. Không làm trừ khi có nguồn dữ liệu thật |
| Cập nhật OTA | 🔎 / ⚠ | Cần chứng chỉ ký; app không có quyền tự cài WGT (đã đo `application.launch`, chưa thử cài) → hướng: kiểm phiên bản + tải + SHA-256 + hướng dẫn cài |
| Nhật ký/chẩn đoán | ✅ | Service đã có `logbuf` và `/api/log`; cần giao diện xem/xóa |
| Thay đổi ID gói/khóa lưu | ⚠ | Đổi `GrapePlay1` hoặc `g2p.*` có thể làm app cài riêng và mất dữ liệu → **giữ nguyên** (xem MASTER_UPGRADE_PLAN) |
| EQ, ReplayGain, bit-perfect | ⏸ | Ngoài phạm vi theo yêu cầu; không có mã, UI hay placeholder |

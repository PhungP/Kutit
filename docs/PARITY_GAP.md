# Khoảng cách tính năng: GRAPE2Play Android → GRAPE2Play cho Samsung S95B

Nguồn đối chiếu: README, ghi chú phát hành (0.2–0.8.x và 3.0.x), `BITPERFECT.md`, `DEVICE_REGISTRY.md` của repo Android `PhungP/GRAPE2Play` — **đã đọc phần lớn nhưng không phải toàn bộ** (README 522 dòng, tôi đọc từ dòng 60 trở đi và đầu các tài liệu khác; liệt kê dưới đây có thể thiếu mục).

## Ràng buộc kiến trúc quyết định phạm vi "tương đương"
Bản Android tự **giải mã và xử lý** âm thanh (ExoPlayer, giải mã FLAC phần mềm, DSD→PCM, EQ 10 băng, cân bằng, preamp, phổ tần). Bản TV **không giải mã gì**: nó gửi **byte gốc** tới loa UPnP và loa tự giải mã (đây là lý do byte-integrity chứng minh được). Hệ quả:
- **Không thể có** (nếu giữ nguyên "gửi tệp gốc"): EQ/cân bằng/preamp, ReplayGain, gapless do TV xử lý, chọn đầu ra quang/analog/HDMI của TV, chuyển DSD→PCM/DoP trên TV. Những thứ này chỉ làm được bằng cách **chuyển mã trên TV** (phá mục tiêu bit-perfect, tốn CPU armv7, chưa kiểm khả năng) — cần quyết định sản phẩm riêng, không mặc định.
- **Làm được vì chỉ cần đọc tệp/hiển thị:** ảnh bìa, sắp xếp/duyệt thư mục, hàng đợi lưu lại, quản lý playlist, giao diện/chủ đề/bố cục, đa ngôn ngữ, phổ tần *nếu* giải mã tệp trong service (nặng, chưa kiểm).

## Bảng đối chiếu
Cột TV: ✅ có và đã kiểm · 🟡 có một phần/chưa kiểm phần cứng · ❌ chưa có · ⛔ xung đột kiến trúc.

| Nhóm | Tính năng Android | TV 1.0.0 | Ghi chú / khả năng trên Tizen |
|---|---|---|---|
| Nguồn nhạc | USB/bộ nhớ trong | ✅ USB (bộ nhớ trong 🟡) | |
| | SMB/WebDAV/NAS | ❌ | Tizen web không có SMB; service Node có `net` nhưng cần thư viện giao thức tự viết; ưu tiên thấp |
| | Google Drive/OneDrive | ❌ | Cần OAuth device-flow + tải về qua service; có thể nhưng lớn |
| | Duyệt máy chủ DLNA | ❌ | Có thể làm trong service (SOAP Browse) — lõi UPnP đã có |
| Định dạng | MP3, FLAC, DSD (DSF), WAV | ✅ (WAV nhạc thật 🟡) | Loa quyết định codec; thẻ M4A/ALAC/OGG/DFF chưa đọc |
| | Giải mã FLAC phần mềm/CRC, DSD→PCM, DoP | ⛔ | Xem ràng buộc |
| Phát | Play/Pause/Seek/Stop/Next/Prev | ✅/🟡 | Prev/Repeat/Shuffle/Âm lượng/Tắt tiếng mới có unit test (cần kiểm TV) |
| | Hàng đợi lưu lại qua lần mở app | ❌ | Dễ: lưu hàng đợi + vị trí (service giữ phiên, UI lưu) |
| | Gapless, ReplayGain | ❌ (Android cũng "chưa có") | Gapless cần đặt URI kế tiếp (`SetNextAVTransportURI`) — loa phải hỗ trợ, chưa biết |
| | EQ 10 băng, cân bằng, preamp | ⛔ | Xem ràng buộc |
| | Nhãn tín hiệu/BIT-PERFECT, cảnh báo méo | 🟡 | Có thể hiển thị "byte gốc, không chuyển mã" + định dạng; **không** tuyên bố bit-perfect tới DAC |
| Thư viện | Album/Nghệ sĩ/Thể loại/Bài hát/Yêu thích/Gần đây/Playlist/Tìm | ✅/🟡 | Kiểm bằng phím mô phỏng; giao diện còn dạng danh sách văn bản |
| | **Lưới album có ảnh bìa**, ảnh bìa nhúng/thư mục | ❌ | Vị trí ảnh nhúng đã lưu; cần đọc byte ảnh qua service, cache; **mục UI/UX lớn nhất** |
| | Thư mục dạng ô, ẩn/hiện nguồn | ❌ | |
| | Sửa thẻ, nhận diện nhạc (AudD), ảnh bìa AI | ❌ | Ưu tiên thấp |
| Thiết bị | Quét UPnP + Cast, nhiều đầu ra | 🟡 UPnP (JBL); Cast ❌ | Cast không có API trên Tizen; thêm loa khác cần hồ sơ tương thích và thử |
| | Danh mục 91 thiết bị + xác minh 4 mức | 🟡 | TV có 6 mức xác minh/loa; chưa có danh mục dựng sẵn; Yamaha **chưa thử** |
| Giao diện | 6 chủ đề, nhiều bố cục Đang phát, 4K, chống lưu ảnh OLED | ❌ | 1 chủ đề; 1920×1080 cố định; **chống lưu ảnh OLED rất đáng làm trên QD-OLED S95B** |
| | Tiếng Việt/English | 🟡 chỉ tiếng Việt | Cần tách chuỗi |
| | Nhập chữ có dấu | ❌ | Bàn phím ảo chưa có dấu |
| Hệ thống | Chạy ngầm | ✅ (service) | Khác bản chất: nhạc nhờ service, ngắt vài giây khi Home; **standby thì dừng** |
| | Trang chủ TV (hàng "Yêu thích/Gần đây") | ❌ | Smart Hub Preview có tài liệu; cần kiểm trên Tizen 6.5 |
| | Điều khiển từ điện thoại (PIN) | ❌ | **Xung đột mục tiêu** (không dùng điện thoại cho phát nhạc cốt lõi) — chỉ nên là tùy chọn |
| | Tự cập nhật từ GitHub | ❌ | Tizen cài qua chứng chỉ; không có đường tương đương |
| | Phổ tần (spectrogram) | ❌ | Cần giải mã toàn tệp (nặng) |

## Đề xuất thứ tự cho mốc "UI/UX + tính năng"
**0. Trả nợ kiểm chứng (1 buổi, trên TV thật):** Previous/Repeat/Shuffle/Âm lượng/Tắt tiếng bằng remote với bản 1.0.0; tắt/bật JBL với phiên trong service; USB cắm lại không mở lại app. (Xem `CHECKPOINT_2026-11-28.md` §2.)
**1. Nền cho giao diện mới:** đọc và cache **ảnh bìa** qua service (vị trí nhúng đã có), chuỗi i18n, hệ thống chủ đề (token màu), hàng đợi lưu lại, chống lưu ảnh OLED.
**2. Thiết kế lại giao diện:** lưới album có ảnh bìa, màn Đang phát (bìa lớn, nhãn định dạng/tín hiệu trung thực), duyệt thư mục, điều hướng D-pad nhất quán, phím media remote.
**3. Mở rộng:** duyệt DLNA, WAV/M4A/ALAC thẻ + thử trên loa, gapless nếu loa hỗ trợ, hồ sơ loa thứ hai (cần thiết bị thật, Yamaha).
**Quyết định cần chủ dự án:** có chấp nhận chuyển mã trên TV để có EQ/ReplayGain (đánh đổi bit-perfect) hay giữ "gửi byte gốc" và bỏ các tính năng đó khỏi mục tiêu tương đương?

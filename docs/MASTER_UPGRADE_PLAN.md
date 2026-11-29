# Kế hoạch nâng cấp tổng thể — KutitPlay (Phase 0, 28/11/2026)

Nguồn yêu cầu: đặc tả KutitPlay do chủ dự án cung cấp. Bản này chuyển đặc tả thành kế hoạch có thứ tự, tiêu chí xong và rủi ro. **Không commit/push/tag/release/cài lên TV nếu chưa được cho phép.**

## Quyết định đã chốt (từ đặc tả)
- Tên chính thức **KutitPlay**; bỏ nhận diện, bố cục, màu GRAPE2Play (tím) khỏi UI. GRAPE2Play Android chỉ là nguồn tham khảo tính năng/logic.
- **Ngoài phạm vi, không mã/UI/placeholder:** EQ, ReplayGain xử lý âm, xác minh/nhãn/chế độ bit-perfect. Ghi trong tài liệu là *Deferred — Not in current scope*.
- Không đổi đường phát (service + session + AVTransport) trừ khi có bằng chứng cần thiết.

## Định danh kỹ thuật: giữ nguyên (khuyến nghị)
| Định danh | Hiện tại | Đề xuất | Lý do |
|---|---|---|---|
| App id / package | `GrapePlay1.GRAPE2Play` / `GrapePlay1` | **Giữ** | Đổi = ứng dụng mới, bản cũ còn lại, dữ liệu `localStorage` không chuyển; chứng chỉ/ký gắn với id |
| Service id | `GrapePlay1.media` | Giữ | Như trên; `was_kill` và quy trình cập nhật dựa vào đây |
| Khóa lưu `g2p.*` | giữ | Giữ, thêm khóa mới có phiên bản | Tránh mất thư viện/playlist/loa |
| `<name>`, `<title>`, mô tả, biểu tượng, chuỗi UI | GRAPE2Play | **Đổi thành KutitPlay** | Đây là phần người dùng thấy |
| Tên tệp gói | `GRAPE2Play-1.0.0.wgt` | `KutitPlay-<ver>.wgt` | Chỉ tên tệp; bên trong id giữ nguyên |
| Cổng/`app: 'grape2play-media'` trong `/api/status` | giữ | Giữ (nhận diện nội bộ, không hiển thị) | Controller dò service bằng chuỗi này |
Cần xác nhận trên TV rằng cài bản mới **đè** bản cũ giữ được `localStorage` (chưa kiểm; đây là việc của Phase 1, cần TV).

## Các phase
| Phase | Nội dung | Tiêu chí xong | Phụ thuộc TV thật |
|---|---|---|---|
| 0 | Khảo sát; 5 tài liệu (parity, kiến trúc, UI/UX, nền tảng, kế hoạch) | Tài liệu có bằng chứng, nêu rõ phần chưa biết | Không |
| 1 | Thương hiệu + hệ thiết kế: tên/biểu tượng/splash, token màu-chữ-focus, thành phần cơ bản, i18n, khung điều hướng | Không còn "GRAPE2Play" trong UI; test xanh; không đổi `core/`/service ngoài chuỗi | Xem giao diện trên TV |
| 2 | Điều hướng Home/Library/Playlists/Sources/Speakers/Settings, nhớ vị trí/focus | Chuyển trang giữ trạng thái; phát không gián đoạn | Có |
| 3 | Đang phát: bìa lớn, điều khiển gọn, loa, Details | Điều khiển nối logic thật; bìa không chặn phát | Có |
| 4 | Thư viện: lưới bìa, album/nghệ sĩ/thư mục/bài, tìm (không dấu), sắp xếp/lọc, bộ nhớ đệm bìa | Cuộn mượt với bộ test lớn; RAM có đo | Có |
| 5 | Hàng đợi (sửa/sắp xếp/phát kế), playlist, yêu thích, lịch sử | Bền qua khởi động lại | Một phần |
| 6 | Loa: 6 mức trạng thái, Details, chẩn đoán, loa mặc định | Trạng thái phản ánh dữ liệu thật | Có (JBL) |
| 7 | Nguồn: DLNA → (SMB/WebDAV nếu khả thi) → cloud | Mỗi nguồn: nghiên cứu → adapter → test; không làm nếu không khả thi | Có |
| 8 | Thông tin âm thanh, thẻ M4A/ALAC/OGG/Opus/DFF, nghiên cứu DSD | Chỉ hiển thị thông số có bằng chứng từ tệp | Nghe thử trên JBL |
| 9 | Thói quen nghe, smart playlist, lời bài hát; AI tùy chọn (không bắt buộc) | Cục bộ, tắt được | Không |
| 10 | Cài đặt, trình xem nhật ký, kiểm tra cập nhật (tải + SHA-256 + hướng dẫn) | Không giả định quyền tự cài | Có |
| 11 | Hiệu năng/độ tin cậy: soak, RAM, khởi động, quét lớn, hồi quy JBL | Có số đo | Có |
| 12 | Hoàn thiện tài liệu, build, báo cáo phát hành | Hồi quy JBL: MP3, FLAC 16/24/192, DSD64, WAV, nghe được | Có |

## Đã làm trước Phase 0 (cùng phiên, trong mã)
Ảnh bìa nhúng (`/api/cover` + hiển thị ở Đang phát), hàng đợi lưu lại (snapshot/restore), chống lưu ảnh OLED. 113 test đạt. Chưa kiểm trên TV.

## Rủi ro chính
1. **Không có TV trong vòng lặp của tôi**: mọi mục "đã xác minh trên phần cứng" cần chủ dự án chạy. Tôi chỉ có thể nói "đạt test Node", không nói "đã kiểm trên S95B".
2. Nợ kiểm chứng Bước 0 (Previous/Repeat/Shuffle/Âm lượng/Tắt tiếng bản 1.0.0, tắt/bật JBL, cắm lại USB) vẫn mở; nên làm trước khi dựng thêm lên trên.
3. `localStorage` đầy ở ~16.000 bài; nâng cấp thư viện cần cơ chế lưu mới (đo trước).
4. Bìa gốc có thể lớn (≤4 MB mỗi ảnh): hiển thị hàng trăm bìa trên Chromium 85/armv7 chưa đo → cần thu nhỏ và giới hạn song song.
5. SMB/Cloud có thể không khả thi; sẽ dừng ở bước nghiên cứu nếu vậy (theo đặc tả).
6. Chỉ có một loa thử (JBL); "không hardcode JBL" cần hồ sơ tương thích dạng dữ liệu, kiểm bằng loa thứ hai khi có.

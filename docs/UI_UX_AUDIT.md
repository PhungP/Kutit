# Kiểm toán UI/UX hiện tại (Phase 0)

Phương pháp: đọc `screens.js`, `libui.js`, `main.js`, `ui.css`; **chưa** chụp màn hình trên TV (không chụp được qua giao thức debug — xem KNOWN_LIMITATIONS). Mọi nhận xét về hình thức dựa trên mã, không phải ảnh.

| Hạng mục | Hiện trạng | Vấn đề so với yêu cầu KutitPlay | Hướng xử lý |
|---|---|---|---|
| Nhận diện | Tên/tiêu đề/logo chữ "GRAPE2Play", màu tím `#8b5cf6` | Phải thành KutitPlay, bỏ nhận diện cũ | Phase 1 |
| Điều hướng | Thanh trái 4 mục: Đang phát, Thư viện, Loa, Cài đặt; Thư viện có 9 tab con | Thiếu Home, Playlists, Sources độc lập; 9 tab quá nhiều cấp | Home / Library / Playlists / Sources / Speakers / Settings; gộp tab thành bộ lọc |
| Đang phát | Ô bìa 480 px + chữ cái đầu khi không có ảnh; 2 hàng nút chữ (Trước, −10s, Phát, +10s, Dừng, Sau; Lặp, Ngẫu nhiên, Âm −/+, Tắt tiếng) | Quá nhiều nút cùng cấp; Play không nổi bật; chữ cái làm bìa | Bìa lớn + 1 hàng điều khiển; Yêu thích/Hàng đợi/Âm lượng gọn; fallback bìa đẹp (đồ họa, không chữ cái) |
| Thư viện | Danh sách văn bản có cửa sổ trượt | Không lưới bìa; không nhớ vị trí cuộn | Lưới + danh sách, lưu vị trí |
| Loa | Danh sách thẻ + mở hộp thoại | Một trạng thái; chi tiết kỹ thuật lộ ra | Tách 6 mức trạng thái (đã có dữ liệu `verification`), Details riêng |
| Cài đặt | 4 hàng + khối "Giới hạn đã biết" dài | Không có nhóm; chuỗi dài | Nhóm General/Library/Playback/Network/Appearance/Updates/Diagnostics/About |
| Focus | viền vàng `#ffd24a` 4 px + nền | Rõ nhưng thô | Focus tinh tế, nhất quán |
| Nhập chữ | Bàn phím ảo, không dấu tiếng Việt | Tìm có dấu/đổi tên | Bàn phím có dấu (Phase 4/10) |
| Kích thước | Cứng 1920×1080 (`html,body{width:1920px}`) | 4K, vùng an toàn | Đơn vị tương đối/`vw`, kiểm 4K (thực tế TV có thể đã scale 1080p→4K; **chưa đo**) |
| Chuỗi | Tiếng Việt viết thẳng trong mã | Đa ngôn ngữ | Tách chuỗi (i18n) |
| OLED | (mới) dịch hình, giảm sáng, màn hình chờ | — | Giữ |
| Hoạt hình | Không | Phù hợp (nhẹ) | Chỉ chuyển nhẹ |

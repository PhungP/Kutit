# Luxury Hybrid Cinema 2.0 (2.6.0)

Trạng thái kiểm chứng: **NODE TESTED** + **BROWSER PREVIEW** (Microsoft Edge headless, 1920×1080, dữ liệu mẫu). Bản ký đã cài và mở trên TV. **TV VERIFIED** chỉ cho mục hết nháy (người dùng xác nhận). Mọi mục còn lại **NOT VERIFIED trên TV** (kể cả 4K).

## 1. Rà soát giao diện trước khi sửa
| Vấn đề | Mức | Đã xử lý |
|---|---|---|
| Xác nhận xóa/quên/ẩn mặc định đứng ở "Đồng ý": bấm OK nhầm là mất dữ liệu | Cao | Mọi hộp xác nhận bắt đầu ở "Hủy", nút còn lại ghi rõ hành động |
| Menu 11 mục là một cột chữ sát nhau, focus chỉ là viền mảnh | Cao | Hai cột, nút lớn, focus tô đặc vàng champagne |
| Menu ổ USB đã rút đặt focus vào mục xóa | Trung bình | Focus ở "Đóng" |
| Trang chủ tên bài dài đẩy danh sách ra ngoài màn hình | Cao | Dashboard có kích thước cố định, chữ dài bị cắt bằng dấu … |
| Trang chủ chỉ là danh sách chữ | Trung bình | Dashboard có ảnh bìa |
| Đang phát không cho biết bài kế tiếp | Thấp | Một dòng "Tiếp theo" (OK để phát) |

Ảnh trước / sau: `docs/ui-hybrid-2/before/`, `docs/ui-hybrid-2/after/` (tạo lại bằng `node scripts/ui-shots.js <thư mục>`; nhạc, ảnh bìa và loa trong ảnh là dữ liệu mẫu). Ảnh "trước" đã gồm logo mới và hộp hỏi thoát.

## 2. Hệ thiết kế (Luxury, `app/ui-luxury.css`)
- Màu: nền `#000`; bề mặt `#121214` / `#1d1c1f`; chữ ngà `#f4efe4`; chữ phụ bạc `#c6c5c8`, `#8f8e93`; vàng `#cba36b`; focus `#e6c78f`. Góc bo 10 px.
- Chữ: 400 và 700; thông số âm thanh và thời gian dùng phông monospace (`--mono`).
- Chiều sâu: chỉ gradient tuyến tính tối (thẻ chính, hộp thoại, mép trái Đang phát). Không blur, không glow, không phóng to, không thêm hoạt ảnh.
- Focus: nút tô đặc vàng, chữ đen; thẻ/hàng viền vàng 3 px.
- OLED: `app/oled.js` (xê dịch điểm ảnh, làm tối, màn chờ) giữ nguyên.

## 3. Phạm vi
- Trang chủ mới: `app/homedash.js` (chỉ skin Luxury): đang phát, thiết bị phát, số bài/album/nghệ sĩ/danh sách, 6 bài nghe gần đây, 3 bài yêu thích, thời gian nghe, truy cập nhanh USB/DLNA/WebDAV/Google Drive/OneDrive.
- Hộp thoại: đổi hành vi ở **cả hai** giao diện (thứ tự nút, focus, nhãn hành động); kiểu dáng mới chỉ ở Luxury.
- Menu trái: mục đang mở và mục đang focus khác nhau rõ; trình phát thu nhỏ có ảnh bìa và nghệ sĩ.
- Không sửa engine phát, UPnP/DLNA, Cast, nguồn nhạc, mã phím điều khiển.

## 4. Không làm / giới hạn
- Không thêm phổ tần trên trang Đang phát: TV không có tín hiệu âm thanh của loa để vẽ phổ thật.
- Yêu thích chỉ có bài hát (app chưa có yêu thích album).
- Trang chủ Luxury không còn danh sách "Nghe nhiều" (vẫn có ở Danh sách thông minh và Thói quen).
- Không ghi nhãn "bit-perfect".

## 5. Kiểm thử và tương thích
- `node --test test/`: 416 đạt (một lần chạy có test hồi phục JBL, phụ thuộc thời gian, không đạt; chạy lại 3 lần đều đạt).
- `node scripts/check-syntax.js`: đạt. Dịch vụ nền Node 12 không đổi.
- `scripts/ui-shots.js`: mọi nút nằm trong 1920×1080 (kể cả tên rất dài, thư viện trống); mọi nút ở Trang chủ, Đang phát, Cài đặt và menu 11 mục tới được bằng phím mũi tên; Back/OK ở hộp thoát đúng.
- CSS mới dùng grid, flex `gap`, `-webkit-line-clamp`, `linear-gradient`: đều có từ trước Chromium 85; chưa có xác nhận trên TV cho từng phần.

## 6. Sửa sau lần cài đầu
- Bỏ hiệu ứng chuyển màu 120 ms của khung chọn (hết nháy: TV VERIFIED); khi dùng chuột không bôi đen chữ.
- Giao diện Gốc: menu dài hai cột, trang album 5 bài mỗi trang, khoảng cách giữa các khối, tên dài ở Trang chủ, màn Thói quen, nút trang UPnP trống.

## 7. Cần kiểm tra trên TV
Trang chủ (đủ màn hình, không cắt); đi hết các thẻ bằng điều khiển; Back → hộp thoát → Hủy / Thoát; một hộp xóa; Đang phát với tên bài dài; màu và dải gradient trên OLED; giao diện tiếng Anh.

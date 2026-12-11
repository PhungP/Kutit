# Google Drive / OneDrive trong KutitPlay (1.5.0)

**Trạng thái kiểm thử (nói thẳng):** toàn bộ luồng đăng nhập, quét, làm mới token và phát được kiểm bằng máy chủ giả (Microsoft/Google/Graph/Drive giả) trong `test/cloud.test.js`, và mã QR được giải mã thật bằng bộ giải mã của macOS. **Chưa thử với tài khoản Google/Microsoft thật, chưa thử trên TV.** Hãy coi đây là tính năng mới chưa được xác nhận trên phần cứng.

## Cách hoạt động
1. **Nguồn → Thêm nguồn mạng → Google Drive (mã QR)** hoặc **OneDrive (mã QR)**. TV hiện mã QR + địa chỉ chữ.
2. Dùng điện thoại (cùng Wi-Fi) quét mã. Trang hướng dẫn do **chính TV phục vụ** (cổng của dịch vụ nền, http, chỉ mạng LAN, mã dùng một lần, hết hạn sau 15 phút) bằng 2 ngôn ngữ (VI/EN), kèm từng bước tạo khóa API.
3. Người dùng **tự tạo ứng dụng API của chính mình** (KutitPlay không có khóa của nhà phát triển, và không chuyển dữ liệu qua máy chủ nào của nhà phát triển):
   - **OneDrive:** đăng ký ứng dụng trong Microsoft Entra (tài khoản cá nhân + tổ chức), bật *Allow public client flows*, quyền `Files.Read.All` (cần để đọc thư mục được chia sẻ). Dán **Client ID**. Đăng nhập bằng *device code*: nhập mã hiện trên điện thoại/TV tại `microsoft.com/devicelogin`.
   - **Google Drive:** tạo dự án, bật *Google Drive API*, màn hình đồng ý OAuth (thêm tài khoản mình vào *Test users*), tạo *OAuth client ID* loại **Desktop app**. Dán **Client ID** + **Client secret**. Google không có device flow cho phạm vi Drive, nên: đăng nhập trên điện thoại → trình duyệt báo không mở được `http://127.0.0.1:1/?code=…` (bình thường) → **sao chép toàn bộ địa chỉ đó dán vào trang**.
4. TV nhận refresh token, thêm nguồn và quét (chỉ đọc phần đầu tệp để lấy thẻ nhạc). Phát: dịch vụ nền của TV thêm `Authorization: Bearer` mới và truyền **nguyên byte gốc** tới loa (không chuyển mã).

## Quyền và dữ liệu
- **Thư mục được chia sẻ:** mỗi nguồn có thư mục "Được chia sẻ với tôi" ở gốc. Với OneDrive, nếu đã thêm nguồn trước đây, hãy thêm quyền `Files.Read.All` cho ứng dụng trong Entra rồi đăng nhập lại.
- Quyền chỉ-đọc (`Files.Read.All`, `drive.readonly`). KutitPlay không ghi/xóa gì trên đám mây.
- Refresh token và client secret lưu **văn bản thường** trong bộ nhớ riêng của ứng dụng trên TV (như mật khẩu WebDAV; Tizen không có kho khóa). Access token chỉ ở RAM của dịch vụ nền. Không ghi vào nhật ký (nhật ký có che Bearer/token).
- Client ID/secret nhập trên điện thoại đi qua mạng nhà dưới dạng **http thường** tới TV. Chỉ dùng mạng nhà tin cậy.
- Xóa nguồn trong Nguồn → (tên nguồn) → Xóa: bỏ khỏi TV; để thu hồi hẳn hãy xóa ứng dụng tại trang quản lý tài khoản Google/Microsoft.

## Hạn chế đã biết
- Ứng dụng Google ở chế độ **Testing**: đăng nhập hết hạn sau **7 ngày** (cần "Đăng nhập lại (mã QR)"). Chuyển sang *In production* (không cần xác minh nếu chỉ dùng cho mình) để tránh.
- Màn hình "Google chưa xác minh ứng dụng này" là bình thường với ứng dụng tự tạo.
- Ảnh bìa nhúng của bài đám mây đọc được từ 1.7.2 (`/api/cover?cloud=`); không đọc lời bài hát cạnh tệp trên đám mây.
- Tệp trùng tên trong một thư mục được đổi thành `tên (2).đuôi` trong thư viện; tài liệu Google Docs/Sheets, lối tắt bị bỏ qua.
- Giới hạn tốc độ (HTTP 429) của Google/Microsoft có thể làm quét một thư viện lớn bị lỗi từng phần; quét lại sẽ tiếp tục (bài chưa đổi được bỏ qua).
- Giới hạn bài mạng: xem KNOWN_LIMITATIONS (IndexedDB nâng trần, chưa đo trên TV).
- Dịch vụ nền hiện là bản 9 (đã đi kèm); nếu TV vẫn chạy dịch vụ cũ, ứng dụng nhắc thoát hẳn rồi mở lại.

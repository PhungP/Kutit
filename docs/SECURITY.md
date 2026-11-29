# Mô hình bảo mật mạng

- **Hai cổng, hai vai trò** trên cùng service (cổng đầu tiên rảnh trong 8890–8899):
  - `/api/*` (điều khiển phiên phát, cấp token): **chỉ nhận kết nối loopback** (127.0.0.1/::1). Máy khác trong LAN gọi bị từ chối `403 loopback only` (đã kiểm từ Mac trên TV thật, cả `GET /api/session` lẫn `POST /api/session/cmd`).
  - `/m/<token>.<ext>` (nhạc cho loa): cần **token ngẫu nhiên 12 byte** và peer cùng /24 với một địa chỉ IPv4 của TV. Chỉ GET/HEAD; mọi phương thức khác 405.
- **Token**: tạo mỗi lần bắt đầu/phục hồi một bài; thu hồi khi dừng hoặc sang bài; hết hạn sau 6 giờ; tối đa 64 token.
- **Đường dẫn**: tệp được xác định bằng (volume id, đường dẫn tương đối); từ chối `..`, đường dẫn tuyệt đối, ký tự NUL, symlink thoát khỏi ổ (đã test); không có liệt kê thư mục qua mạng.
- **Giới hạn**: thân yêu cầu API ≤ 8 KB, header ≤ 10 s, socket rảnh 10 phút tự đóng; Worker dự phòng: ≤ 8 kết nối, request ≤ 8 KB, timeout 5 s.
- **Log** không chứa token hay đường dẫn tệp (chỉ phần mở rộng, kích thước và kết quả).
- **Điểm chẩn đoán** (`?sha=1`) **tắt** trong bản phát hành (kiểm: truy cập trả byte âm thanh, không phải JSON).
- **Rủi ro còn lại:** máy trong LAN thấy được URL token đang phát (ví dụ qua sniff mạng) có thể tải tệp đó đến khi token bị thu hồi/hết hạn. Mô hình tin cậy là mạng gia đình. Cổng nghe mở ra LAN khi service chạy (không có cổng nào khác mở).

## Nhật ký và cập nhật (Phase 10)
- **Nhật ký chẩn đoán** (`core/applog.js`): mọi chuỗi được che (Authorization/Basic/Bearer, `user:pass@`, `token/password/key/secret=…`, JSON mật khẩu, chuỗi truy vấn) **trước khi lưu**, giới hạn 400 ký tự/mục, 400 mục trong bộ nhớ và ≤200 mục lưu trong `localStorage`. Nhật ký service (`/api/log`, `/api/session/events`) chỉ đọc được từ loopback; mật khẩu WebDAV và token không được ghi (có test).
- **Kiểm tra cập nhật** chỉ gọi `https://api.github.com/repos/<chủ>/<kho>/releases/latest` với kho do người dùng nhập (đã kiểm định dạng) và tải tệp `.wgt` do GitHub trả về (tối đa 30 MB), kiểm SHA-256 với giá trị công bố. **Không tự cài.** Không có kho mặc định; mặc định không gọi mạng ra ngoài.
- Mật khẩu WebDAV vẫn lưu văn bản thường trên TV (xem SOURCES_RESEARCH.md).

## Đám mây (1.5.0)
- Trang thiết lập cho điện thoại do dịch vụ nền của TV phục vụ qua **http** thuần, chỉ nhận máy cùng mạng /24, đường dẫn chứa token ngẫu nhiên 12 byte, dùng một lần, hết hạn sau 15 phút, tối đa 4 phiên, tối đa 6 lần dán mã Google. Client secret/Client ID đi qua LAN không mã hóa.
- Refresh token và client secret lưu văn bản thường trong localStorage của ứng dụng; access token chỉ ở RAM dịch vụ nền. API `/api/cloud/*` chỉ loopback. Proxy chỉ gửi Bearer tới `graph.microsoft.com` / `www.googleapis.com` và bỏ Authorization khi bị chuyển hướng sang máy chủ khác. Quyền chỉ-đọc.

## Tìm ảnh bìa trực tuyến (1.7.0)
- Chỉ chạy khi người dùng bấm. Gửi tới musicbrainz.org, coverartarchive.org, api.deezer.com, itunes.apple.com **chỉ** chữ trong ô tìm (và nghệ sĩ/album nếu có thẻ), qua HTTPS, từ dịch vụ nền của TV (API `/api/art/*` chỉ loopback). Không gửi tên tệp, đường dẫn, địa chỉ mạng hay mã định danh. Không tài khoản, không khóa API.
- Ảnh được trình duyệt của TV tải trực tiếp từ máy chủ ảnh; app chỉ lưu địa chỉ (đã kiểm https + danh sách máy chủ cho phép).

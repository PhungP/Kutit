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
- **Thông báo bản mới** chỉ gọi `https://api.github.com/repos/PhungP/Kutit/releases/latest` (kho đổi được, đã kiểm định dạng), tối đa 1 lần/ngày, tắt được ở Cài đặt → Cập nhật (tắt = không gọi mạng ra ngoài). Tải tệp (tối đa 30 MB) chỉ khi người dùng bấm, kiểm SHA-256 với giá trị công bố. **Không tự cài.**
- Mật khẩu WebDAV vẫn lưu văn bản thường trên TV (xem SOURCES_RESEARCH.md).

## Đám mây (1.5.0)
- Trang thiết lập cho điện thoại do dịch vụ nền của TV phục vụ qua **http** thuần, chỉ nhận máy cùng mạng /24, đường dẫn chứa token ngẫu nhiên 12 byte, dùng một lần, hết hạn sau 15 phút, tối đa 4 phiên, tối đa 6 lần dán mã Google. Client secret/Client ID đi qua LAN không mã hóa.
- Refresh token và client secret lưu văn bản thường trong localStorage của ứng dụng; access token chỉ ở RAM dịch vụ nền. API `/api/cloud/*` chỉ loopback. Proxy chỉ gửi Bearer tới `graph.microsoft.com` / `www.googleapis.com` và bỏ Authorization khi bị chuyển hướng sang máy chủ khác. Quyền chỉ-đọc.

## Tìm ảnh bìa trực tuyến (1.7.0)
- Chỉ chạy khi người dùng bấm. Gửi tới musicbrainz.org, coverartarchive.org, api.deezer.com, itunes.apple.com **chỉ** chữ trong ô tìm (và nghệ sĩ/album nếu có thẻ), qua HTTPS, từ dịch vụ nền của TV (API `/api/art/*` chỉ loopback). Không gửi tên tệp, đường dẫn, địa chỉ mạng hay mã định danh. Không tài khoản, không khóa API.
- Ảnh được trình duyệt của TV tải trực tiếp từ máy chủ ảnh; app chỉ lưu địa chỉ (đã kiểm https + danh sách máy chủ cho phép).

## Kiểm toán 1.9.0 và bản vá 1.9.1 (chi tiết: `RELEASE_AUDIT_1.9.0.md`)
Phương pháp: đọc mã + PoC chạy trên Node 26 với dịch vụ thật trên 127.0.0.1 và bí mật giả (không gọi máy chủ ngoài, **chưa chạy trên Node 12 / TV thật**).
- **Đã kiểm, đạt:** quyết định loopback chỉ dựa vào `remoteAddress` (header `Host`/`X-Forwarded-For` không có tác dụng); token 96 bit từ `crypto`; `..`, `%2e%2e`, NUL, tuyệt đối, symlink thoát ổ, thư mục anh em cùng tiền tố đều bị từ chối; Range/HEAD/tệp biến mất giữa chừng không làm sập tiến trình; bí mật giả (mật khẩu WebDAV, refresh token, client secret) **không** xuất hiện ở `/api/log`, `/api/diag`, `/api/status`, `/api/session*`, `/api/cloud/status`, URL gửi đi hay trang điện thoại (chỉ `GET /api/cloud/tokens`, loopback, có chủ đích); danh sách cho phép URL ảnh bìa chặn mọi biến thể thử (userinfo, hậu tố, IP, punycode, `http`…).
- **Đã sửa (có test hồi quy `test/security.test.js`):** (1) proxy WebDAV/DLNA và tải đám mây **theo chuyển hướng tới 127.0.0.1/localhost/link-local** (PoC lấy được `/api/cloud/tokens` và `/api/log` qua `/m/<token>`): nay bị từ chối 502 bằng `core/netguard.js`, cũng chặn https→http; thông tin đăng nhập chỉ gửi khi cùng **origin** (trước: chỉ cùng host); (2) `/api/*` kiểm `Host` (chống DNS rebinding); (3) thân JSON `null`/`[]`/`"x"`/`123` làm lỗi trong trình xử lý async của trang thiết lập đám mây (treo yêu cầu; sập tiến trình trên Node ≥ 15): nay thân không phải đối tượng thành `{}` và có `try/catch`; (4) danh sách cho phép ảnh bìa nay từ chối cổng khác mặc định.
- **Còn lại (không sửa trong đợt này, lý do ở báo cáo):** POST `/api/*` chưa bắt buộc `Content-Type: application/json` (một trang độc hại mở trong trình duyệt của chính TV vẫn có thể gửi POST `text/plain` gây tác dụng phụ; không đọc được phản hồi); chưa giới hạn số kết nối/socket chậm từ LAN (Node 12 không có `requestTimeout`); trang điện thoại chưa có CSP/`X-Frame-Options`; khôi phục sao lưu chưa kiểm tra từng trường của nguồn nhập vào (người dùng phải xác nhận khôi phục); tải sao lưu lặp lại được trong 10 phút (đã sửa chú thích sai "một lần").

## Ghi trạng thái từ trang web (K-1, chưa phát hành)
- Mọi `POST /api/*` phải có header `X-Kutit: 1`; thiếu hoặc sai giá trị trả 403. Một trang web chỉ gửi được "yêu cầu đơn giản" tới `127.0.0.1` (không đặt được header tùy biến nếu không qua preflight, mà dịch vụ không trả lời `OPTIONS`), nên không thể gọi `/api/retire`, `/api/session/*`, `/api/local/sync`, `/api/cloud/*`, `/api/backup/*`. GET không đổi. Đây là lớp chống CSRF, không phải xác thực: mã cục bộ khác trên TV vẫn gọi được.

## Loa TV (2.1.0)
- `POST /api/local/sync` chỉ nhận từ **loopback** (kiểm `Host` chống DNS rebinding), thân ≤ 2 KiB; mọi số/chuỗi nhận về được ép kiểu và giới hạn. Lệnh gửi cho giao diện chỉ là một tập cố định (nạp/phát tiếp/tạm dừng/dừng/tua/âm lượng/tắt tiếng); URL nạp bài là địa chỉ `127.0.0.1` của chính dịch vụ (mã thông báo `/m/<token>`), không phải URL tùy ý từ mạng.
- Loa TV không có địa chỉ mạng nào để tấn công: renderer `local` luôn bị ép về `127.0.0.1`.

## Google Cast (sau 1.9.1)
- **Quét:** truy vấn mDNS chỉ đi trong mạng cục bộ (multicast 224.0.0.251:5353), **không gọi ra Internet**. API `GET /api/cast/scan` là **loopback** như các API điều khiển khác (kiểm `remoteAddress` và `Host`), một lần quét dùng chung, 0,5–8 giây, lỗi chỉ trả mã chung. Nhật ký chỉ ghi số lượng, không ghi tên/địa chỉ thiết bị.
- **Phát:** `POST /api/session/play` nhận `renderer.kind='cast'` chỉ từ loopback; IP phải là IPv4 hợp lệ và **không phải loopback/link-local/không xác định** (`core/netguard.js`), cổng 1–65535. Dịch vụ làm TLS tới thiết bị đó (cổng 8009) và gửi thông điệp Cast (tải URL `/m/<token>` do chính dịch vụ cấp). Chứng chỉ tự ký của thiết bị **không được kiểm** (LAN, cùng mức tin cậy với UPnP/HTTP); một máy giả mạo trong LAN có thể nhận URL phát (như đối với loa UPnP: token hết hạn khi dừng/sau 6 giờ).
- **Dữ liệu từ mạng không tin cậy** (mDNS và CASTV2): bộ phân tích giới hạn kích thước gói (mDNS ≤ 9000 B, khung Cast ≤ 1 MiB, chuỗi ≤ 256 KiB), số bản ghi (≤ 300), độ dài tên (≤ 255), số lần theo con trỏ nén (≤ 20); khung hỏng hoặc quá lớn làm client đóng kết nối và báo lỗi mạng (không sập, không treo; đã test). Văn bản hiển thị được làm sạch (ký tự điều khiển, độ dài); tên/ID/IP không hợp lệ bị bỏ; tối đa 30 loa Cast được lưu.
- Rủi ro còn lại: một máy trong LAN có thể giả mạo một thiết bị Cast trong danh sách; nếu người dùng chọn nó, URL phát (kèm token) sẽ được gửi tới máy đó.

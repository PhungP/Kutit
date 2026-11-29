# Nguồn nhạc: nghiên cứu khả thi và kết quả triển khai (Phase 7)

Ràng buộc: TV tự làm mọi việc (không PC/NAS trung gian/điện thoại). Nền tảng đã đo: service Node 12 (`http`, `https`, `net`, `fs`, `dgram`, `crypto`), giao diện web Chromium 85 (`fetch` tới LAN không bị CORS chặn với `<access origin="*">`). **Mọi kết quả dưới đây là test Node với máy chủ giả; chưa thử với máy chủ/NAS thật trên TV.**

| Nguồn | Quyết định | Căn cứ |
|---|---|---|
| USB | Đã có | Phase trước; thêm ở Phase 7: quét không xóa bài khi thư mục/tệp đọc lỗi hoặc kết quả rỗng |
| **DLNA/UPnP MediaServer** | **Đã làm** | Lõi SOAP/XML có sẵn; Browse + DIDL thuần JS |
| **WebDAV** | **Đã làm** | HTTP thuần: PROPFIND + Range; tái dùng bộ quét USB qua bộ chuyển `fs` |
| SMB | **Không làm** | Xem bên dưới |
| Google Drive / OneDrive | **Chưa làm (nghiên cứu)** | Xem bên dưới |
| URL / radio internet | **Chưa làm (nghiên cứu)** | Xem bên dưới |

## DLNA/UPnP MediaServer
- **Khám phá:** SSDP (`MediaServer:1/2`, `ContentDirectory:1`) qua cùng worker UDP; đọc mô tả để lấy `ContentDirectory.controlURL`.
- **API:** `Browse(BrowseDirectChildren)` phân trang (100/trang, lùi về 20 nếu máy chủ từ chối), duyệt cây không đệ quy với giới hạn: 9.000 bài (dung lượng chỉ mục ≈500 B/bài), 10.000 thư mục, 12 phút, sâu 12 (bản 1.1.0–1.1.1 chặn ở 5.000 bài); bỏ container ảnh/video; một thư mục lỗi chỉ ghi lỗi và bỏ qua; chống vòng lặp bằng tập id đã thăm; hủy được.
- **Siêu dữ liệu:** từ DIDL (tiêu đề, nghệ sĩ, album, thể loại, số bài, năm, thời lượng, kích thước, bitrate, tần số, bit, kênh, MIME, ảnh bìa `albumArtURI`). Không đọc thẻ trong tệp.
- **Phát:** loa tải **thẳng từ máy chủ** (`direct`): TV không chuyển byte nên không có chuyển mã; URL được truyền nguyên vẹn vào `SetAVTransportURI`. Tua do loa và máy chủ xử lý (chưa thử).
- **Xác thực:** không (DLNA không có). **Bảo mật:** chỉ nhận URL `http(s)` hợp lệ, không có `user:pass@`; API service chỉ nhận từ loopback.
- **Độ ổn định:** cổng điều khiển có thể đổi sau khi máy chủ khởi động lại → mỗi lần quét đọc lại mô tả. Quét lại chỉ xóa bài biến mất sau lần quét **hoàn chỉnh, không lỗi, có kết quả**.
- **Giới hạn đã biết:** `ChildCount`/phân trang dựa vào `TotalMatches` máy chủ báo; máy chủ báo sai có thể bỏ sót bài. Đường dẫn bài = chuỗi tên thư mục + `#<objectID>`. Một số máy chủ chỉ phát cho đúng "thiết bị" (lọc theo IP/UA) — chưa gặp, chưa thử.

## WebDAV
- **API:** `PROPFIND` Depth 1 (listing) và Depth 0 (kích thước), `GET` có `Range` (đọc thẻ chỉ vài KB đầu/cuối). Xác thực Basic. Chấp nhận `http://` và `https://`.
- **Phát:** loa **không đăng nhập được**, nên service TV tải từ NAS bằng thông tin đăng nhập rồi phát tiếp cho loa (`/m/<token>` → proxy): chuyển nguyên byte, giữ `Range`/`HEAD`, tối đa 3 lần chuyển hướng và **bỏ thông tin đăng nhập khi chuyển sang máy chủ khác**. Lỗi: sai mật khẩu → loa nhận 403, không có tệp → 404, NAS tắt → 502.
- **Bảo mật:** mật khẩu lưu **dạng văn bản thường** trong `localStorage` riêng của ứng dụng (Tizen web không có kho khóa của hệ điều hành); không hiển thị, không ghi log, không đưa vào URL; token proxy hết hạn sau 6 giờ. HTTPS dùng kiểm tra chứng chỉ chuẩn (NAS tự ký chứng chỉ sẽ lỗi; chưa có tùy chọn bỏ qua, cố ý).
- **Giới hạn đã biết:** NAS không hỗ trợ `Range` chỉ đọc được tệp nhỏ (≤4 MB) khi quét thẻ; phát qua proxy thêm một chặng (độ trễ/CPU TV chưa đo, FLAC 24/192 chưa thử); tên có ký tự lạ được mã hóa theo từng đoạn đường dẫn nhưng chưa thử với mọi NAS.

## SMB — không làm
Node 12 trong service không có thư viện SMB; viết SMB2/3 (đàm phán dialect, NTLMv2, ký/mã hóa, đọc có lệnh) từ đầu bằng `net` là khối lượng lớn, khó kiểm thử khi không có NAS thật, và rủi ro bảo mật cao (tự cài mật mã/xác thực). Quyết định: **không triển khai trong đợt này**. Lựa chọn thực tế cho người dùng: bật DLNA hoặc WebDAV trên NAS (phần lớn NAS đều có).

## Đám mây (Google Drive, OneDrive) — chưa làm
Cần đăng ký ứng dụng OAuth (client ID), luồng "device code" (OneDrive) hoặc xác thực qua trình duyệt trung gian (Google), lưu refresh token, và hạn chế phạm vi/xác minh ứng dụng của Google (token có thể hết hạn 7 ngày nếu ứng dụng chưa xác minh — theo ghi nhận từ mã Android). Đặc tả cấm khóa API bắt buộc và cấm phụ thuộc điện thoại; luồng này khó giữ đúng cả hai. Phát cần proxy có token như WebDAV. **Hoãn**, không có mã.

## URL / radio internet — chưa làm
Phát `SetAVTransportURI` với URL luồng trực tiếp là khả thi về mặt giao thức, nhưng phụ thuộc loa có hỗ trợ ICY/luồng không biên và codec; chưa có loa nào được thử. Cần nghiên cứu trên loa thật trước khi làm.

## Việc đã thay đổi trong mã
`core/dlna.js`, `core/webdav.js`, `core/sources.js`, `app/sourceops.js`; service: `direct`/`remote` trong phiên và proxy trong `mediaserver.js`; thư viện lưu thêm `url/art/mime` cho bài mạng; bộ quét an toàn hơn; màn Nguồn có phần "Nguồn mạng". Chưa làm: ẩn/hiện nguồn, tự quét theo lịch, quét tiếp từ chỗ dở.

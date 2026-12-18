# Báo cáo kiểm thử

Tách bạch loại bằng chứng (đúng yêu cầu dự án):

| Loại | Phạm vi | Kết quả |
|---|---|---|
| **Unit test trên Node (Mac)** | `node --test test/` — 370 test (09/12/2026) | **370/370 đạt**, không test nào bị bỏ qua |
| Fixture thật chụp từ JBL | mô tả thiết bị, phản hồi SSDP, phản hồi SOAP; thẻ của MP3/FLAC thật | đạt |
| Mock/giả lập | loa UPnP giả (HTTP+SOAP thật, đồng hồ giả: drop kiểu JBL, mất mạng, đổi cổng, từ chối), hệ tệp giả, UDP giả cho SSDP | đạt |
| Kiểm thử mạng/gói tin | quét SSDP từ Mac, unicast M-SEARCH, curl tới server/API trên TV (Range, SHA-256, loopback-only) | đạt |
| **Samsung S95B thật** | UDP/TCP socket, server, thư viện USB, service, giao diện bằng phím, Home/standby/rút USB | xem `PHASE*_STATUS.md` |
| **Loa thật (JBL L75ms)** | điều khiển SOAP, phát nhạc, tua, phục hồi | có người dùng xác nhận nghe cho 5 định dạng |
| Thiết bị khác / Yamaha | — | **không thử** |

## Phạm vi unit test
SSDP (gói tin, phân tích, trùng lặp), XML, UDN, mô tả thiết bị, SOAP/fault/retry, registry và xác minh (playback chỉ qua người dùng), máy trạng thái phát, hàng đợi (lặp/ngẫu nhiên), Range, thẻ nhạc (ID3, FLAC, WAV, DSF), thư viện/playlist/lưu trữ, quét, **service**: byte SHA-256, Range, token, `..`/symlink, 20 kết nối, đọc chậm không phình RAM, client ngắt; **phiên phát**: phát/tạm dừng/tua/âm lượng, hết bài, hết hàng đợi, drop kiểu JBL, mất mạng, đổi cổng, giới hạn phục hồi; SSDP rediscover; chặn cú pháp Node ≥14 (`?.`/`??`) trong mã chạy trên TV.

## Bản ghi vật lý (tóm tắt, chi tiết trong tài liệu trạng thái)
- TV: QA65S95BAKXXV, Tizen 6.5, armv7, Ethernet. Loa: JBL L75ms (UDN `uuid:xxxxxxxx-…`). USB 35 bài (FLAC 24/44.1, 24/48, 24/192 và DSD64).
- Phát: MP3, FLAC 16/44.1, FLAC 24/44.1, FLAC 24/192, DSD64 → **người dùng xác nhận nghe được**. Pause/Resume/Seek/Stop và trạng thái do loa báo: đạt.
- Byte: SHA-256 luồng HTTP khớp tệp cho 4 định dạng USB (FLAC 24/44.1, 24/48, 24/192, DSD64) và MP3/FLAC 16/44.1 nội bộ.
- Lỗi đã tìm ra và sửa nhờ kiểm thử thật: xem mục "Lỗi tìm thấy" trong từng `PHASE*_STATUS.md` (ví dụ cổng JBL đổi sau tắt/bật, tên USB đổi, nhãn ổ đổi, `listStorages` nói dối, Worker bị đóng băng khi ẩn).
- **Chưa thực hiện:** Yamaha; soak sạch dài; nhiều lần Home liên tiếp; standby bằng service; rút USB khi đang quét; đổi mạng.

## Nghiệm thu bản 1.0.0 bằng remote thật (2026-11-28, 13:1x UTC)
Gói cài: `release/GRAPE2Play-1.0.0.wgt` (SHA-256 trong tệp `.sha256`), sau khi TV khởi động lại (dọn tiến trình cũ) và sau 4 lỗi tìm ra rồi sửa (xem `PHASE8_STATUS.md` §12).
- **Do người dùng thực hiện bằng remote:** chọn loa JBL, quét USB (35 bài), phát bài từ thư viện với hàng đợi 35 bài, bấm Home, mở lại app, chạy "Kiểm tra thiết bị".
- **Bằng chứng ghi lại (đọc từ service và registry sau đó):** nhật ký phiên của service: `play Bài Tình Ca Cho Em` → `recovering #1 (stream dropped, speaker paused at 0) at 26s` → `playback recovered` → `resumed at 26s` → `stopped by user`. Registry của JBL: `mediaDelivery` (server-log) 13:17:21Z, `playback` (user-confirmed) 13:17:37Z, `soap` 13:17:39Z. Loa ở `STOPPED` sau cùng.
- **Âm thử WAV 440 Hz (LPCM 16-bit/44.1 kHz stereo, 3 s): người dùng xác nhận trong chat là nghe thấy** (khớp thời điểm bấm "Có" trong registry). WAV dạng âm thử này đã được xác nhận; WAV nhạc thật, các thông số khác và M4A/ALAC vẫn chưa kiểm.

---

## Kiểm trên Samsung S95B — SamPlayer 1.1.0 (bắt đầu 28/11/2026)
> Ghi chú: các mục dưới đây dùng tên **SamPlayer** vì khi đó ứng dụng mang tên này; từ bản đổi tên (xem `CHANGELOG.md`) tên là **KutitPlay**.
Theo `docs/TV_TEST_CHECKLIST.md`. Mỗi dòng chỉ ghi khi người dùng báo kết quả; "Đạt" ở đây là lời báo của người dùng, không phải đo tự động.

| # | Kiểm | Kết quả | Ghi chú |
|---|---|---|---|
| 0.1 | Cài đè 1.1.0 lên 1.0.0 | **Đạt** (người dùng báo) | `tizen install` thành công sau khi khởi động lại sdb (lần đầu treo vì kết nối sdb chết). Tên trong Apps hiện **SamPlayer**. Chưa xác nhận có còn bản GRAPE2Play thứ hai hay không |
| 0.2 | Dữ liệu còn nguyên sau cài đè | **Đạt** (người dùng báo: "còn nguyên") | Cùng app id + khóa `g2p.*` được giữ nguyên nên `localStorage` còn; chưa đối chiếu từng số liệu với bản 1.0.0 |
| 6.1 | Thêm/quét máy chủ DLNA | **Đạt** (người dùng báo: tìm thấy và quét được) | Bản 1.1.0 |
| 6.2 | Phát bài DLNA lên loa | **Hỏng ở 1.1.0 → Đạt ở 1.1.1** (người dùng báo: "phát được") | Lỗi 1.1.0: kiểm tra đọc tệp của TV áp dụng nhầm cho bài mạng (đã sửa). Chưa ghi: máy chủ DLNA nào, loa nào, định dạng nào; chưa thử tua, Home, FLAC 24/192 qua DLNA; chưa xác nhận bằng tai ngoài "phát được" |
| 6.1b | DLNA theo cây thư mục (MinimServer/Synology DS120j, 6.453 bài) | **Đạt ở 1.1.4** (người dùng báo: xóa nguồn, thêm lại thì thấy thư mục) | Lỗi trước đó: 1.1.0–1.1.2 quét theo góc nhìn Album (chạm trần 5.000); 1.1.3 không nhận ra "[folder view]". Chưa ghi: số bài sau quét, thời gian quét trên TV, kết quả sau khi thoát/mở lại app (chỉ mục nén) |
| 6.2b | Phát và tua bài DLNA (1.1.4) | **Đạt** (người dùng báo: "phát, tua được") | Chưa ghi: định dạng/độ sâu bit cụ thể (có thử FLAC 24-bit hay không), loa, bấm Home khi đang phát DLNA, thời gian bắt đầu phát |
| 2.x | Con trỏ/màn hình nháy khi đang phát | **Hỏng ở 1.0.0–1.1.4 → Đạt ở 1.1.5** (người dùng báo: "hết nháy") | Nguyên nhân: dựng lại toàn bộ màn hình mỗi giây khi đang phát (có từ 1.0.0). Chưa ghi màn nào/phát hay không khi kiểm lại |
| 3.x | Thư viện → Bài hát với ~6.450 bài khi đang phát | **Hỏng ở 1.1.5 (con trỏ đơ) → Đạt ở 1.1.6** (người dùng báo: "hết đơ") | Nguyên nhân: sắp xếp/dựng lại cả thư viện mỗi lần dựng tab và mỗi lần cuộn. Chưa ghi thời gian mở tab lần đầu, kết quả đổi sắp xếp/lọc, tab Tìm |
| 4.1 | Thêm vào hàng đợi / Phát tiếp theo khi đang phát | **Đạt** (người dùng báo) | Nhạc không ngắt |
| 4.1b | Thứ tự trong Hàng đợi | **Đạt** | |
| 4.1c | Di chuyển bài | **Đạt** | |
| 4.1d | Xóa khỏi hàng đợi | **Đạt** | |
| 4.2 | Phát từ bài này trong Hàng đợi | **Đạt**, nhưng xem ghi chú | Người dùng báo thêm một trường hợp "phát bài này lại lỗi không phát" — chưa rõ bài/thông báo cụ thể; 1.1.7 hiện lý do khi thất bại |
| 4.3 | Ngẫu nhiên + Hàng đợi khớp thứ tự phát | **Đạt** | |
| 4.4 | Khôi phục hàng đợi sau khi mở lại app | **Đạt** | |
| 4.5 | Tạo danh sách phát | **Hỏng ở 1.1.0–1.1.6 → Đạt ở 1.1.7** (người dùng báo: "tạo được"; chưa báo nhân bản/đổi tên/di chuyển/sau khi mở lại) | Bàn phím ảo trong hộp thoại hỏng do chú thích `//` nuốt mã (Phase 7). Ảnh hưởng cả đổi tên danh sách, thêm loa theo IP, đăng nhập WebDAV |
| 4.6 | Lịch sử / Nghe nhiều / thống kê | **Đạt** | |
| 1.1 | Trước/Sau (kể cả Trước >3 s về đầu bài) | **Đạt** (người dùng báo, 29/11/2026, bản 1.1.7, JBL L75ms) | |
| 1.2 | Lặp: tắt → tất cả → 1 bài | **Đạt** | |
| 1.3 | Ngẫu nhiên bật/tắt khi đang phát | **Đạt** | |
| 1.4 | Âm lượng −/+ và Tắt tiếng/Bật tiếng | **Đạt** | Bản 1.0.0 trở đi với phiên trong service (nợ cũ đã trả) |
| 1.5 | Home khi đang phát rồi mở lại | **Đạt** | Không ghi thời gian gián đoạn thực tế |
| 1.6 | Tắt/bật JBL khi đang phát | **Đạt** | Nợ cũ "phiên trong service + SSDP với JBL thật" đã trả; không ghi số giây nối lại |
| 1.7 | Rút USB giữa bài, cắm lại | **Đạt** | Rút: app dừng và báo lỗi. Cắm lại: thư viện nguyên vẹn; **phải bấm Phát lại** (không tự phát — đúng thiết kế) |
| 1.8 | Nghe MP3, FLAC 16, FLAC 24/44.1, FLAC 24/192, DSD64 | **Đạt** | Người dùng báo đạt chung; không ghi từng định dạng riêng |
| 5.1 | Thẻ loa + nhãn trạng thái | **Đạt** (người dùng báo, bản 1.1.7) | |
| 5.2 | Chi tiết loa | **Đạt** | |
| 5.3a | Kết nối lại khi loa bật | **Đạt** | |
| 5.3b | Kết nối lại khi loa tắt | **Chưa kiểm được** | Tắt JBL bằng điều khiển chỉ đưa loa vào chờ (mạng còn sống) nên Kết nối lại thành công và nhạc phát tiếp — đúng thiết kế, không phải lỗi. Cần rút nguồn mới mô phỏng mất loa; người dùng quyết định không thử |
| 5.4 | Loa mặc định sau khi mở lại | **Đạt** | |
| 5.4b | Ngắt kết nối | **Hỏng một phần ở 1.1.7 → Đạt ở 1.1.8** (người dùng báo: loa dừng phát, có chữ "chưa chọn loa"; phát khi chưa chọn loa báo "hãy chọn loa trước") | Lỗi ở 1.1.7 (loa vẫn phát, không có chữ): Người dùng báo: loa vẫn phát nhạc và màn Loa không có chữ \"chưa chọn\"/\"đang dùng\"; chọn lại thì có thông báo. Chưa rõ vì sao loa không dừng (chưa có nhật ký); 1.1.8 kiểm kết quả lệnh dừng (rồi tạm dừng) và báo rõ nếu không dừng được; màn Loa có dòng trạng thái |
| 5.5 | Thêm loa theo IP | **Đạt** | |
| 5.6 | Xử lý sự cố | **Đạt** | |
| 5.7 | Đổi tên loa bằng remote | **Chưa hỗ trợ ở 1.1.7 → Đạt ở 1.1.8** (người dùng báo: "OK") | Đổi tên loa chỉ có tên gợi ý; 1.1.8 thêm \"Nhập tên mới…\" bằng bàn phím ảo (chưa gõ được dấu tiếng Việt) |
| 6.2c | Phát một bài DLNA từ tab Bài hát (thư viện ~6.450 bài) | **Hỏng ở 1.1.8: "too large" → Đạt ở 1.1.9** (người dùng báo: "phát được"; chưa báo thông báo cắt 1.000 bài, Hàng đợi và "+ Hàng đợi" cho album) | Lệnh phát gửi cả hàng đợi 6.453 bài (>1,5 MB) cho service; nay chỉ gửi cửa sổ ≤1.000 bài bắt đầu từ bài đã chọn. Cũng sửa: endpoint sửa hàng đợi chỉ cho 8 KB nên "+ Hàng đợi" cả album lớn sẽ lỗi cùng kiểu |
| 2.1 | Chữ, nút, icon đọc rõ từ chỗ ngồi | **Đạt** (người dùng báo "tất cả đều đạt", 29/11/2026, bản 1.1.9, S95B) | Không có ghi chú chỗ nào quá nhỏ |
| 2.2 | Viền focus | **Đạt** | |
| 2.3 | Khung hình, mép, 4K | **Đạt** | Không cắt mép |
| 2.4 | Màn chờ chữ SamPlayer | **Đạt** | |
| 2.5 | Biểu tượng trong Apps | **Đạt** | |
| 2.6 | Đang phát: bìa, tiêu đề dài, nút, thanh tua | **Đạt** | |
| 2.7 | Chống lưu ảnh OLED | **Chưa kiểm được phần giảm sáng/màn hình chờ** | Chế độ bảo vệ màn hình của chính Samsung kích hoạt sớm hơn mốc 5 phút của app nên chưa thấy phần của app. Phần dịch hình ±6 px mỗi phút không quan sát được bằng mắt |
| 2.8 | Điều hướng D-pad / Back / nhớ focus | **Đạt** | |
| 8.1 | Loa tự khai báo định dạng (JBL L75ms, `GetProtocolInfo`) | **Đạt** (ảnh chụp màn hình của người dùng, 1.2.0) | JBL khai báo: AAC/M4A, WMA, MP3, DSD (DSF), AIFF, OGG/Opus (audio/vorbis), FLAC, WAV/PCM (L16 44,1/48 kHz mono/stereo); không ALAC. Phát hiện lỗi hiển thị: tham số MIME (`;rate=…`) và `audio/vorbis` rơi vào mục "khác" — sửa ở 1.2.1 |
| 8.2 | Chi tiết bài có dòng Codec | **Chưa kiểm** | Người dùng chỉ xem bài DLNA (không có Codec vì DIDL không có; 1.2.1 suy ra từ MIME cho FLAC/MP3/DSD) và chưa quét lại USB |
| 8.3 | M4A (AAC/ALAC), OGG, Opus, DFF: đọc thông số và phát | **Chưa kiểm** | Người dùng không có/không dùng các định dạng này; chỉ kiểm bằng test Node với tệp thật (afconvert) và tệp tổng hợp |
| 8.4 | Chi tiết bài DLNA FLAC 24/96 | **Đạt một phần** | Hiển thị đúng định dạng/tần số/bit/kênh/thời lượng/nguồn/đường truyền. Bitrate hiện 4608 kbps = tốc độ PCM không nén máy chủ khai báo, không phải bitrate tệp — sửa ở 1.2.1 (tính từ kích thước/thời lượng) |
| 8.2 | Chi tiết bài có dòng Codec | **Đạt** (DLNA ở 1.2.1; USB hỏng ở 1.2.0–1.2.1 → Đạt ở 1.2.2 sau khi quét lại, người dùng báo "có Codec") | Nguyên nhân: quét tăng dần bỏ qua tệp không đổi nên không đọc lại bằng bộ đọc mới; thêm `META_VER` |
| 9.1 | Danh sách thông minh: 7 nút | **Đạt** (người dùng báo "tất cả đạt", 29/11/2026, bản 1.3.0) | |
| 9.2 | Hi-res / DSD / FLAC đúng loại | **Đạt** | |
| 9.3 | Ngẫu nhiên không đổi khi cuộn | **Đạt** | |
| 9.4 | Phát / Xáo trộn / + Hàng đợi trong danh sách thông minh | **Đạt** | |
| 9.5 | Thói quen nghe | **Đạt** | |
| 9.6 | Lời bài hát (.lrc, .txt, nhúng) | **Chưa kiểm** | Người dùng không có tệp lời; chỉ kiểm bằng test Node và trình duyệt xem trước |
| 9.7 | Quay lại / bài DLNA báo không có lời | **Đạt** hoặc chưa kiểm riêng | Người dùng báo "tất cả các mục đều đạt" trừ lời bài hát |
| K.1–K.4 | Tên KutitPlay, About, dữ liệu cũ (bản 1.4.0, 29/11/2026) | **Đạt** (người dùng báo "OK") | K.3 (liên kết GitHub mở trình duyệt hay hiện hộp thoại) người dùng không ghi riêng kết quả: chưa rõ TV mở trình duyệt hay hiện địa chỉ |
| 10.1 | Cài đặt chia nhóm | **Đạt** | |
| 10.2 | Nhật ký lỗi | **Đạt** | Nhật ký đã giúp người dùng tự xem lỗi 701 |
| 10.3 | Kiểm tra mạng | **Đạt** | |
| 10.4 | Bấm bài trong danh sách phát ngay sau khi cài lại app | **Hỏng một phần ở 1.4.0 → sửa ở 1.4.1, chưa kiểm lại** | Báo lỗi UPnP 701 rồi tự phát được sau một lúc (loa còn bận). 1.4.1 thử lại có giới hạn trước khi báo lỗi |

## 1.5.0 — ngôn ngữ EN/中文/한국어 + Google Drive/OneDrive
- `node --test test/`: **216 đạt, 0 lỗi** (thêm `qr.test.js`, `cloud.test.js`, kiểm ngôn ngữ).
- **Đã kiểm:** mã QR giải mã đúng bằng Core Image (macOS) ở v1–10, mức L/M, UTF-8; ô vẽ trên canvas khớp ma trận (0 sai); giao thức OneDrive (device code) và Google (PKCE + dán địa chỉ), làm mới token, quét có phân trang, proxy phát không lộ token cho máy chủ tải xuống — **toàn bộ chỉ với máy chủ giả**. Ba ngôn ngữ qua `i18n-check.js` (696 khóa) và quét các màn hình ở bản xem trước.
- **Chưa kiểm:** tài khoản Google/Microsoft thật; trang điện thoại trên điện thoại thật; trên TV (phông CJK, độ dài chữ, mở QR); bản dịch zh/ko chưa có người bản ngữ duyệt; chuỗi chỉ xuất hiện ở trạng thái đặc biệt có thể còn sót tiếng Việt.
- Gói: `release/1.5.0/KutitPlay-1.5.0.wgt` (SHA-256 3c590346bc579290…1c394), **chưa cài lên TV**.

## 1.6.0 — Phase 11
- `node --test test/`: **227 đạt, 0 lỗi** (+`idbstore.test.js`, `backup.test.js`).
- **Đã kiểm:** IndexedDB giả (chuyển dữ liệu, lỗi, treo, gộp lệnh); IndexedDB **thật** trong trình duyệt xem trước (30.000 bài lưu 8,5 MB, nạp lại, 9 tab 50–100 ms; chuyển dữ liệu từ `localStorage` thật); sao lưu/khôi phục: nội dung không có bí mật, kiểm tệp, áp dụng nguyên khối, dịch vụ phục vụ/nhận tệp, hết hạn; hộp xác nhận khôi phục hiển thị đúng ở bản xem trước.
- **Chưa kiểm:** IndexedDB và hiệu năng 30.000 bài **trên TV**; sao lưu/khôi phục bằng điện thoại thật; quét DLNA >9.000 bài thật (máy chủ của bạn có 6.453).

## 1.8.1 — số đo đầu tiên đọc từ TV thật (S95B, Node v12.16.3, qua `GET /api/diag`; chỉ ~1 phút sau khi khởi chạy, **chưa phải soak**)
- RAM tổng 1.783 MB, trống ≈199 MB; 4 lõi; tải hệ thống 1 phút ≈7,5 (TV đang bận).
- **`process.memoryUsage()` không dùng được trên TV này** (ném lỗi → RSS/heap dịch vụ không đo được bằng cách này; chính lỗi này làm 1.7.3/1.8.0 sập dịch vụ). Cần nguồn đo khác (ví dụ `v8.getHeapStatistics()`) — chưa làm.
- Giao diện: JS heap 20,7 MB (giới hạn 368 MB), 148 phần tử DOM, 6.541 bài trong thư viện.
- Khởi động: DOM sẵn sàng 1,26 s, vẽ lần đầu 1,26 s, **khởi tạo xong 6,7 s** (các tác vụ nền sau khi vẽ; chưa phân tích thành phần nào chậm).
- Chưa có: soak nhiều giờ, xu hướng RAM, CPU giao diện, hồi quy JBL trên 1.8.x.

## 1.8.2 — số đo từ TV thật (S95B), ~25 giây sau khi khởi chạy, chưa phải soak
- Dịch vụ nền: `/proc/self/statm` **cũng không đọc được**, nên RAM dịch vụ chỉ có **ước lượng từ heap V8: tổng 8,2 MB, đang dùng 2,7 MB** (đây là *thấp hơn* RSS thật vì không gồm bộ máy Node và bộ nhớ gốc). Tải hệ thống 1 phút ≈8,9; RAM trống của TV ≈214 MB / 1.783 MB.
- Giao diện: JS heap 20,7 MB (cấp 28 MB, giới hạn 368 MB), 149 phần tử DOM, 6.541 bài. **RAM gốc của tiến trình giao diện (ảnh, DOM, đồ họa) chưa đo được.**
- Khởi động: DOM sẵn sàng 1,46 s, vẽ lần đầu 1,47 s, khởi tạo xong 9,9 s.
- Chưa có: soak nhiều giờ, xu hướng, đo chênh lệch RAM trống khi tắt/bật app (cần tắt app trên TV vài phút).


Ghi chú 07/12/2026: bộ test chạy trên Node của Mac, **đã chạy trên Node v12.16.3 của nodejs.org (Mac, qua `scripts/run-tests-node12.js`): 370/370**; trên chính TV chỉ chạy `scripts/tv-smoke.sh` (xem `NODE12_TESTING.md`).

## UPnP Now Playing Monitor — kiểm thử
- `test/upnpmonitor.test.js`: 23 test, loa giả HTTP+SOAP (**MOCKED**) và parser (**NODE TESTED**). Cả bộ: 403 test đạt trên Node 26. Node 12.16.3 thật: **NOT VERIFIED** (chỉ `scripts/check-syntax.js`).
- **TV VERIFIED** (người dùng báo, S95B + JBL L75ms, 2.3.0–2.3.2, không có ghi hình): màn UPnP hiển thị đúng và chạy tốt; nhật ký "stream info" chụp từ TV (2026-12-18) cho thấy bài `.dsf` gửi nguyên bản.
- **NOT VERIFIED:** kịch bản B qua mconnect, GENA thật của JBL, bài kế tiếp thật, Trước/Sau/tua thật. Danh sách A–F trong `docs/UPNP_MONITOR.md`.

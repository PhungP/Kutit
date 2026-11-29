# Phase 1 — Báo cáo khả thi: GRAPE2Play standalone trên Samsung S95B

Ngày: 2026-11-28 · Trạng thái: **nghiên cứu tài liệu, CHƯA test trên TV thật** · Không có máy S95B/JBL/Yamaha truy cập được từ phiên làm việc này.

## 0. Phát hiện về GRAPE2Play
`PhungP/GRAPE2Play` là app **Android TV (Kotlin/Java, ExoPlayer, Gradle)**, package `com.grape.play`. Không port được sang Tizen; chỉ dùng làm tham chiếu logic (`Upnp.kt`, `UpnpAv.kt`, `Renderers.kt`, `DlnaBrowser.kt`, phần "máy chủ HTTP cổng 8899–8920 phát file gốc có Range" trong README 0.4.0). Trên Android nó chạy được vì có socket UDP/TCP đầy đủ — Tizen TV web app thì không.

## 1. Nền tảng S95B
| Mục | Giá trị | Nguồn / độ tin cậy |
|---|---|---|
| Model | QN..S95B (QD-OLED), đời 2022 | Kiến thức chung; cần xác nhận qua `webapis.productinfo`/Settings trên máy |
| Tizen | 6.5 (đời 2022) | Samsung General Specifications — **chính thức** |
| Runtime ứng dụng | **Web app (.wgt)**; "2016 trở lên chỉ chạy Tizen applications" | Samsung Specs & Feature FAQ Q2; Application Testing FAQ (không hỗ trợ .tpk native) — **chính thức** |
| Chromium / firmware | Không có trong tài liệu | **Unknown** — đọc từ máy bằng PoC |
| SDK | Tizen Studio + TV Extension, chứng chỉ Samsung (không phải Tizen cert), bật Developer Mode + IP máy dev trên TV, khởi động lại TV | Samsung docs + forum — chính thức/cộng đồng |

## 2. Ma trận năng lực (dựa trên tài liệu)
| Năng lực | Kết luận | Mức | Bằng chứng |
|---|---|---|---|
| HTTP client (XHR/fetch) tới thiết bị LAN | Có thể (HTTP: Yes); CORS/mixed-content cần test; SOAP tới speaker cần thiết bị chấp nhận CORS hoặc dùng `tizen.network`/whitelist `<access origin="*">` trong config.xml | 4 (lý thuyết) / cần test | General Specs; config.xml `access` |
| SSDP/M-SEARCH từ JS | **Không hỗ trợ**: "SSDP supported on 2012–2014 models. 2015+ dùng Smart View SDK" | 1 chính thức | Samsung Extension Libraries FAQ Q7 |
| Smart View SDK = SSDP chung? | **Không** — chỉ khám phá thiết bị Smart View/Cast của Samsung, không phải MediaRenderer | 1/5 | cùng nguồn; đúng như yêu cầu "không coi là tương đương" |
| UDP/multicast qua WebAssembly Tizen Sockets Extension | Có tài liệu: TCP+UDP, `IPv4 multicast getsockopt/setsockopt`, chỉ gọi từ Worker thread; thiết bị liệt kê "TV HTV Signage", **không nêu đời/model** | 4 lý thuyết | Tizen Sockets Extension page. Một post forum nói chỉ tới Tizen 5.5 (chưa kiểm chứng) → **Unknown trên 6.5** |
| TCP listen (HTTP server) | Trang extension chỉ nhắc `accept4()`; **không xác nhận listen/bind**. Thread forum "cannot be used as a server" không đọc được nội dung | 6 Unknown (nghiêng không hỗ trợ) | Forum #41124 (fetch rỗng) |
| Native (.tpk) / Linux socket | Không hỗ trợ trên TV | 5 | Application Testing FAQ |
| Nền (background) / standby | App web dừng khi thoát/standby; không có service nền | Unknown chi tiết | — |
| File access | Web app: không filesystem tuỳ ý; USB qua `tizen.filesystem` (virtual root `removable`) — cần test; SMB/DLNA không có API | Unknown | — |

## 3. Đánh giá GO / NO-GO (tạm thời, theo tài liệu)
- **Hạng mục quyết định (Test E — TV làm HTTP server)**: tài liệu chính thức **không** cung cấp cách mở TCP listener cho web app. Đây là điểm chặn lớn nhất. Không có bằng chứng ủng hộ; có bằng chứng gián tiếp chống lại.
- **Test B — SSDP**: JS thuần = NO-GO (tài liệu chính thức). Chỉ còn khả năng qua WASM sockets, chưa kiểm chứng trên 6.5.
- **Kết luận tạm: NO-GO cho tới khi PoC trên máy thật chứng minh được (a) UDP multicast qua WASM và (b) TCP listen qua WASM.** Nếu (b) fail → báo cáo kỹ thuật NO-GO cho "TV tự host media", đúng quy tắc dự án: **không** chuyển sang Bridge/server ngoài.
- Cần nói rõ: một số tính năng có thể độc lập với (b), ví dụ điều khiển SOAP tới renderer *nếu* URL media là nguồn khác (NAS/DLNA có sẵn) — nhưng đó vi phạm yêu cầu "TV host media", nên chỉ ghi nhận, không tự thay đổi phạm vi.

## 4. Rủi ro
1. WASM sockets có thể không khả dụng cho app thường (chỉ Signage/B2B?) → xác minh trên máy.
2. Emscripten toolchain + yêu cầu worker thread/`PROXY_TO_PTHREAD`; SharedArrayBuffer/COOP-COEP trên Chromium TV.
3. Sandbox/firewall TV có thể chặn inbound TCP dù bind thành công.
4. CORS khi SOAP từ web context.
5. Vòng đời app: server chết khi thoát/standby.
6. Developer cert + giới hạn thời hạn/DUID.

## 5. Việc cần bạn làm (tôi không tự làm được)
Cần truy cập vật lý: S95B ở Developer Mode, Tizen Studio + cert Samsung, JBL L75ms, Yamaha WXC-50, một MP3 test. Chạy PoC trong `poc/` (xem `poc/README.md`) rồi gửi lại log.

## Nguồn
- https://developer.samsung.com/smarttv/develop/faq/extension-libraries.html
- https://developer.samsung.com/smarttv/develop/extension-libraries/webassembly/tizen-sockets-extension/tizen-sockets-extension.html
- https://developer.samsung.com/smarttv/develop/specifications/general-specifications.html
- https://developer.samsung.com/smarttv/develop/faq/specifications-and-feature-support.html
- https://developer.samsung.com/smarttv/develop/faq/application-testing.html
- https://forum.developer.samsung.com/t/the-native-option-cannot-be-used-as-a-server-how-to-listen-on-a-tcp/41124 (không đọc được nội dung)

---
## Kết quả đo thật trên S95B (2026-11-28) — Actual S95B testing, có JBL L75ms thật
- TV: `QA65S95BAKXXV`, Tizen 6.5, armv7, UA `Tizen 6.5 ... Chrome/85.0.4183.93`. DUID đọc qua sdb.
- API surface: `WebAssembly=object`, `SharedArrayBuffer=function`, `Worker=function` (có); `tizen.network` = không; `tizen.filesystem` = có; Smart View / chrome.sockets = không.
- `webapis.productinfo`/`webapis.network`: **bị chặn** ("Permission denied"/"Security privilege error") với chứng chỉ Public và privilege đã khai báo.
- **Test C (JBL):** GET description XML từ TV → 200. JBL L75ms: Harman Luxury Audio, MediaRenderer:2 (Rygel/GUPnP), dịch vụ AVTransport:2, RenderingControl:2, ConnectionManager:2, QPlay:1, DMR-1.51. Cổng LOCATION **động** (43725 lần đo này).
- **Test D (JBL, từ TV):** SOAP `GetTransportInfo` → 200, STOPPED/OK; `GetVolume` → 200, volume 17. Chưa thử SetAVTransportURI/Play (chưa có media server).
- SSDP: JBL **không** trả lời M-SEARCH multicast từ Mac (quét multicast chỉ thấy TV) nhưng **có** trả lời M-SEARCH unicast tới 192.168.1.41:1900. Cần lưu ý khi thiết kế discovery.
- **Test E (TV host HTTP): chưa đo.** Không có API listen trong web runtime; cần probe WASM sockets.
- Chưa có: nghe thật (Test F), Yamaha.

---
## Cập nhật quyết định: Test B & E trên S95B thật (2026-11-28) — Actual S95B testing
Phát hiện: Samsung nạp global `tizentvwasm.SocketsManager` (create/bind/listen/accept4/sendTo/recvFrom/poll/setSockOpt…) trong **cả main thread lẫn Worker** trên Tizen 6.5. Dùng trực tiếp từ JS trong Worker, **không cần emscripten** (nguồn API: `SamsungDForum/emscripten` branch `samsung_fork`, `src/library_tizen_sockfs.js`). Cần privilege `internet`.
- **UDP:** create/bind(0.0.0.0:0)/sendTo/poll/recvFrom đều chạy. Gửi M-SEARCH unicast → JBL (192.168.1.41) và multicast 239.255.255.250:1900 **được truyền (return 101/94 byte)**. Nhận được ≥12 phản hồi: Synology DSM, 2 thiết bị ohNet ở 192.168.1.17, và JBL (LOCATION `http://192.168.1.41:43725/xxxxxxxx-….xml`, ST upnp:rootdevice — là phản hồi cho gói **unicast**).
  - *Chưa chứng minh:* thiết bị nào trả lời gói **multicast** (đã dừng ở 12 phản hồi, không phân biệt nguồn). Không join group (IP_ADD_MEMBERSHIP) — chỉ cần nếu muốn nghe NOTIFY.
- **TCP listen:** create/setsockopt SO_REUSEADDR/bind(0.0.0.0:8899)/listen/poll/accept4/recv/send/close đều chạy. **Từ Mac (máy khác trong LAN) `curl http://192.168.1.31:8899/test` nhận HTTP 200 "hello-from-tv"** do chính TV phục vụ.
- Kết luận: Test B (SSDP) và Test E (TCP listener LAN) **vượt cổng cơ bản**. Điều chỉnh đánh giá: từ NO-GO tạm → **GO có điều kiện** chờ Test F (phát nhạc thật).
- Chưa đo: Range/HEAD/Content-Length với dung lượng lớn, streaming không nạp RAM, đồng thời nhiều kết nối, vòng đời app/standby, lấy IP LAN của TV (webapis.network bị chặn → dự kiến `connect()` UDP tới LAN rồi `getSockName`), và nghe thực tế qua JBL.

---
## Test F — TV host MP3 → JBL L75ms (2026-11-28) — Actual S95B + actual JBL
Tệp: MP3 128 kbps/44.1 kHz stereo, 3,079,866 byte (đóng gói trong wgt, giữ trong RAM — chỉ PoC). Nguồn: app `playtest/` chạy trên TV; server trong Worker, URL `http://192.168.1.31:8899/m/<token>.mp3`, token ngẫu nhiên 12 byte.
- JBL gửi **HEAD** tới TV → 200; sau đó tải GET (log "GET" chỉ ghi sau khi gửi xong, bị cắt bởi connection reset khi Seek/Stop → xác nhận JBL kéo dữ liệu theo từng đoạn).
- SOAP, tất cả HTTP 200: SetAVTransportURI, Play, Pause, Play (resume), Seek (REL_TIME 00:00:20), Stop, GetTransportInfo, GetPositionInfo, GetMediaInfo.
- Trạng thái do **loa báo**: STOPPED → PLAYING → PAUSED_PLAYBACK → PLAYING → STOPPED. Vị trí do loa báo: 0:02, 0:04, 0:07, 0:09; tạm dừng giữ 0:09; tiếp tục 0:12; sau Seek 0:22 (đích 0:20 + ~2,5 s); Stop → 0:00.
- TrackDuration loa báo 0:02:57 (ước tính theo bitrate khoảng 3:12 → chênh, cần kiểm tra: VBR/ID3 hoặc cách JBL tính).
- **Âm thanh nghe được: ĐÃ xác nhận bởi người dùng (nghe nhạc phát ra từ JBL L75ms).** Test F đạt cho JBL; Yamaha chưa thử.
- Lỗi/hạn chế quan sát: server tuần tự (một kết nối blocking send làm chặn kết nối khác); `Connection reset by peer` khi loa đóng kết nối lúc Seek/Stop (bình thường, cần xử lý êm); JBL không gửi Range trong HEAD/GET quan sát được (chưa thấy `Range`), seek dường như do JBL tự xử lý.

## Quyết định GO / NO-GO (cập nhật 2026-11-28)
**GO CÓ ĐIỀU KIỆN cho S95B + JBL L75ms**, chuỗi khép kín: TV tự làm SSDP/UDP, SOAP controller, HTTP media server → JBL phát được nhạc nghe thấy, có pause/resume/seek/stop. Điều kiện/việc còn mở: multicast (nghe phản hồi theo gói multicast), IP LAN của TV (webapis.network bị chặn), streaming không nạp RAM (file system access), Range/HEAD/đồng thời, vòng đời app/standby, thời lượng báo lệch, Yamaha WXC-50 (chưa thử), FLAC/WAV, thư viện nhạc (USB/tizen.filesystem).

---
## Server hardening (2026-11-28) — code `server/`, chạy trên S95B thật; kiểm thử từ Mac (192.168.1.73) và JBL thật
Thiết kế: socket non-blocking (`accept4` + `SOCK_NONBLOCK`), vòng `poll` đa kết nối (tối đa 8, 503 khi quá tải), đọc file từng khối 64 KB qua `Blob.slice` (giao diện `readChunk` để sau này thay bằng USB/tizen.filesystem), GET/HEAD/Range (a-b, a-, -n), 400/404/405/416, giới hạn request 8 KB, timeout request 5 s / gửi treo 30 s, chỉ nhận peer cùng /24 với TV, token ngẫu nhiên 12 byte, log che token.
Kết quả đo (SHA-256 so với file gốc 3,079,866 byte):
- Tải đầy đủ: **MATCH**. Range giữa 1000-2999, hậu tố -500, mở cuối (100000 byte cuối): **MATCH**. 4 đoạn 70001 byte qua biên khối 64 KB (0, 65535, 131071, 1000000) ghép lại: **MATCH**.
- HEAD: 200 + Content-Length 3079866 + audio/mpeg + Accept-Ranges. Sai đường dẫn 404; POST 405; Range ngoài file 416; `/../../etc/passwd` 404; rác `xx` 400.
- Đồng thời: tải nhanh khi một tải chậm (200 kB/s) đang chạy: MATCH trong 0 s; 4 tải song song: 4/4 MATCH. Client bị kill giữa chừng: server dọn kết nối ("peer closed"), không treo.
- **JBL thật phát lại** với server mới: trạng thái STOPPED→PLAYING→PAUSED_PLAYBACK→PLAYING→STOPPED, vị trí 2/4/7/9 s, pause giữ 9-10 s, resume 12 s, seek 20→22 s, stop 0. **Âm thanh nghe được lần này: chưa được người dùng xác nhận.** JBL chỉ gửi HEAD + GET liên tục, **chưa thấy header Range**; seek do JBL đóng kết nối rồi tự xử lý (log "peer closed (send)").
- Giới hạn còn lại: (1) `fetch(file).blob()` có thể giữ file trong bộ nhớ — "không nạp RAM" **chưa được chứng minh**, cần thử file lớn (FLAC) và đo bộ nhớ; (2) chưa thử >8 kết nối thật, standby/đổi mạng; (3) **lỗi vòng đời đã gặp:** `worker.terminate()` không đóng socket nghe — cổng 8899 vẫn bị giữ cho tới khi gỡ cài app (bind báo "Address already in use (98)"). Cần đóng fd khi dừng và khi app thoát; (4) thời lượng 2:57 loa báo vs ước tính 3:12 theo bitrate 128 kbps — có thể do ID3/ảnh bìa trong file, chưa xác minh; (5) token ghi trong log test (TOKEN=) chỉ dành cho bộ test, phải bỏ ở bản thật.

---
## Test FLAC (2026-11-28) — S95B thật + JBL L75ms thật (Mac làm client kiểm thử)
Tệp: FLAC 44.1 kHz / 16-bit / stereo, 332,0 s (đọc từ STREAMINFO), 36,097,420 byte, đóng gói trong wgt (36 MB, cài được). Phục vụ `audio/flac`, **không có DLNA.ORG_PN** (FLAC không có profile chuẩn), `DLNA.ORG_OP=01`.
- Byte: tải đầy đủ 36 MB **MATCH SHA-256**; Range giữa/hậu tố/mở cuối và 4 đoạn qua biên khối 64 KB **MATCH**; HEAD 200 + Content-Length 36097420; 404/405/416/400 đúng; tải nhanh song song một tải chậm: MATCH trong 4 s; 2 tải song song: MATCH.
- JBL: SetAVTransportURI chấp nhận (HTTP 200); JBL gửi HEAD từ 192.168.1.41; trạng thái do loa báo STOPPED→PLAYING→PAUSED_PLAYBACK→PLAYING→STOPPED; **thời lượng loa báo 0:05:32 = đúng 332 s theo header FLAC** (giải thích: lệch 2:57 vs 3:12 ở MP3 là do cách ước lượng bitrate/ID3/VBR của file đó, không phải lỗi server); vị trí 1/4/6/9 s, pause giữ 9 s, resume 12 s, seek 20→21 s, stop 0.
- **Âm thanh nghe được: ĐÃ xác nhận bởi người dùng (FLAC 16/44.1 phát từ JBL L75ms).** Chưa chứng minh được loa giữ nguyên 16/44.1 (không có API đo bên phần mềm). Chưa thử FLAC 24-bit/Hi-Res.
- Chưa chứng minh RAM: `performance.memory` không có trong Worker trên TV ("n/a") nên **không đo được**; cài được wgt 36 MB và phục vụ xong 36 MB nhiều lần không crash, nhưng điều đó **không** chứng minh streaming không nạp RAM. Cần phương pháp đo khác (hoặc file lớn hơn nhiều) trước khi kết luận.

---
## Yamaha WXC-50 — bỏ qua theo quyết định của người dùng (2026-11-28)
Người dùng quyết định không thử vì cho rằng nếu phát được JBL thì sẽ phát được Yamaha. **Đây là giả định, chưa kiểm chứng.** Trạng thái: **UNTESTED**, không có hồ sơ tương thích, không được ghi "verified" trong registry. Rủi ro: khác biệt dịch vụ UPnP, yêu cầu DIDL/MIME/Range, hành vi seek.

## IP LAN của TV (2026-11-28) — S95B thật
`webapis.network` bị chặn (privilege), nhưng cách thay thế **hoạt động**: tạo UDP socket, `connect()` tới địa chỉ LAN (UDP connect không gửi gói), rồi `getSockName()` → trả IP nguồn thật `192.168.1.31`. Đo với đích 192.168.1.41 (JBL), .73 (Mac), .1, và 8.8.8.8: đều ra 192.168.1.31. Dùng đích là IP của chính loa đã chọn để lấy đúng interface. Chưa thử với nhiều interface (Wi-Fi + LAN cùng lúc) hoặc khi đổi mạng.

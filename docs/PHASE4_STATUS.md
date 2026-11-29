# Phase 4 — Trạng thái triển khai lõi (2026-11-28)

## Đã làm: `src/core/` (JS thuần, chạy cả Node và trên TV dưới dạng script thường → `self.G2P.*`)
`xml.js` (parser không dùng DOM) · `ssdp.js` (M-SEARCH, parse, dedupe) · `upnp.js` (mô tả thiết bị, SOAP, fault, `call` có timeout/retry) · `avtransport.js` (AVTransport + RenderingControl, DIDL, thời gian) · `range.js` · `registry.js` (khóa UDN, xác minh 6 mức, lưu trữ) · `playback.js` (máy trạng thái; "Playing" chỉ từ báo cáo của loa).

## Kiểm thử: `node --test test/` → 41/41 đạt
Bằng chứng thuộc loại: **unit test trên Node (Mac)** với **fixture thật chụp từ JBL L75ms** (mô tả thiết bị, phản hồi SSDP, phản hồi SOAP) và với **transport giả** (không có mạng). Đây **không** phải kiểm thử trên TV hay loa. Ngoài ra đã nạp thử 7 module trong ngữ cảnh `vm` kiểu trình duyệt (không có `require`) để xác nhận đăng ký `self.G2P` — vẫn là mô phỏng, **chưa chạy trên Chromium 85 của TV**.
Lỗi thật tìm thấy nhờ test và đã sửa: client AVTransport vừa ném đồng bộ vừa trả promise (nay luôn trả promise bị từ chối); một khẳng định rỗng (`|| true`) trong test registry (đã thay bằng kiểm tra thật).

## Chưa làm trong Phase 4
- Worker `net` (SSDP trên socket thật) và Worker `media` (tách từ `server/srv.js`, kèm đóng socket khi thoát); cầu nối main↔Worker.
- Tách `parseRange` ra dùng chung với server (hiện `srv.js` còn bản riêng đã đo trên TV; `range.js` khớp các ca đã đo nhưng **chưa chạy trên TV**).
- Đóng gói app, kiểm thử tích hợp trên TV + JBL, đo RAM, multicast, standby.
- Hồ sơ thiết bị (compat profile) dạng dữ liệu, thư viện nhạc USB, playlist, UI.

---
## Tích hợp lên TV (2026-11-28) — `app/`, chạy trên S95B thật + JBL L75ms thật
App tích hợp: lõi `src/core` (chạy dưới dạng script thường trên Chromium 85 của TV — **đã xác nhận nạp được**) + Worker `net` (SSDP) + Worker `media` (server, dừng sạch) + keo `app.js`. Hai lỗi tích hợp tìm thấy và sửa: Worker phân giải URL file tương đối theo vị trí Worker (404 → phải truyền URL tuyệt đối); `await` không timeout khi Worker báo lỗi (thêm timeout).
Kết quả chạy 120 s (log do chính app ghi, gửi về Mac):
- Registry: lần đầu `empty`, 0 thiết bị. (Chưa chạy lần hai để chứng minh lưu trữ qua khởi động lại.)
- **SSDP multicast trên TV:** 8 phản hồi, 4 thiết bị: JBL L75ms (ST MediaRenderer:2), Synology DSM, 2 thiết bị ohNet — **JBL TRẢ LỜI gói multicast của TV** (khác kết quả quét từ Mac, nơi multicast không thấy JBL; nguyên nhân chưa xác định, có thể do Wi-Fi/Mac). Unicast tới IP đã lưu: 6 phản hồi. Câu hỏi "ai trả lời multicast" ở §10 kiến trúc: **đã trả lời cho JBL**.
- Mô tả thiết bị lấy qua `fetch`, parse bằng parser tự viết trên TV: JBL L75ms (Harman Luxury Audio) có AVTransport. IP TV lấy bằng connect+getSockName = 192.168.1.31.
- Server trong Worker: nghe :8899, JBL kéo FLAC (HTTP), `peer closed` khi Seek/Stop (bình thường). Sau khi app gọi stop: log "listener closed" và **từ Mac, cổng 8899 không còn kết nối được** (lỗi giữ cổng đã sửa cho đường đi bình thường; chưa thử thoát đột ngột/standby).
- Điều khiển với trạng thái **chỉ lấy từ báo cáo của loa**: SetAVTransportURI→Play→Playing (loa báo), Pause→Paused (pos 8/332), Resume→Playing, Seek, Stop→Stopped. Máy trạng thái: Idle>Connecting>Idle>Preparing>Playing>Paused>Playing>Seeking>Playing>Stopped. Sau `play-request` cục bộ trạng thái là `Preparing`, không phải `Playing`.
- Xác minh trong registry: discovery, description, avtransport, soap, mediaDelivery (từ log server, IP loa) = đạt; **playback = chưa**: bước xác nhận bằng remote hết 90 s ("timeout") — người dùng **không dùng remote** (để TV tự chạy, xác nhận sau trong chat) nên không có phím nào được bấm — **đây không phải bằng chứng phím lỗi; xử lý phím remote chưa được kiểm thử**.
- Seek: đọc vị trí ngay sau lệnh cho 11 s (đích 20 s) — **không kết luận được** lần này (đọc quá sớm; các lần trước đọc sau 2,5 s thấy 21–22 s). Cần chờ trước khi đọc vị trí.
- Âm lượng loa đọc được 7 (lần trước 17): có ai đó đã chỉnh; app không đổi âm lượng.
- **Nghe được: người dùng xác nhận trong chat** (nghe FLAC từ JBL qua app tích hợp). Đây là bằng chứng cho tiêu chí nghe, **nhưng mức `playback` trong registry của app vẫn là `n`** vì không ai bấm OK trên remote trong lần chạy đó (đường xác nhận bằng remote **chưa được kiểm thử**, không phải đã hỏng) — không được ghi tay là đạt.

---
## Chạy lần hai (2026-11-28) — app cập nhật tại chỗ, người dùng cầm remote
- **Registry lưu qua khởi động lại: ĐẠT** — nạp `load=ok devices=4` (JBL L75ms + 3 thiết bị ở 192.168.1.17), tất cả `avail=true`.
- **Seek: ĐẠT** — đích 20 s, loa báo 22 s sau 3 s chờ (xác nhận lại kết quả 21–22 s của các lần trước; lần trước chỉ do đọc quá sớm).
- **Phím remote tới được app: ĐẠT** — log nhận `keyCode=13` (OK) và `keyCode=10009` (Back). Các lần bấm OK trước khi câu hỏi hiện bị bỏ qua đúng thiết kế (không "awaited").
- **Xác minh playback: câu trả lời trong app là `no`** (Back, keyCode 10009, đúng lúc đang chờ câu hỏi) → mức `playback` vẫn `n`. Chưa rõ người dùng cố ý trả lời "không nghe thấy" hay bấm Back để thoát; **không suy diễn**. Lần chạy này loa báo `Playing` (vị trí tăng) nhưng bằng chứng nghe được của lần này chưa có.
- Trạng thái máy: có thêm `Preparing>Buffering>Playing` (loa báo TRANSITIONING), đúng thiết kế.
- Server đóng listener sau khi dừng ("listener closed").
- **Nghe được (lần chạy hai): người dùng xác nhận trong chat.** Câu trả lời trong app vẫn là `no` (Back) nên registry giữ `playback=n`; **không ghi tay**. Cần chạy lại và bấm OK ở câu hỏi nếu muốn registry ghi nhận.

## Chạy lần ba (xác nhận bằng remote) — chưa ghi nhận được
Lần chạy lại: câu trả lời trong app lại là `no` do `keyCode=10009` (Back) khi câu hỏi mở; trước đó có nhiều lần bấm `keyCode=13` (OK) khi câu hỏi **chưa hiện** (bị bỏ qua đúng thiết kế). Registry giữ `playback=n`. Seek lại đạt (22 s cho đích 20). Registry bị đặt lại do gỡ cài đặt (`load=empty`) — không phải lỗi lưu trữ.
**Thay đổi thiết kế (do người dùng có thói quen bấm Back/OK liên tục, không phải để dễ đạt):** câu hỏi nay dùng OK = Có, mũi tên Xuống = Không; **Back và các phím khác bị bỏ qua** (Back là phím thoát quen thuộc, không được tính là câu trả lời); bỏ qua mọi phím trong 1,5 s đầu sau khi câu hỏi hiện. Người dùng vẫn phải chủ động bấm OK; chưa chạy lại bản này.

## Chạy lần bốn — xác nhận playback bằng remote trong app: ĐẠT
Câu hỏi mới (OK = Có, Xuống = Không, Back bị bỏ qua, chờ 1,5 s đầu). Log: một phím Xuống (`keyCode=40`) bấm **trước** khi câu hỏi hiện bị bỏ qua đúng thiết kế; khi câu hỏi mở, người dùng bấm OK (`keyCode=13 (prompt open)`) → `user answer: yes` → registry: **discovery=Y description=Y avtransport=Y soap=Y mediaDelivery=Y playback=Y** (mức playback được ghi bởi chính app từ xác nhận của người dùng, kèm `source: user-confirmed`). Registry nạp lại 4 thiết bị từ lần trước. Server đóng listener sau khi dừng. Chạy 39 s.
Phạm vi: chỉ cho **JBL L75ms, FLAC 16/44.1**. Yamaha WXC-50 chưa thử.

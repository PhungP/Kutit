# Phase 3 — Kiến trúc GRAPE2Play cho Samsung S95B

Trạng thái: **thiết kế**, dựa trên các phép đo thật ở `PHASE1_FEASIBILITY_REPORT.md`. Nhãn: **[ĐÃ ĐO]** = đã chạy trên S95B/JBL thật; **[CHƯA ĐO]** = giả định cần kiểm chứng trước khi dựa vào.

## 1. Ràng buộc nền tảng (từ phép đo)
| Ràng buộc | Hệ quả thiết kế |
|---|---|
| Web app .wgt, Tizen 6.5, Chromium 85 [ĐÃ ĐO] | JS thuần (ES2020), không build phức tạp, không dependency nặng |
| `tizentvwasm.SocketsManager` có ở main và Worker, gọi trực tiếp [ĐÃ ĐO] | Mọi socket (UDP/TCP) đặt trong **Worker**; main thread chỉ UI |
| `poll()` hoạt động, send non-blocking trả lỗi EAGAIN [ĐÃ ĐO] | Mỗi Worker chạy một vòng sự kiện `poll`; không dùng blocking I/O |
| HTTP/SOAP từ main thread (fetch) tới loa chạy được, không bị CORS chặn [ĐÃ ĐO với JBL] | SOAP dùng `fetch` ở main hoặc Worker; cần retest với Yamaha |
| Cổng LOCATION của loa là **động** (JBL: 43725) [ĐÃ ĐO] | Không bao giờ đoán cổng; luôn lấy từ SSDP LOCATION |
| JBL trả lời M-SEARCH **unicast**; chưa rõ multicast [ĐÃ ĐO/CHƯA ĐO] | Discovery: multicast + unicast tới IP đã lưu + nhập IP thủ công |
| `webapis.network`/`productinfo` bị chặn [ĐÃ ĐO] | IP TV lấy bằng `connect()` UDP + `getSockName()` [ĐÃ ĐO] |
| Socket nghe còn giữ sau `worker.terminate()` [ĐÃ ĐO] | Quy trình tắt chủ động: `close(fd)` trước khi dừng Worker |
| Không đo được RAM trong Worker [ĐÃ ĐO] | Không hứa "không nạp RAM"; đọc khối 64 KB; cần phương pháp đo riêng |
| Chứng chỉ Samsung Public, privilege `internet` [ĐÃ ĐO] | Không dùng API cần partner-level |
| Yamaha WXC-50 chưa thử [UNTESTED] | Profile Yamaha ở trạng thái `unverified`, không suy từ JBL |

## 2. Sơ đồ module
```
UI (main thread)
 ├─ ui/        màn hình, điều hướng D-pad, focus
 └─ app/       store (trạng thái duy nhất), event bus
        │ message (postMessage, có schema)
┌───────┴─────────────────────────────────────────┐
│ Worker "net"  (UDP)     Worker "media" (TCP)    │
│  ssdp/ discovery         mediaserver/ HTTP      │
└───────┬─────────────────────────────────────────┘
        │
 core/ (chạy ở main, thuần logic, test được trên Node)
  ├─ upnp/      soap, xml, device description, avtransport, renderingcontrol
  ├─ registry/  UDN → thiết bị, xác minh, lưu trữ
  ├─ playback/  máy trạng thái duy nhất, hàng đợi
  ├─ library/   nguồn nhạc, metadata, tìm kiếm
  └─ playlist/  danh sách phát, yêu thích
```
Nguyên tắc: **core/ không chạm DOM hay socket** → chạy unit test bằng Node trên Mac. Chỉ `net`, `media` và `ui` phụ thuộc nền tảng.

## 3. Mô hình luồng
- **Main thread:** UI, store, SOAP (`fetch`), registry, playback. Không bao giờ gọi socket trực tiếp.
- **Worker `net`:** một UDP socket cho SSDP. Nhận lệnh `search{st,targets[],timeoutMs}`; phát lại `ssdp-response{ip,headers}`. Hủy bằng `cancel`.
- **Worker `media`:** TCP listener (vòng `poll`, tối đa 8 kết nối, khối 64 KB) — nền là `server/srv.js` đã đo. Nhận `serve{trackId→source,token}`; phát lại `request-log`, `bytes-sent`.
- Giao thức Worker↔main: JSON `{type, id, payload}`, mọi `search`/`serve` có `id` để hủy và đối chiếu.

## 4. Chi tiết từng module
### 4.1 Network Manager
`getLocalIp(targetIp)`: UDP socket → `connect(targetIp:9)` → `getSockName` [ĐÃ ĐO]. Phát hiện đổi mạng: so IP định kỳ (30 s khi đang phát, tắt khi idle) và khi `fetch` lỗi liên tiếp → phát `network-changed` → media server đóng/mở lại socket và cập nhật URL.

### 4.2 SSDP Discovery (Worker `net`)
- Gửi M-SEARCH tới `239.255.255.250:1900` với ST: `urn:schemas-upnp-org:device:MediaRenderer:1` và `:2`, `upnp:rootdevice` (không dùng một ST để suy ra các ST khác).
- **Unicast thêm** tới mọi IP trong registry (JBL chỉ chắc chắn trả lời unicast).
- **Nhập IP thủ công** làm đường dự phòng (thử `ssdp unicast` tới IP đó).
- Chống trùng theo UDN (từ USN); LOCATION mới thay LOCATION cũ.
- Thời gian: tối đa 3 lần gửi, MX=2, timeout 6 s tổng, hủy được. Không quét vô hạn.
- Giữ ≤ 64 phản hồi/lần quét; bỏ thiết bị không phải MediaRenderer ở tầng registry, không ở tầng socket.

### 4.3 UPnP Device Registry
Khóa chính: **UDN**. Bản ghi: `{udn, friendlyName, userName, manufacturer, model, deviceType, ip, locationUrl, services[{type,controlUrl,eventSubUrl}], lastSeen, verification, prefs}`.
Lưu: `localStorage` JSON có `version` (vá khi đổi schema) [CHƯA ĐO: dung lượng/độ bền qua cập nhật app]. IP thay đổi → cập nhật theo UDN, không tạo bản ghi mới. Thiết bị không thấy trong 3 lần quét liên tiếp → `unavailable`, **không xóa**.

### 4.4 Device Verification (6 mức, độc lập, ghi thời gian + bằng chứng)
`discovery` → `description` → `avtransport` → `soap` → `media-delivery` → `playback`.
- `media-delivery`: loa đã gửi GET/HEAD tới server của TV (ghi nhận từ log server, không phải từ phản hồi SOAP).
- `playback`: **chỉ người dùng xác nhận** ("Có nghe thấy không?") + loa báo `PLAYING` và vị trí tăng. Không bao giờ tự đặt.
- Nút "Kiểm tra thiết bị" chạy chuỗi trên.

### 4.5 SOAP Engine
Hàm `call(device, service, action, args)`: dựng envelope, escape XML, `SOAPAction`, timeout 8 s, thử lại tối đa 1 lần cho lỗi mạng (không thử lại khi nhận SOAP fault), phân tích `<errorCode>/<errorDescription>`, trả `{ok, values}` hoặc lỗi có kiểu. Parser XML dùng `DOMParser` [CHƯA ĐO trên TV; bản đã đo dùng regex — cần chuyển và test].

### 4.6 AVTransport / RenderingControl
Theo **profile thiết bị** (§5). Đã đo với JBL: `SetAVTransportURI`, `Play`, `Pause`, `Seek REL_TIME`, `Stop`, `GetTransportInfo`, `GetPositionInfo`, `GetMediaInfo`, `GetVolume` [ĐÃ ĐO]. Chưa đo: `SetVolume`, `GetMute/SetMute`, `Next`. Seek dùng `REL_TIME` hh:mm:ss; theo dõi vị trí bằng `GetPositionInfo` mỗi 1–2 s **chỉ khi PLAYING** (không polling khi PAUSED/STOPPED quá 10 s). Sự kiện GENA (`eventSubUrl`) để sau; PoC dùng polling.

### 4.7 HTTP Media Server (Worker `media`)
Dựa trên `server/srv.js` [ĐÃ ĐO: GET/HEAD/Range, byte khớp SHA-256, đa kết nối, 404/405/416/400].
- URL: `http://<tvIp>:<port>/m/<token>.<ext>`; token ngẫu nhiên 12 byte **mỗi bản ghi phát**, hết hạn khi dừng.
- Chỉ nhận peer cùng /24 với TV; từ chối đường dẫn lạ; không có listing, không file system tuỳ ý.
- Cổng cố định có dự phòng (8899–8920) và **đóng socket nghe khi thoát/standby** (lỗi đã gặp).
- Nguồn tệp qua giao diện `readChunk(offset,len)`: hiện `Blob.slice`; sẽ thay bằng USB/`tizen.filesystem` [CHƯA ĐO: đọc từ USB, tốc độ, và liệu `slice` có giữ file trong RAM].
- Kiểu MIME theo đuôi; **DLNA.ORG_PN** chỉ khi có profile chuẩn (MP3); FLAC không có PN [ĐÃ ĐO: JBL nhận không cần PN].

### 4.8 Media Library
Nguồn: (1) USB qua `tizen.filesystem` (virtual root `removable`) [CHƯA ĐO], (2) gói app (chỉ dùng thử). Không dùng helper ngoài. Metadata: đọc tag ID3/Vorbis/FLAC STREAMINFO ở main thread theo khối nhỏ (tham chiếu logic `FlacPcm.java`/tag reader của GRAPE2Play, **viết lại bằng JS**). Chỉ mục lưu `localStorage`/tệp JSON, quét có thể hủy, có tiến độ thật. Tìm kiếm, sắp xếp, yêu thích: thuần logic ở `core/library`.

### 4.9 Playlist
`core/playlist`: tạo/đổi tên/xóa, thêm/bớt/sắp xếp, hàng đợi, lặp, trộn. Lưu JSON có version; ghi nguyên tử (ghi khóa tạm rồi đổi tên).

### 4.10 Playback Engine
Một máy trạng thái duy nhất: `Idle → Discovering → Connecting → Preparing → Playing ⇄ Paused → Stopped`, cộng `Buffering`, `Seeking`, `Error`, `Disconnected`. **Trạng thái "Playing" chỉ được đặt khi loa báo `PLAYING`**; lệnh `Play` mới chỉ chuyển sang `Preparing`. Vị trí/thời lượng lấy từ loa. Hết bài (loa báo `STOPPED` với vị trí gần thời lượng) → bài kế. Mất loa (SOAP lỗi 3 lần liên tiếp) → `Disconnected`, tạm giữ hàng đợi.

## 5. Hồ sơ tương thích thiết bị
Dữ liệu, không phải `if` rải rác: `{match:{manufacturer,model}, quirks, mimeMap, metadata:{didl:true,pn:...}, seek:{unit:'REL_TIME'}, formats:{mp3:verified, flac16:verified, flac24:unknown}}`.
- **JBL L75ms** (Harman Luxury Audio, MediaRenderer:2, Rygel/GUPnP; AVTransport:2, RenderingControl:2, ConnectionManager:2, QPlay:1): MP3, FLAC 16/44.1 **verified (nghe được)**; Hi-Res/WAV/ALAC **unknown**; không thấy header Range; seek hoạt động.
- **Yamaha WXC-50:** `unverified` toàn bộ. Không có quirk nào được suy ra.

## 6. Giao diện (Phase 5, ngoài phạm vi tài liệu này)
Màn hình: Thư viện, Loa, Đang phát, Cài đặt. D-pad với một bộ quản lý focus trung tâm; nhập IP thủ công cần IME của TV (**ô nhập bằng remote đã không dùng được trong PoC** → dùng bàn phím ảo tự vẽ hoặc chọn từ danh sách đã quét). Không hoạt ảnh thừa.

## 7. An toàn
Server chỉ trong /24, token/phiên, đường dẫn cố định, giới hạn kích thước request, không nhận lệnh điều khiển qua HTTP, log che token, không mở cổng khác. Báo cáo bảo mật đầy đủ ở Phase 9. Lưu ý: bất kỳ máy nào trong LAN biết token đều lấy được file — chấp nhận được cho mô hình LAN tin cậy, ghi rõ.

## 8. Chiến lược kiểm thử
- **Unit (Node, Mac):** SSDP packet/parse, XML/SOAP/fault, UDN & trùng lặp, registry, playlist, state machine, Range parser (đã có logic trong `srv.js` tách được).
- **Tích hợp (TV thật + JBL thật):** quét, mô tả, SOAP, stream, trạng thái, mất mạng, tắt/bật loa, khởi động lại app, standby.
- **Ghi rõ nguồn bằng chứng** (mock / gói tin / TV thật / loa thật) trong báo cáo kiểm thử.

## 9. Thứ tự xây dựng đề xuất
1. `core/upnp` + `core/registry` + test Node (không cần TV).
2. Worker `net` (SSDP) từ `poc/sock.js`; kiểm thử multicast vs unicast, đo ai trả lời gói multicast.
3. Worker `media` từ `server/srv.js` + đóng socket đúng cách + chứng minh RAM bằng phép đo khác.
4. Playback engine + verification, thử với JBL.
5. Library USB (đo `tizen.filesystem`) rồi UI.
6. Hi-Res/WAV trên JBL; Yamaha khi có điều kiện.

## 10. Rủi ro còn mở
RAM khi phát file lớn; USB/`tizen.filesystem`; multicast SSDP; standby/đổi mạng; nhập liệu bằng remote; SetVolume/Mute chưa đo; Yamaha; JBL không dùng Range nên chưa kiểm chứng đường seek bằng Range; `DOMParser` trên TV; độ bền `localStorage`.


---
## Cập nhật theo bản phát hành 1.0.0 (kiến trúc thực tế sau Phase 4–8)
Khác với thiết kế ban đầu (§2–§4): **máy chủ HTTP và phiên phát nằm trong service nền Node 12** (`app/service/`), không còn trong Worker của giao diện. Worker `net` (SSDP) vẫn ở giao diện để quét loa khi người dùng thao tác; Worker `media` chỉ còn cho âm thử/bộ nhớ trong.
```
Giao diện (WebApp, bị tạm dừng khi ẩn)        Service nền (Node 12, sống khi giao diện ẩn)
  ui/ controller/ screens/ libui/               mediaserver.js  GET/HEAD/Range từ /media (fs.createReadStream)
  Worker net  (SSDP quét loa)                   session.js      hàng đợi + giám sát loa + phục hồi + tự sang bài
  tvfs (đọc USB để quét thư viện)               ssdpnode.js     tìm lại loa khi đổi cổng
        │ loopback HTTP /api/* (không cổng LAN)            │ LAN: /m/<token> (token + cùng /24)
        └──────────────────────────────────────────────────┴────────► loa UPnP (SOAP + HTTP pull)
```
Lõi dùng chung (`src/core`, UMD, chạy cả Node 12 của service và Chromium 85): xml, ssdp, upnp/SOAP, avtransport (DIDL), range, registry, playback, queue, tags, library/playlists, scanner. Nhận diện loa theo UDN, ổ USB theo volume id. Trạng thái phát hiển thị luôn lấy từ báo cáo của loa.

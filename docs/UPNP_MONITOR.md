# UPnP Now Playing Monitor (phát hành trong 2.3.0)

Mục đích: mục menu riêng **UPnP** (giữa Loa và Cài đặt) hiển thị bài mà **loa UPnP/DLNA đang thật sự phát**, kể cả khi bài do **mconnect hay bộ điều khiển UPnP khác** bắt đầu. Nguồn sự thật duy nhất là trạng thái AVTransport của loa; không đọc hàng đợi hay đối tượng bài của KutitPlay.

## Audit trước khi sửa (tóm tắt)
- **Đã có:** SSDP + registry (`core/ssdp.js`, `core/registry.js`), SOAP/AVTransport/RenderingControl (`core/upnp.js`, `core/avtransport.js`: `GetTransportInfo`, `GetPositionInfo`, `GetMediaInfo`), parser XML bỏ tiền tố namespace (`core/xml.js`), `rediscover` khi JBL đổi cổng điều khiển (`service/ssdpnode.js`), bộ bảo vệ địa chỉ (`core/netguard.js`), dịch vụ nền loopback + header `X-Kutit`.
- **Còn thiếu (đã thêm):** đọc DIDL-Lite của loa (`TrackMetaData`), `GetCurrentTransportActions`, `Next/Previous`, GENA (`SUBSCRIBE/NOTIFY`), tải ảnh bìa do loa báo, màn hình riêng.
- **Không đổi:** engine phát (`service/session.js`, `core/playback.js`), hàng đợi, thư viện, lưu trữ.

## Kiến trúc
| Tệp | Vai trò |
|---|---|
| `src/core/upnpmonitor.js` (+ bản sao `app/core/`) | `parseMetadata` (DIDL), `parseLastChange` (GENA), `createArtCache` (LRU, nhớ lỗi 30 s, gộp tải trùng, chỉ LAN), `createMonitor` (vòng thăm dò, một yêu cầu một lúc, lệnh) |
| `app/service/monitorsvc.js` | một monitor duy nhất, tải ảnh bìa, đăng ký GENA (SUBSCRIBE, gia hạn, UNSUBSCRIBE), API |
| `app/service/mediaserver.js` | nối `/api/monitor*` (loopback) và `/gena/<token>` (LAN); dịch vụ lên **v10** |
| `app/upnpmon.js` | màn hình UI, điều khiển bằng remote |

API (loopback, POST cần `X-Kutit: 1`): `POST /api/monitor/start {renderer}`, `GET /api/monitor`, `POST /api/monitor/cmd {name,arg}`, `POST /api/monitor/stop`, `GET /api/monitor/art?k=<khóa>`.

## Phát hiện phát ngoài (kịch bản B)
1. UI gửi cho dịch vụ loa đang chọn (UDN, địa chỉ, URL điều khiển/sự kiện từ registry SSDP).
2. Dịch vụ hỏi loa: `GetTransportInfo` → `GetPositionInfo` (có `TrackMetaData`) → `GetMediaInfo` (dự phòng khi `TrackMetaData` rỗng) → `GetCurrentTransportActions` (mỗi khi đổi bài).
3. Metadata lấy từ DIDL-Lite: `dc:title`, `upnp:artist`, `upnp:album`, `upnp:albumArtURI`, `upnp:class`, `res@duration`, và thông số kỹ thuật **chỉ khi `res` ghi rõ** (`sampleFrequency`, `bitsPerSample`, `nrAudioChannels`, `bitrate`, MIME).
4. Chu kỳ: 3 s khi đang phát, 8 s khi tạm dừng/dừng, 10 s khi có sự kiện GENA; không bao giờ hai yêu cầu chồng nhau; timeout 12 s (JBL ngủ lâu trả lời chậm ~8 s) và chỉ đánh dấu "không phản hồi" sau 3 lần thất bại liên tiếp.
5. Khi mất liên lạc: tìm lại bằng SSDP (tối đa 10 s một lần), giữ nguyên `eventSubUrl`.
6. GENA là phần tùy chọn: sự kiện chỉ báo "có thay đổi" rồi dịch vụ **hỏi lại loa**, nên màn hình luôn phản ánh trạng thái thật. Loa từ chối đăng ký thì dùng thăm dò thuần.

## Quy tắc không giành quyền điều khiển
- Mở màn hình, thăm dò hay nhận sự kiện **không bao giờ** gửi `SetAVTransportURI`, `Play`, `Stop`... Chỉ nút người dùng bấm mới gửi lệnh, và sau lệnh app đọc lại trạng thái thật của loa.
- Lệnh bị từ chối khi loa không báo hỗ trợ: `Next/Previous/Seek` chỉ bật khi `GetCurrentTransportActions` liệt kê; nếu loa không trả lời hành động đó thì chỉ còn Phát/Tạm dừng/Dừng.
- Không đụng hàng đợi hay phiên phát của KutitPlay (`session.js`).

## Ảnh bìa và bảo mật
- URL ảnh tương đối được ghép với địa chỉ nguồn nhạc của loa; chỉ `http(s)` tới **IPv4 mạng riêng** (không tên miền, không loopback/link-local, không `user:pass@`), không theo chuyển hướng, tối đa 2 MB, nhận diện bằng chữ ký ảnh.
- UI nhận ảnh qua `/api/monitor/art?k=<khóa>` (khóa băm của URL đang phát); **không có proxy ảnh tùy ý** và snapshot không chứa địa chỉ nào. Nhật ký không ghi URL.
- API chỉ nhận loa có mọi địa chỉ nằm trong LAN; `/gena/<token>` chỉ nhận NOTIFY từ chính loa đang theo dõi, đúng token và SID.

## Trạng thái kiểm thử
| Hạng mục | Mức |
|---|---|
| Parser DIDL (namespace, thiếu trường, XML hỏng, escape kép), URL ảnh tương đối, bộ nhớ đệm ảnh | **NODE TESTED** |
| Trạng thái Playing/Paused/Stopped, vị trí, đổi bài ngoài, không gửi lệnh đổi trạng thái, chậm/timeout/thử lại, không chồng yêu cầu, đổi cổng điều khiển, lệnh và hành động không hỗ trợ, GENA, dọn dẹp | **MOCKED** (loa giả HTTP+SOAP thật trên 127.0.0.1; `test/upnpmonitor.test.js`, 21 test) |
| Bố cục, màu cam, ảnh bìa, nhãn Hi-Res, chữ chạy cho tên dài, nhãn DSD64, nút theo hành động loa báo | **BROWSER PREVIEW** (dịch vụ giả, 1920×1080) |
| Màn hình UPnP chạy trên Samsung S95B với JBL L75ms (hiển thị bài đang phát, giao diện 2.3.x, mục menu riêng, không có nút Quay lại, màu cam chỉ trong mục UPnP, nhãn Hi-Res, tên bài dài, nhãn DSD64) | **TV VERIFIED** (người dùng báo "chạy tốt" trên bản 2.3.0–2.3.2; không có ghi hình) |
| Metadata thật do nguồn gửi cho JBL: bài DSF được gửi **nguyên bản** (`audio/x-dsf`, `fileExt=dsf`, `sampleFrequency=352800`, `bitsPerSample=8` = DSD64 theo kiểu byte) | **TV VERIFIED** (dòng nhật ký "stream info" chụp từ TV, 2026-12-18) |
| Kịch bản B (phát từ mconnect không qua hàng đợi KutitPlay), GENA thật của JBL (SUBSCRIBE có được chấp nhận không), bài kế tiếp thật, Trước/Sau/tua thật trên JBL, mục C–F bên dưới | **NOT VERIFIED** — chưa có xác nhận riêng |
| Chạy bộ test trên Node 12.16.3 thật | **NOT VERIFIED** (chỉ kiểm cú pháp bằng `scripts/check-syntax.js`) |

## Danh sách kiểm tra trên thiết bị thật (S95B + JBL L75ms)
- **A – KutitPlay phát** *(đã TV VERIFIED ở mức hiển thị theo báo của người dùng)*: phát nhạc từ KutitPlay sang JBL → mục "UPnP": đúng tên bài, nghệ sĩ, album, ảnh bìa, thời lượng, vị trí chạy.
- **B – mconnect (quan trọng nhất):** dừng/đóng phiên KutitPlay; trên điện thoại mở mconnect, chọn JBL L75ms và phát một bài; mở KutitPlay trên TV, chọn JBL ở mục Loa, vào mục "UPnP" → phải thấy bài đó **mà không cần hàng đợi của KutitPlay**, và nhạc không bị gián đoạn khi mở/đóng màn hình.
- **C:** đổi bài trên mconnect → tên bài và ảnh bìa cập nhật trong vài giây.
- **D:** tạm dừng/tiếp tục trên điện thoại → TV hiện đúng trạng thái.
- **E:** đổi bài từ bộ điều khiển khác khi KutitPlay đang theo dõi → KutitPlay không ghi đè (xem `GetMediaInfo` của loa vẫn là bài của bộ điều khiển kia).
- **F:** tắt/bật JBL, đổi mạng → hiện "Loa không phản hồi" rồi tự phục hồi sau khi loa trở lại.
- Ghi lại: loa có chấp nhận SUBSCRIBE không (dòng "Nhận sự kiện từ loa" ở chân màn hình), danh sách hành động mà loa báo, và thời gian trả lời đầu tiên sau khi để nghỉ.

## Hạn chế đã biết
- Khi TV ở chế độ chờ hoặc ứng dụng bị ẩn, giao diện không được đảm bảo cập nhật; dịch vụ nền chỉ theo dõi khi bạn mở màn hình này (thoát màn hình thì dừng theo dõi và hủy đăng ký GENA).
- UPnP không cho biết định dạng loa **thực sự xuất ra**. Nhãn BIT-PERFECT là nhãn theo quyết định của chủ dự án cho luồng lossless/DSD phát thẳng từ máy chủ (không phải số đo); loa có giải mã DSD native hay chuyển nội bộ sang PCM thì không biết được. Thông số hiển thị là những gì `res` ghi (DSD hiển thị DSD64/128/256, không phải kHz/bit).
- Mục "Thông số do loa báo" thường trống nếu nguồn nhạc (mconnect/máy chủ DLNA) không ghi `res@sampleFrequency`...
- Loa không có AVTransport (Google Cast, Loa TV) không dùng được ở đây.

## Giao diện (theo yêu cầu sau khi thử trên TV)
- Mục **UPnP** riêng trong menu; không có nút "Quay lại" (dùng phím Back của remote). Theo dõi chỉ chạy khi đang ở mục này.
- Phong cách JBL: nền đen, cam `#ff5a1f`, chữ hoa đậm; nút điều khiển là biểu tượng tròn (trước, lùi 10 s, phát/tạm dừng, dừng, tới 10 s, sau); nút Phát/Tạm dừng được chọn sẵn.
- **Hi-Res** (hình `app/img/hires.png`, góc phải dưới ảnh bìa): chỉ khi metadata của loa ghi tần số lấy mẫu > 48 kHz, hoặc ≥ 24-bit, hoặc DSD.
- **BIT-PERFECT**: hiện khi loa đang phát/tạm dừng một luồng **lossless** (FLAC/WAV/AIFF/ALAC/DSD, theo MIME hoặc đuôi tệp loa báo) lấy trực tiếp từ máy chủ. Đây là nhãn theo quyết định của chủ dự án (loa giải mã trực tiếp từ máy chủ), **không phải đo được từ loa**: UPnP không báo định dạng xuất thật. MP3/AAC/OGG không bao giờ có nhãn.
- **DSD:** máy chủ khai DSD theo kiểu PCM (DSD64 = `sampleFrequency=352800`, `bitsPerSample=8`, tức bit/giây chia 8); app hiện DSD64/128/256 thay cho kHz/bit. Quan sát thực tế: bài `.dsf` gửi nguyên bản (`audio/x-dsf`). Loa có giải mã DSD native hay không thì UPnP không cho biết.
- **Tên bài:** ≤ 2 dòng đứng yên, dài hơn thì chữ chạy.
- **Tiếp theo:** lấy từ `NextURIMetaData` của `GetMediaInfo` (làm mới 15 s một lần). UPnP AVTransport **không có danh sách hàng đợi**: không xem được cả hàng đợi của mconnect và không chọn được bài bất kỳ nếu không chiếm quyền điều khiển. Chuyển bài chỉ có Trước/Sau, khi loa báo hỗ trợ; loa không báo bài kế tiếp thì hiện "Loa chưa báo bài kế tiếp".

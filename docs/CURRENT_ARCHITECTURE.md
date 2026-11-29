# Kiến trúc hiện tại (đầu Phase 0, 28/11/2026)

Nguồn: đọc mã trong `app/`, `test/`, `docs/ARCHITECTURE.md`, `KNOWN_LIMITATIONS.md`. Baseline: 113 test đạt (108 gốc + 5 mới: ảnh bìa, snapshot hàng đợi, OLED×3).

## Thành phần
| Lớp | Tệp | Vai trò | Cỡ |
|---|---|---|---|
| Service nền (Node 12) | `app/service/service.js`, `mediaserver.js`, `session.js`, `ssdpnode.js` | Máy chủ HTTP gửi **byte gốc** từ USB, phiên phát (state machine, phục hồi), SSDP rediscover, API loopback (`/api/serve`, `/api/session/*`, `/api/cover`) | 18 KB + 11 KB |
| Core thuần logic (chạy cả Node test và trình duyệt) | `app/core/*.js` (bản sao ở `src/core/`) | xml, ssdp, upnp, avtransport, range, registry, playback, queue, tags, library, scanner | ~55 KB |
| Workers (UI) | `app/workers/net.js`, `media.js` | UDP/SSDP và server HTTP dự phòng trong giao diện (đường phát khi không có service) | 10 KB |
| UI | `app/controller.js` (**39 KB, một tệp**), `libui.js`, `screens.js`, `main.js`, `ui.js`, `ui.css`, `oled.js` | trạng thái ứng dụng + điều khiển, màn hình, focus D-pad | ~70 KB |
| Lưu trữ | `localStorage`: `g2p.registry.v1`, `g2p.library.v1` (+`.user.v1`), `g2p.playlists.v1`, `g2p.queue.v1`, `g2p.np.v1`, `g2p.selected`, `g2p.oled`, `g2p.sources.v1`, `g2p.settings.v1`, `g2p.lang`. Từ 1.6.0 khóa `g2p.library.v1` nằm trong **IndexedDB** `kutitplay/kv` (đọc vào bộ nhớ lúc mở; tự quay về localStorage ≈4,5 MB nếu không dùng được) | |

## Luồng phát (không đổi trong nâng cấp)
UI → `POST /api/session/play` (hàng đợi + loa) → service cấp token, gửi `SetAVTransportURI` + `Play` tới loa → loa kéo `/m/<token>.<ext>` từ service (Range, 64 KB/khối) → service poll trạng thái loa, tự phục hồi khi loa reset luồng (Home), tự rediscover khi cổng điều khiển đổi.
Quy tắc đã chứng minh: trạng thái "Playing" chỉ do loa báo; không giả trạng thái.

## Điểm yếu kiến trúc (so với mục tiêu §33 của yêu cầu)
1. `controller.js` gom ~10 trách nhiệm (khám phá loa, phát, phiên service, quét, hàng đợi, thông báo, kiểm thiết bị…). Phải tách **chỉ phần UI-facing**, không đụng đường phát.
2. UI gọi thẳng `controller` có chứa chi tiết giao thức → cần lớp "store + lệnh" mỏng giữa UI và controller.
3. Không có hệ thống chuỗi (i18n), token chủ đề chỉ là vài biến CSS, màn hình dựng bằng `h()` rải rác.
4. (Đã giải quyết ở 1.6.0 bằng IndexedDB, ≈64 MB; còn ghi cả khối, chưa đo trên TV.) Trước đó chỉ mục ở `localStorage` (giới hạn ~16.000 bài). Cần cơ chế lưu có phiên bản/sao lưu/ghi nguyên tử (§29) — lựa chọn: tệp qua `tizen.filesystem` hoặc IndexedDB (**chưa đo trên S95B**).
5. Hai bản `core` (`src/core` và `app/core`) phải đồng bộ thủ công; hiện giống nhau (đã `diff`).
6. Mã dày đặc (dòng rất dài) — khó bảo trì; chỉ format lại khi sửa tệp đó.

## Ranh giới "không được phá"
`app/service/session.js`, `mediaserver.js` (phần `/m/`, `/api/serve`, `/api/session`), `app/core/{avtransport,upnp,ssdp,playback,range}.js`. Mọi thay đổi ở đây cần test hiện có vẫn xanh **và** kiểm lại trên JBL.

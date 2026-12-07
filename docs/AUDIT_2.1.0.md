# KutitPlay 2.1.0 — kiểm toán toàn diện (chỉ đọc, 07/12/2026)

Phạm vi: HEAD `111731f` (tag v2.1.0, `app/config.xml` 2.1.0). Không sửa mã, không commit/push/tag/release, không cài lên TV. Tệp này là sản phẩm duy nhất của đợt kiểm toán (chưa được commit).
Nguồn bằng chứng: tôi chạy `git status`, `git log`, `node --test test/` (349/349 đạt, ~16 s, **Node 26.13**), một benchmark thư viện trên Mac, và ba đợt đọc/PoC độc lập (bảo mật; phát nhạc/phiên phát; tài liệu/phát hành). Script PoC ở thư mục scratchpad của phiên (không nằm trong repo). **Chưa chạy gì trên Node 12 hay TV.**

Quy ước: **XÁC NHẬN** = có PoC/đầu ra chạy được; **NGHI NGỜ** = suy luận từ mã; **THIẾU KIỂM CHỨNG** = chưa có bằng chứng thực.

## 1. Tóm tắt điều hành
- Không có lỗi P0/P1. Lõi phát nhạc (UPnP, Cast, Loa TV) hoạt động và đã được người dùng xác nhận trên TV ở các tình huống chính; các đường bảo mật đã sửa ở 1.9.x không hồi quy.
- Rủi ro lớn nhất là **độ bền vận hành**, không phải thiếu tính năng: (1) phiên phát có 4 lỗi P2 đã tái hiện (phục hồi chồng, khóa phiên bị giữ, tự phát lại sau mất kết nối dài, chọn loa khác khi đang phát); (2) `/api/retire` cho phép bất kỳ trang web nào trên TV vô hiệu hóa dịch vụ vĩnh viễn (P2); (3) bộ test chỉ chạy trên Node 26, **chưa có chiến lược kiểm trên Node 12**.
- Tài liệu lệch nhau nhiều (thiếu README gốc, 8+ tài liệu mang số phiên bản cũ, vài khẳng định "TV VERIFIED" quá mức).
- Khuyến nghị: **B — cần ổn định hóa trước 2.2.0** (mục 10).

## 2. Ma trận hoàn thành tính năng
| Tính năng | Mã | Test tự động | Trên TV/loa thật | Ghi chú |
|---|---|---|---|---|
| UPnP/DLNA phát (JBL L75ms) | có | có | **có** (người dùng) | Home → tự phục hồi 4–6 s đã đo |
| Google Cast quét + phát | có | có (TLS giả) | **có** (JBL từ Mac + API từ TV + người dùng 04/12) | Thiếu: đổi UPnP↔Cast khi đang phát, app khác chiếm loa, FLAC hi-res hạ mẫu? |
| Loa TV (`<audio>`) | có | có (audio giả + Chromium thật) | **có** (người dùng 04/12, sau sửa lỗi Home) | Không có log/ảnh đính kèm bằng chứng; dừng khi Home (giới hạn thiết kế) |
| Hàng đợi/lặp/xáo/chuyển bài/tua/âm lượng | có | có | có (UPnP, người dùng) | Xem lỗi P2/P3 mục 5 |
| Thư viện, tìm kiếm, bìa nhúng | có | có | có (6.453 bài DLNA) | |
| Nguồn: USB | có | có | **có** | |
| Nguồn: DLNA | có | có | **có** (MinimServer/Synology, 6.453 bài) | >9.000 bài chưa kiểm |
| Nguồn: WebDAV | có | chỉ mô phỏng | **không** (chưa có NAS thật) | |
| Nguồn: Google Drive / OneDrive | có | máy chủ giả | đăng nhập tài khoản thật đã thử; **phát qua proxy sau bản sửa chưa xác nhận** | |
| Sao lưu/khôi phục (điện thoại) | có | có | một phần | Xem S-2 |
| Giao diện Typography + OLED | có | có | một phần (người dùng) | |

## 3. Ma trận kiểm chứng phần cứng thật
Bằng chứng hiện có đều là **lời xác nhận của người dùng trong chat được ghi vào tài liệu**, không phải log/ghi âm/ảnh. Số đo thật trên TV: tốc độ đọc USB, heap giao diện 10–26 MB, độ trễ Play→Playing 3–5 s, gián đoạn Home 4–6 s, thư viện 6.453 bài ~3,2 MB. **Chưa đo trên TV:** RAM native, CPU, soak dài, >16.000 bài, nhiều loa, IndexedDB 30.000 bài (chỉ đo trình duyệt Mac), Node 12.

## 4. Ma trận định dạng âm thanh
Mọi định dạng gửi **nguyên byte** (không chuyển mã). Không có khẳng định bit-perfect trong tài liệu (đúng); bằng chứng duy nhất là SHA-256 byte gửi đi.
| Định dạng | Mã (MIME/thẻ) | Test tự động | Nghe trên loa thật | Cast/Loa TV chấp nhận |
|---|---|---|---|---|
| MP3 | có | tệp thật | **có** 128 kbps | có |
| AAC (ADTS) | MIME + tần số/kênh | tệp thật | chưa | có |
| M4A (AAC) | có (hộp MP4) | tệp thật | chưa | có |
| ALAC | đọc codec; **không có chặn/cảnh báo** | tệp thật | chưa; JBL không khai báo ALAC | gửi `audio/mp4` — có thể lỗi âm thầm |
| FLAC | có | nhiều | **có** 16/44.1, 24/44.1, 24/192 (24/48 chỉ kiểm byte) | có |
| WAV | có | có | chỉ âm thử 3 s 440 Hz; **nhạc thật chưa** | có |
| OGG Vorbis | có | chỉ tổng hợp | chưa | có |
| Opus | có | chỉ tổng hợp | chưa | có |
| DSF | có | có | **có** DSD64 (UPnP); DSD128+ chưa | Cast/Loa TV từ chối (đúng thiết kế) |
| DFF | có | chỉ tổng hợp | chưa; loa nhận `x-dff` chưa rõ | từ chối |
| WMA | quét được nhưng MIME `octet-stream` | — | chưa | từ chối; tài liệu không nói rõ |
| AIFF | JBL khai báo nhưng **không được quét** (không có đuôi `aiff`) | — | — | — |

## 5. Lỗi nghiêm trọng và nợ kỹ thuật (phiên phát/giao diện)
Tất cả XÁC NHẬN bằng script tái hiện chạy trên mô-đun thật với renderer giả, trừ khi ghi khác. File: `app/service/session.js` (S), `src/core/localdriver.js` (D), `app/controller.js` (C), `app/service/localplayer.js` (LP), `src/core/queue.js` (Q).

| ID | Mức | Vấn đề | Dự kiến đúng / Cách sửa / Test |
|---|---|---|---|
| P2-1 | P2 | `select()` (C:79) khi đang có phiên **không dừng loa cũ**; `_syncPb` gán trạng thái "mất kết nối" của loa cũ cho **loa mới** (`setAvailable(selected,false)`). Loa Local sẽ im còn session vẫn `playing` rồi "disconnected" sau ~8 s. *(đọc mã, chưa chạy controller)* | Chọn loa khác phải gửi `stop` cho phiên cũ trước, hoặc gắn poll với udn lúc bắt đầu. Test controller: select sau khi mode='session' → có `stop`, không gọi `setAvailable(other)` |
| P2-2 | P2 | 'disconnected' giữ `desired='playing'` vô hạn; sau 12 h loa trở lại → `recover()` tự phát lại từ vị trí cũ (kể cả Loa TV khi mở app, âm lượng đầy) | Giới hạn ~2–5 phút, sau đó `desired='stopped'` và cần người dùng Play; giữ grace 6 s cho Home. Test đồng hồ giả: 10 phút mất kết nối rồi trở lại → không `setUri/play` |
| P2-3 | P2 | S tick nhánh STOPPED: ngoại lệ 15 s chỉ cho `preparing`, không cho `recovering` → `recover()` gọi lại mỗi nhịp backoff, đốt hết 5 lần dù loa chỉ khởi động chậm (Cast tới 11 s) | Mở rộng ngoại lệ cho cả `recovering`. Test: loa báo STOPPED 2,5 s sau Play → đúng 1 lần phục hồi |
| P2-4 | P2 | Tick treo (loa không trả lời, tới 2×6 s) giữ khóa; lệnh xếp hàng chạy sau khi UI đã bỏ cuộc (12 s) → bấm Next hai lần nhảy hai bài | Lệnh người dùng ưu tiên hơn tick / hủy lệnh quá hạn; timeout ngắn cho tick. Test: transportInfo treo + `next()` ×2 → một lần tiến |
| P2-5 | P2 | D `once()`: `stop()` chỉ đặt cờ; `sync()` đang bay trả về sau đó vẫn `apply()` (load/resume) → `<audio>` có thể **phát sau khi đã bỏ chọn Loa TV** | Kiểm `stopped` sau mỗi `await` trước apply/ack; `stop()` nên pause audio. Test: sync trả sau stop → `audio.src===''` |
| P3-6 | P3 | UI nạp lại: driver (applied=0) áp lệnh cũ ≤12 s của hộp thư | Bỏ lệnh ở lần sync đầu hoặc hub bỏ lệnh >3 s |
| P3-7 | P3 | LP `play()` (nhánh có `pending`) không gọi `gone()` → chặn khóa phiên đủ 12 s khi chưa có UI | Gọi `gone()` trước hoặc timeout 3 s |
| P3-8 | P3 | Q `next()` lặp-tất cả+xáo: 33,6% lần quay vòng (hàng 3 bài) phát lại đúng bài vừa phát | Sau `_rebuild()` hoán đổi nếu `order[0]` trùng bài trước |
| P3-9 | P3 | `app/ui.css:46` dùng `inset:0`; **Chromium 85 chưa hỗ trợ** (1.9.1 chỉ sửa Typography/Gallery) — XÁC NHẬN bằng grep | Thay bằng top/left/right/bottom:0; test CSS quét `inset:` ở mọi CSS |
| S1 | P2 | *NGHI NGỜ:* UI không gắn lại phiên đang chạy của dịch vụ sau khi app khởi động lại (`mode` chỉ đặt trong `_sessionPlay`) → UI hiện Idle trong khi nhạc vẫn phát | Lúc khởi động `GET /api/session`, nếu không idle thì nhận lại |
| S2 | P3 | *NGHI NGỜ:* `ensureService()` chấp nhận dịch vụ đã `retired` đang cache | Coi `retired:true` là miss |
| S3 | P3 | *NGHI NGỜ:* `endOfTrack()` (`lastGoodPos>=dur-4`) sai khi tick bị trễ/độ dài thẻ lệch >4 s/bài <4 s | Dùng thêm vị trí cuối, `idleReason FINISHED` (Cast) |
| S4 | P3 | *NGHI NGỜ:* Stop của người dùng không tới được TV (UI đóng băng) bị "nhận lại" sau 8 s | Hiếm; ghi nhận |
| S5 | P3 | *NGHI NGỜ:* app khác chiếm loa Cast → phiên khởi chạy lại tối đa 5 lần, đá người kia ra | Thấy appId lạ → `desired='stopped'` |

Đã kiểm và ổn: hub epoch/ack, thay thế lệnh khi load/stop, rò rỉ socket TLS khi đổi loa, giải phóng token, vòng lặp backoff không vô hạn, grace 6 s (tạo chỉ ở chuyển stale→fresh), driver "kick" không chống lại pause/stop/hết bài/lỗi.

## 6. Phát hiện bảo mật (không có P0/P1; không hồi quy so với 1.9.x)
| ID | Mức | Loại | Mô tả | Cách sửa / test |
|---|---|---|---|---|
| K-1 | **P2** | XÁC NHẬN (PoC) | `POST /api/retire` với `text/plain`, `Origin` ngoài, `Host: 127.0.0.1` → 200; sau đó mọi lệnh phiên trả 500 "retired" vĩnh viễn (`mediaserver.js` `api()`). Một trang web mở trong trình duyệt TV gửi được qua `fetch(..., {mode:'no-cors'})` | Bí mật theo lần khởi động trong header tùy biến (buộc preflight) cho mọi POST trạng thái; `retire` chỉ nhận khi `instance` khác. Test: POST thiếu header → 403 trên `/api/retire`, `/api/session/*`, `/api/cloud/*`, `/api/backup/*`, `/api/local/sync` |
| K-2 | P3 | NGHI NGỜ (một phần PoC) | Cùng lỗ hổng cho phép giả trạng thái Loa TV và mở phiên Cast/UPnP (ghi, không đọc được); không thể ack vì `epoch` không đọc được | Như K-1 |
| K-3 | P3 | XÁC NHẬN | `castv2.js` `Deframer.feed()` bậc hai: khung 900 KB chia 1 byte = **27,2 s**, 16 byte = 1,6 s, 1 KB = 0,026 s (đo trên Mac) | Danh sách mảnh + tổng độ dài, chỉ ghép khi đủ. Test: khung 250 KB chia 1 byte < 300 ms |
| K-4 | P3 | XÁC NHẬN | `queue.js add()` O(n), không giới hạn: 120k bài → 346 ms chặn vòng lặp một lần gọi | Set + trần ~20k, trả 413 |
| K-5 | P3 | XÁC NHẬN | Số token tối đa thực tế 65, tài liệu nói 64 | Loại bỏ sau khi thêm; test `tokens.size<=maxTokens` |
| K-6 | P3 | NGHI NGỜ | IP loa Cast/UPnP không bị giới hạn LAN; `controlUrl` không gắn với `ren.ip`, cho phép 127.0.0.1 | Chỉ RFC1918 cùng /24, host `controlUrl`=`ren.ip`, chặn 127.x |
| K-7 | P3 | XÁC NHẬN (danh sách) | `netguard.blockedHost` chỉ so khớp ký tự: không chặn `localhost.localdomain`, `ip6-*`, DNS trỏ về loopback | Hook `lookup` ở thời điểm kết nối + mở rộng danh sách |
| S-1…S-5 | P3 | NGHI NGỜ | URL `remote` ban đầu không qua netguard; khôi phục sao lưu không kiểm trường (SEC-8 cũ); `.then(ok,fail)` trong `proxyRemote` có thể thành unhandled rejection; `readdirSync` mỗi yêu cầu `/m`; tên WebDAV chứa `/` hoặc `..` | Xem báo cáo gốc; mỗi mục kèm test hồi quy ở mục 9 |
Đã biết và còn mở (không hồi quy): không giới hạn số kết nối/`requestTimeout` trên Node 12 (SEC-4), không CSP cho trang điện thoại (SEC-6), POST không yêu cầu JSON (SEC-2b — nay gộp vào K-1), thiết bị Cast/DLNA giả mạo trong LAN.
Đã kiểm ổn: giới hạn đường dẫn (`../`, symlink, NUL, `%2e%2e`), Range (không sập), hạn token (410), thân quá lớn (413), 100k buffer ngẫu nhiên qua mDNS/CASTV2 (0 lỗi), `cloudsvc`/`backupsvc`/`artsvc` giới hạn kích thước và host.

## 7. Hiệu năng
**Đo (Mac, benchmark tôi chạy; KHÔNG phải TV):**
| Số bài | Sắp xếp toàn bộ | Tìm trúng | Lưu chỉ mục | Heap |
|---|---|---|---|---|
| 6.500 | 3 ms | 3 ms | 8 ms (1,1 MB) | 17 MB |
| 15.000 | 8 ms | 6 ms | 17 ms (2,6 MB) | 29 MB |
| 30.000 | 10 ms | 13 ms | **bị từ chối** (quá trần localStorage ~4,5 MB) | 67 MB |
**Đo trên TV:** 6.453 bài DLNA (~500 B/bài, không treo), heap giao diện 20,7 MB, khởi động 6,7–9,9 s. **Ước lượng:** TV chậm ~×8 so với Mac (RELEASE_AUDIT) → 30.000 bài ~80–100 ms sắp xếp. **Chưa đo:** 15.000/30.000 bài trên TV với IndexedDB, bộ nhớ native, CPU, soak dài, lưới album nhiều ảnh. `library.test.js:28` chạy 25.000 bài nhưng chấp nhận cả kết quả `ok` lẫn `too-large` nên **không khẳng định gì**. Lưu ý: nếu IndexedDB không dùng được và rơi về localStorage, thư viện >~16.000 bài không lưu được (báo "quá lớn").

## 8. Tính tương thích Node 12 / Chromium 85 và chiến lược kiểm
- Mã dịch vụ + lõi: không có `?.`, `??`, `replaceAll`, `.at()`, `Object.hasOwn`, `fs.rm`, `AbortController`, `||=`. Literal BigInt ở `tags.js:63` hợp lệ trên Node 12 (bộ phân tích ES2019 của acorn báo nhầm). Giao diện: không có `.at()`, `findLast`, `structuredClone`; **ngoại lệ CSS `inset` (P3-9)**.
- **Khoảng trống:** không công cụ nào trong repo chạy kiểm cú pháp Node 12 (lệnh acorn chỉ nằm trong ghi chú), không CI, các script build chạy `node --test` trên Node máy dev (26) và giấu đầu ra. "Node 26 đạt" **không** bảo đảm Node 12.
- **Chiến lược đề xuất (tái lập được):** (a) script `scripts/check-syntax.sh` chạy acorn ES2019 cho `app/service`, `src/core` (cho phép BigInt) và ES2020 cho giao diện, gọi trong `build-*.sh`; (b) chạy `test/` bằng Node 12.16.3 chính thức (nvm/Docker/`n`) cho tập con thuần Node (service, session, castplayer, localhub, mdns, castv2) — cần cố định phiên bản dev dependency vì `node:test` **không có trên Node 12**: cần một runner tối giản hoặc xuất các test sang `assert` thuần; (c) trên TV: `sdb forward` + một bộ smoke script gọi API (`/api/status`, `/api/session/play` với renderer `local`, `/api/cast/scan`) đã dùng thủ công trong phiên làm việc, nên được đưa vào `scripts/` và `TV_TEST_CHECKLIST` 2.x.

## 9. Tài liệu không nhất quán (XÁC NHẬN)
1. **Không có `README.md` gốc** (chỉ `docs/README.md`).
2. Lỗi thời theo phiên bản/số test: `RELEASE_NOTES.md` (1.6.1, 105 test, không có 1.7–2.1), `INSTALL.md` (1.0.0/1.6.1; **dòng 30 ghi IP LAN riêng của TV** trong tài liệu công khai), `BUILD_YOURSELF.md:25` (1.6.1), `TEST_REPORT.md` (dừng ở 1.8.2; không có 277/332/349; nhắc zh/ko đã bỏ ở 1.9.0), `CURRENT_ARCHITECTURE.md`/`MASTER_UPGRADE_PLAN.md` (113 test), `ROADMAP.md` (liệt kê việc đã xong, không có Cast/Loa TV), `PERFORMANCE.md` (đo 1.0.0), `PLATFORM_CAPABILITY_MATRIX.md` và `CAPABILITY_MATRIX.md` (trùng và mâu thuẫn).
3. Mâu thuẫn nội dung: `KNOWN_LIMITATIONS.md` dòng 20–23, 33 (nói chưa đọc thẻ M4A/OGG, bìa chưa hiển thị, trần 16.000 bài, Drive/OneDrive chưa thử — đều sai so với CHANGELOG); `CLOUD_SETUP.md` dòng 22, 25–26 ("service phải v5", hiện v9; "không có bìa đám mây"); `FEATURE_IMPLEMENTATION_STATUS.md` tiêu đề "2.0.0" nhưng có dòng 2.1.0, câu bị lặp ở dòng ~71, "1.9.1 đã cài" còn nằm ở mục việc mở.
4. **Khẳng định "TV VERIFIED" quá mức:** WAV (dòng 52) chỉ có âm thử 3 s; Cast/Loa TV/Gallery/DLNA dựa trên lời người dùng, không log/ảnh, và mục Cast tự ghi "chưa rõ có hạ mẫu". Không có chỗ nào khẳng định bit-perfect (đúng).
5. `TV_TEST_CHECKLIST.md`: "chưa có dòng nào được chạy", nhắm 1.1.0, không có hàng cho Cast/Loa TV/2.x; `TEST_REPORT.md` có hàng 8.2 xuất hiện hai lần kết quả khác nhau.
6. Tệp lưu trữ nên chuyển vào `docs/archive/`: CHECKPOINT 11-28/11-30/12-01, PHASE*_STATUS, PHASE1, MASTER_UPGRADE_PLAN, CURRENT_ARCHITECTURE, PLATFORM_CAPABILITY_MATRIX, UI_*_AUDIT, PARITY_GAP, ANDROID_FEATURE_PARITY; `docs/qin_audit/` **không liên quan KutitPlay** (kiểm toán Android) và đang untracked.
7. Script phát hành: không kiểm tag khớp `config.xml`, cây sạch, số phiên bản trong tài liệu; `build-release.sh` không có rào chắn email/DUID (chỉ bản unsigned có); `app/core` ↔ `src/core` đồng bộ nhờ sao chép lúc dựng, hiện giống hệt nhau.
8. Mã có ALAC/WMA/AIFF nhưng không cảnh báo người dùng (xem mục 4).

## 10. Kế hoạch hành động ưu tiên
**P0 (chặn 2.2.0):** *không có*.
**P1 (làm trước tính năng mới):**
1. K-1: bí mật theo lần khởi động + header tùy biến cho mọi POST trạng thái (kèm test thiếu header → 403, UI cập nhật cùng lúc).
2. P2-1, P2-2, P2-3, P2-4, P2-5 (phiên phát và driver) cùng 5 test hồi quy đã nêu.
3. Chiến lược Node 12: `check-syntax.sh` trong build + chạy tập con test trên Node 12.16.3 thật; thêm smoke script TV vào `scripts/`.
4. Tài liệu: README gốc, sửa các khẳng định "TV VERIFIED" quá mức (WAV), đồng bộ số phiên bản/test, xóa IP riêng khỏi INSTALL.md.
**P2:** S1 (gắn lại phiên khi khởi động UI) và S2; K-3, K-4, K-6, K-7; P3-9 (`inset`); rào chắn ALAC/WMA/AIFF (cảnh báo trước khi phát); validate khôi phục sao lưu (S-2); cập nhật `TEST_REPORT`, `KNOWN_LIMITATIONS`, `CLOUD_SETUP`, `PERFORMANCE`.
**P3:** P3-6, P3-7, P3-8, K-5, S-3…S-5, S3–S5; lưu trữ tài liệu cũ; script build kiểm tag/cây sạch/email; giới hạn kết nối + `requestTimeout`; CSP trang điện thoại.
**Kiểm chứng thực còn thiếu (cần người dùng + phần cứng):** WebDAV với NAS thật; phát Drive/OneDrive sau bản sửa; M4A/ALAC/OGG/Opus/DFF/WAV nhạc thật trên loa thật; đổi UPnP↔Cast↔Loa TV khi đang phát; Cast bị app khác chiếm; TV vào standby khi đang phát; 15.000/30.000 bài trên TV; soak dài; đo RAM/CPU native.

## 11. Tiêu chí chấp nhận đề xuất cho 2.2.0
1. Không còn lỗi P2 mở ở phiên phát/K-1; mỗi lỗi có test hồi quy đạt.
2. `check-syntax.sh` đạt và tập test thuần Node chạy xanh trên **Node 12.16.3 thật**; build script dừng khi một trong hai hỏng.
3. Smoke test TV (API qua `sdb forward`) đạt cho ba đích phát, kèm log lưu trong `docs/` (có ngày, phiên bản).
4. Kịch bản thủ công trên TV có biên bản: chọn loa khác khi đang phát (3×3 cặp), Home/quay lại, standby, mất mạng/loa tắt-bật, hàng đợi lặp+xáo qua nhiều vòng.
5. Tài liệu: có README gốc; mọi tài liệu còn lại khớp phiên bản/số test/trạng thái kiểm chứng; mọi "VERIFIED" ghi rõ nguồn bằng chứng và mức (người dùng báo / log / đo).
6. Ma trận định dạng: mỗi định dạng ghi đúng một trong "chưa nghe / đã nghe (loa, ngày)"; ALAC/WMA/AIFF có hành vi rõ ràng.
7. Đo trên TV (không ước lượng) cho 15.000 bài (IndexedDB) trước khi nâng trần được quảng bá.

## 12. Kết luận: **B — cần ổn định hóa trước 2.2.0**
Không có lỗi chặn (P0/P1) và các tính năng chính đã được người dùng xác nhận trên TV, nên không thuộc loại C. Nhưng có năm lỗi P2 trong lõi phát/driver (đã tái hiện), một lỗi P2 bảo mật làm vô hiệu dịch vụ từ trang web, và không có cách kiểm trên Node 12 — nên thêm tính năng ngay sẽ chồng nợ lên nền chưa được kiểm trên runtime thật.
**Tập hành động nhỏ nhất để thành trình phát Hi-Fi đáng tin cậy:** (1) sửa K-1; (2) sửa P2-1…P2-5; (3) dựng kiểm Node 12 + smoke TV; (4) làm tài liệu trung thực (README gốc, sửa khẳng định quá mức); (5) chạy bộ kịch bản TV của tiêu chí 4 một lần và ghi biên bản.


## Cập nhật 07/12/2026 — đã xử lý (chưa commit)
Đã sửa trong mã và có test: K-1, K-3, K-4, K-5, K-6, K-7, S1, S2, S-2, P2-1…P2-5, P3-7, P3-8, ALAC/WMA với Loa TV/Cast, công cụ Node 12. Đợt sau đã sửa thêm: S-1, S-3, S-4, S-5, P3-6, SEC-4, SEC-6. Sau đó: S3, S5 (có test), CSP giao diện TV. Còn mở: S4 (hiếm, chỉ ghi nhận). Chi tiết: `CHANGELOG.md`.

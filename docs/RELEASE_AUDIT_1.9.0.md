# Báo cáo kiểm toán phát hành KutitPlay 1.9.0 (audit + hardening)

Ngày: 01/12/2026. Phạm vi: **audit + gia cố**, không thiết kế lại, không thêm tính năng. Trong đợt này **không** ký gói, **không** dùng chứng chỉ cá nhân, **không** cài lên TV, **không** push, **không** tạo tag/release, **không** commit. Mọi thay đổi nằm trong working tree (chưa commit).

Nhãn bằng chứng dùng trong báo cáo: **PoC** = tái hiện bằng script chạy module thật (loa/mạng giả); **ĐỌC MÃ** = suy ra từ mã, chưa tái hiện; **NGHI NGỜ** = chưa chứng minh. Ba tác tử đọc mã (playback, bảo mật, ảnh bìa + hiệu năng) làm việc chỉ-đọc; tôi **chạy lại chính PoC của họ** (hoặc tự viết lại) trước khi sửa bất cứ thứ gì, và gắn nhãn NGHI NGỜ cho điều chưa chứng minh.

## 1. Commit/tag đã audit
| | |
|---|---|
| Nhánh | `main` |
| Commit | `90782d3825930face16dae6be7df77227bb5e5b2` "KutitPlay 1.9.0" (2026-11-30 22:08 +07) |
| Tag `v1.9.0` | tag có chú thích `619ecc8…` trỏ tới `90782d3…` (khớp `HEAD` và `origin/main`) |
| Release GitHub | `v1.9.0`, không nháp, không pre-release, là bản mới nhất; target `main` |
| Phiên bản khai báo | `app/config.xml` `version="1.9.0"`; `CHANGELOG.md` mục `## 1.9.0` |

## 2. Git status ban đầu
`?? docs/CHECKPOINT_2026-11-30.md` (tệp checkpoint cũ, chưa theo dõi, cố ý không đưa vào commit 1.9.0; nay đã lỗi thời — thay bằng `CHECKPOINT_2026-12-01.md`). Không có thay đổi nào khác chưa commit. Không có dữ liệu nào bị ghi đè hay reset.

## 3. Kết quả test
| Thời điểm | Tổng | Đạt | Lỗi | Thời gian |
|---|---|---|---|---|
| Đầu đợt (đúng mã tag, `node --test test/`) | 263 | 263 | 0 | 13,9 s |
| Sau sửa lỗi, 3 lần liên tiếp | 276 | 276 ×3 | 0 | 14,0 s ×3 |
| Cuối đợt (đủ 14 test mới) | 277 | 277 | 0 | 14,0 s |

- Môi trường: **Node v26.13.0** trên Mac. **TV chạy Node 12.16.3** → các test **chưa từng chạy trên Node 12**. Bù đắp: phân tích cú pháp bằng acorn (ES2019) cho `app/service` + `src/core` + `app/core` (ngoại trừ BigInt literal `32n` trong `core/tags.js`, hợp lệ trên Node 12 và có từ 1.6.1) và quét API (`replaceAll`, `.at()`, `AbortController` ở dịch vụ, `structuredClone`, `Object.hasOwn`…): sạch. Giao diện (Chromium 85) phân tích ES2020: sạch. Đây chỉ là bằng chứng gián tiếp.
- **Test phụ thuộc thời gian thật hoặc môi trường giả:** `session`/`service-session`/`service-remote`/`playback`/`oled`/`perf` dùng loa UPnP giả (`test/helpers.js`) và hẹn giờ thật; `cloud`/`backup`/`artsearch`/`webdav` dùng máy chủ HTTP giả; `idbstore` dùng IndexedDB giả. Không test nào gọi mạng ngoài hay thiết bị thật.
- **Flaky:** 4 lần chạy liên tiếp nguyên bộ không lỗi (1 ở mã tag, 3 sau sửa). Có **một** lần `scripts/build-release.sh` báo "unit tests failed" khi chạy ngay sau `build-unsigned.sh` trong cùng phút; chạy lại bộ test đạt ngay. Nguyên nhân **chưa xác định** (nghi: test khôi phục có hẹn giờ thật khi máy bận; checkpoint cũ cũng ghi một lần tương tự). Lưu ý: cả hai script build chạy bộ test trước nên một lần flaky sẽ chặn build.

## 4. Vấn đề tìm thấy (P0 = hỏng dữ liệu/sập/kẹt phát; P1 = hành vi sai người dùng sẽ gặp hoặc lộ bí mật theo đường thực tế; P2 = ca biên/gia cố; P3 = vệ sinh)
**Không có P0.** Không phát hiện bí mật bị lộ ra UI/API/log/sao lưu (đã thử bằng bí mật giả). **Không phát hiện hồi quy do 1.9.0 gây ra**: các lỗi P1/P2 dưới đây đều có sẵn từ các bản trước (mã `session.js`, `controller.js`, `mediaserver.js`, `covers`/`library` về cơ bản không đổi ở 1.9.0); riêng S-1 nằm trong CSS mới của 1.9.0.

### Phát nhạc (PoC với loa giả; chưa kiểm trên TV/JBL)
| ID | Mức | Mô tả | Nguyên nhân (tệp:dòng) | Trạng thái |
|---|---|---|---|---|
| F1 | P1 | Chọn/bắt đầu phát trên **loa khác** không dừng loa cũ (loa cũ vẫn PLAYING) | `session.js` `start()` đổi renderer không gửi Stop | **ĐÃ SỬA** |
| F2 | P1 | Bài không đọc được (hoặc quá nhiều lần phục hồi) làm hàng đợi dừng và **lỗi biến mất sau 1 tick** (`error`→`stopped`) | `session.js` nhánh `STOPPED` ghi đè `status` | **ĐÃ SỬA** (giữ `error` + thông báo; không tự bỏ qua bài lỗi — đó là thay đổi hành vi) |
| F3 | P1 | Loa ở `PAUSED_PLAYBACK` ngay sau Play đầu → **kẹt "preparing" mãi** | nhánh PAUSED không có hạn 15 s như nhánh STOPPED | **ĐÃ SỬA** (phục hồi sau 15 s, có giới hạn `maxRecoveries`) |
| F4 | P1 | Dịch vụ khởi động lại (`status:'idle'`) mà UI **vẫn hiện Playing** | `controller.js` `_syncPb` không ánh xạ `idle` | **ĐÃ SỬA** (idle → Stopped). Phần "thăm dò lại dịch vụ sau nhiều lần lỗi" **chưa làm** (xem 7) |
| F5 | P2 | Lệnh tua khôi phục bị loa từ chối (701) → bài **phát lại từ đầu** | `pendingSeek` xóa trước khi tua, 701 không thử lại | **ĐÃ SỬA** (thử lại tối đa 3 lần) |
| F6 | P2 | Tua của người dùng ngay sau Play khôi phục **bị tua cũ ghi đè** | `seekTo` không xóa `pendingSeek` | **ĐÃ SỬA** |
| F7 | P2 | Loa báo thời lượng sai/không báo → mỗi lần hết bài bị coi là "dừng sớm" và phát lại | `session.js` `endOfTrack()` | NGHI NGỜ, **chưa sửa** |
| F8 | P2 | Bắt đầu phát chậm (> 12 s) làm UI báo lỗi trong khi dịch vụ vẫn phát | hạn 12 s của `_svcPost` < thời gian tối đa của `start` | NGHI NGỜ, **chưa sửa** |
| F9 | P3 | Xáo + lặp tất cả: lần xáo lại ở cuối vòng có thể phát lại đúng bài vừa xong (≈1/n; PoC 277/4788) | `queue.js` `_rebuild()` | **chưa sửa** |
| F10 | P3 | `bytes=0-<số rất lớn>` trả 416 thay vì kẹp theo RFC | `core/range.js` | **chưa sửa** |
| F11 | P3 | `/media` gửi header trước khi mở tệp → lỗi quyền/tệp biến mất là ngắt kết nối thay vì 404/500 | `mediaserver.js` | **chưa sửa** (ĐỌC MÃ) |
| F12 | P3 | `tick` tạm dừng lại loa khi người dùng phát tiếp trực tiếp trên loa lúc app đang "paused" | `session.js` | **chưa sửa** (ĐỌC MÃ) |

### Ảnh bìa
| ID | Mức | Mô tả | Trạng thái |
|---|---|---|---|
| C1 | P2 | Ô album/thư mục/nguồn chọn bài **đã bị ẩn** (`none`) làm bìa → ô trống dù bài khác có ảnh (PoC: p1 ẩn, p2 có ảnh nhúng → ô trống) | **ĐÃ SỬA** (vị từ ba trạng thái `true/false/undefined`; `Controller.coverState`) |
| C2 | P2 | Lưu thất bại (bộ nhớ đầy) vẫn báo "Đã đặt ảnh bìa", mất khi mở lại | **ĐÃ SỬA** (cảnh báo 8 s) |
| C3 | P2 | "Bỏ ảnh bìa đã chọn" từ một bài âm thầm xóa ảnh của **cả album/thư mục** | **ĐÃ SỬA** (thông báo nêu phạm vi) |
| C4 | P2 | Với 500 ảnh bìa đã chọn + 20.000 bài, `albums()` có `has` mất 97 ms (vs 4 ms), ước ~0,8 s trên TV mỗi lần đổi thư viện/bìa | **chưa sửa** (xem 7) |
| C5 | P3 | Khóa thư mục `d:<src>:<dir>` mơ hồ khi mã nguồn là tiền tố của mã khác | **chưa sửa** (đổi khóa cần di trú dữ liệu) |
| C6 | P3 | Đường dẫn NFC/NFD khác nhau → khóa thư mục khác nhau | **chưa sửa** |
| C7 | P3 | Ảnh theo bài của tệp bị đổi tên/di chuyển thành "mồ côi", vẫn tính vào giới hạn 5.000 | **chưa sửa** |

### Bảo mật / mạng (PoC trên Node 26, dịch vụ thật trên loopback)
| ID | Mức | Mô tả | Trạng thái |
|---|---|---|---|
| SEC-1 | P1* | Proxy `/m/<token>` **theo chuyển hướng tới 127.0.0.1/localhost/link-local** (PoC lấy được `/api/cloud/tokens` và `/api/log`); gửi Basic/Bearer cho cùng host khác scheme/cổng. (*P1 nếu có máy chủ WebDAV độc hại/MITM http và biết token; còn lại P2) | **ĐÃ SỬA** (`core/netguard.js`; thông tin đăng nhập chỉ gửi cùng **origin**; áp dụng cho `mediaserver.js` và `cloudsvc.js`) |
| SEC-2 | P2 | `/api/*` không kiểm `Host` (DNS rebinding) | **ĐÃ SỬA** (403 `bad host`) |
| SEC-2b | P2 | `/api/*` POST không bắt buộc `Content-Type: application/json` (trang độc hại mở trong trình duyệt của chính TV vẫn gửi POST `text/plain` có tác dụng phụ; không đọc được phản hồi) | **chưa sửa** (xem 7) |
| SEC-3 | P2 | Thân JSON `null`/`[]`/`"x"`/`123` làm treo yêu cầu ở trang thiết lập đám mây (Node 12: cảnh báo + treo; Node ≥ 15: sập) | **ĐÃ SỬA** |
| SEC-4 | P2 | Không giới hạn số kết nối/socket chậm từ LAN (300 socket nửa chừng được nhận; rảnh 10 phút) | **chưa sửa** |
| SEC-5 | P3 | Mỗi yêu cầu stream thêm 3 listener `once` vào socket keep-alive | NGHI NGỜ (chưa chạy), **chưa sửa** |
| SEC-6 | P3 | Trang điện thoại (cloud/restore) không có CSP/`X-Frame-Options` | **chưa sửa** |
| SEC-7 | P3 | Tải sao lưu lặp lại được 10 phút (chú thích nói "một lần") | **ĐÃ SỬA** (sửa chú thích) |
| SEC-8 | P3 | Khôi phục nhập nguồn từ tệp điện thoại không kiểm tra trường (cần người dùng xác nhận) | NGHI NGỜ, **chưa sửa** |
| SEC-9 | P3 | Danh sách cho phép ảnh bìa nhận mọi cổng (`https://x.dzcdn.net:22/…`) | **ĐÃ SỬA** |

### Giao diện / môi trường
| ID | Mức | Mô tả | Trạng thái |
|---|---|---|---|
| S-1 | P3 | Typography dùng thuộc tính CSS `inset` (Chromium 85 chưa hỗ trợ; vô hại vì ảnh đã đặt rộng/cao 100%) | **ĐÃ SỬA** (`left:0;top:0`). Classic còn 1 chỗ (từ 1.8.4, giữ nguyên theo quy tắc) |
| S-2 | P3 | Gallery: chữ phụ trên vệt sáng đĩa than ~4:1 (< 4,5:1); chữ trắng trên nút tím 4,35:1 | **chưa sửa** (cần ảnh chụp TV thật để quyết định; không đổi phong cách) |
| A-1 | P2 | Test chỉ chạy trên Node 26; chưa chạy trên Node 12 | **chưa giải quyết** (cần môi trường Node 12) |

## 5. Những vấn đề đã sửa
F1, F2, F3, F4, F5, F6; C1, C2, C3; SEC-1, SEC-2, SEC-3, SEC-7, SEC-9; S-1. Mỗi mục có: PoC tái hiện trước khi sửa, sửa tối thiểu, test hồi quy (`test/audit-playback.test.js` 6, `test/security.test.js` 5, `test/covers.test.js` +2, `test/skin.test.js` +1) và chạy lại toàn bộ `node --test test/`. Chi tiết mã: xem `CHANGELOG.md` mục "Chưa phát hành (sau 1.9.0)".
Hai test cũ (`service-remote`, `cloud`) cố ý dùng máy chủ giả **trên loopback** để thử việc bỏ thông tin đăng nhập khi chuyển hướng; chúng được cho phép chuyển hướng loopback bằng tùy chọn `redirectGuard: () => ''`, còn mặc định sản xuất chặn.

## 6. Những vấn đề chưa sửa và lý do
- **F7, F8, SEC-5, SEC-8:** chưa chứng minh được; sửa dựa trên phỏng đoán là "tối ưu theo cảm tính".
- **F9, F10, F11, F12, C5, C6, C7, SEC-6:** P3, rủi ro đổi hành vi hoặc dữ liệu (C5 cần di trú khóa) lớn hơn lợi ích; ghi vào `KNOWN_LIMITATIONS.md`.
- **C4:** chỉ đáng kể ở thư viện ≥ 20.000 bài kèm hàng trăm ảnh đã chọn; cách sửa (tập khóa tính sẵn trong `Covers`) đụng cấu trúc dữ liệu. Đề xuất cho đợt sau, kèm benchmark < 20 ms.
- **SEC-2b, SEC-4:** bắt buộc `Content-Type` làm đổi hợp đồng với mọi bên gọi (nhiều test và công cụ gọi POST không gửi header); giới hạn kết nối cần đo số kết nối thật trên TV. Cả hai cần thử trên thiết bị trước khi bật.
- **Phần còn lại của F4** (thăm dò lại dịch vụ và xóa `this.svc` khi mất): là thay đổi luồng điều khiển ở controller, chưa có bằng chứng ngoài mức logic.
- **S-2, A-1:** cần ảnh chụp TV thật / môi trường Node 12.

## 7. Đã kiểm tra nhưng không cần thay đổi
- **Release:** SHA-256 của hai tệp trên GitHub khớp tệp cục bộ (`0711869c…`); gói chưa ký giải nén ra **khớp từng byte** với `git archive v1.9.0` (`app/` trừ `lang/*.json`, và `core/` = `src/core/`); `app/core` = `src/core`; không có `.DS_Store`, `.md`, test, `.map`, `.wgt`, tệp chữ ký/chứng chỉ, email, `tizen:deviceid`, địa chỉ IP của máy dev, `DEBUG_URL`, `console.*` trong dịch vụ; `devSha:false`; URL cứng đều là nguồn hợp lệ. `config.xml` giữ nguyên mã gói. Quy trình `build-unsigned.sh` đã chạy đúng trên macOS ở bước phát hành và chạy lại cuối đợt này (có kiểm quyền riêng tư tự động); `build-release.sh` chỉ đọc mã (nó ký bằng chứng chỉ cá nhân nên **không chạy** trong audit).
- **Classic:** hàm dựng Đang phát **giống hệt 1.8.4** (so sánh mã, chỉ thêm 1 dòng rẽ nhánh theo skin); CSS khác 1.8.4 ở 3 quy tắc (bỏ phông CJK, hai quy tắc hộp tìm ảnh bìa); các nhánh trong `main/screens/libui` đều được rào bởi `skin.rich()`.
- **Typography/Gallery:** 7 ca dữ liệu rìa × 2 skin (tên bài rất dài, album dài, nghệ sĩ rất dài, tiếng Việt nhiều dấu, không metadata, nhiều metadata/DSD 384 kHz, không ảnh) — đáy luôn ≤ 1016 px, tiêu đề tự co 104→40 px không bị cắt, chữ chạy cho dòng quá dài.
- **Đổi skin:** 30 lần đổi (Gallery→Gốc→Typography) trong trình duyệt: trạng thái phát/hàng đợi/vị trí/âm lượng/xáo/lặp không đổi; **0** listener mới trên `document`/`window`; **0** `setInterval`; số node DOM (189) và liên kết CSS (1) giữ nguyên; mã `skin.js` không chạm controller/renderer. Giới hạn: không có loa trong trình duyệt xem trước nên chưa thử "đang phát thật" (BROWSER PREVIEW).
- **Playback:** fuzz 36.000 thao tác hàng đợi (0 vi phạm); Prev/Next ở hai đầu (lặp tắt/tất cả/một); kẹp và định dạng Seek; phân biệt hết bài/lỗi; chống tiến đôi; 701/705 chỉ thử lại ở SetURI/Play với back-off; đổi IP loa (cùng UDN); quay lại từ Home; Range 206/mở/hậu tố/đa dải/HEAD/tệp rỗng.
- **Bảo mật:** quyết định loopback chỉ dựa `remoteAddress` (kể cả `::ffff:`); token 96 bit từ `crypto`, hết hạn/dọn/giới hạn 64; đường dẫn (`..`, `%2e%2e`, NUL, tuyệt đối, symlink, thư mục anh em, thư mục); tệp biến mất giữa chừng không sập tiến trình; bí mật giả không xuất hiện ở log/API/lỗi/URL/trang điện thoại; danh sách cho phép ảnh chặn userinfo/hậu tố/IP/punycode/`http`; `defaultNet` của tìm ảnh không theo chuyển hướng và có giới hạn 512 KB/8 s.
- **Ảnh bìa:** ưu tiên bài > album > thư mục; `none` ẩn; lưu/tải khứ hồi; JSON hỏng/sai phiên bản → đặt lại rỗng; URL ngoài danh sách bị bỏ khi tải; giới hạn 5.000; khôi phục sao lưu kết thúc bằng tải lại trang nên bộ nhớ đệm không cũ; thư viện trùng tên album khác nghệ sĩ tách khóa đúng.
- **Hiệu năng (20.000 bài, 3 nguồn, 1.500 album; ms trên laptop, TV ≈ ×8 ước tính):** `upsert`×20.000 29 (230); `albums()` 6 (50); `artists()` 5; `folderChildren` ≤ 1,7; tìm kiếm 1 ký tự 29 (≈280); lưu 33 (≈265); tải 43 (≈340); chỉ mục tuần tự hóa 4,22 MB (**sát giới hạn 4,5 MB** của đường localStorage; đường IndexedDB 64 MB). Không phát hiện O(n²). Lưới hiện 10 ô/trang, danh sách 7 hàng nên không bao giờ có 20.000 hàng trong DOM. Mọi `setInterval` tạo một lần lúc khởi động và ảnh nạp qua `coverImg` có LRU 40 (hai điều này ĐỌC MÃ, không chạy trên TV).

## 8. Các chức năng chưa xác minh trên TV
Tất cả bản sửa của đợt này (chưa cài lên TV). Ngoài ra: đổi kiểu giao diện **khi đang phát nhạc thật**; chuyển loa khi đang phát; bài lỗi giữa hàng đợi; kẹt PAUSED sau Play; WebDAV với NAS thật; đăng nhập/phát Google Drive/OneDrive sau các bản sửa; sao lưu/khôi phục bằng điện thoại thật; lời bài hát và M4A/ALAC/AAC/OGG/Opus/DFF; quét DLNA > 9.000 bài; IndexedDB và hiệu năng thư viện lớn trên TV; độ tương phản trên OLED; hành vi khi khôi phục dữ liệu của người từng chọn zh/ko; **toàn bộ bộ test trên Node 12**; ảnh bìa thư mục/album hiện ở danh sách ngoài (đã cài, chưa có xác nhận riêng). Lỗi "bấm Home nhạc khựng vài giây" khớp giới hạn đã ghi (JBL tự reset luồng, phục hồi ≈4–6 s); chưa đo nguyên nhân vì dịch vụ bị khởi động lại bởi lần cài.

## 9. Đánh giá mức độ sẵn sàng phát hành
- **Bản 1.9.0 đã phát hành:** gói và release **nhất quán** (tag, phiên bản, SHA-256, nội dung gói = mã tag, không bí mật/hook). Không có P0, không có hồi quy do 1.9.0 gây ra, không lộ bí mật. Có **4 lỗi P1 phát nhạc có sẵn từ trước** (F1–F4) và 1 lỗ hổng chuyển hướng (SEC-1) chỉ khai thác được khi có máy chủ nhạc độc hại/MITM và biết token — rủi ro thấp trong mạng gia đình nhưng có thật.
- **Mã trong working tree** (chưa commit) sửa các mục P1/P2 có bằng chứng; test 277 mục (276 đạt liên tiếp 3 lần ở thời điểm đo; xem mục 10). **Khuyến nghị:** cài bản này lên TV, thử các mục ở mục 8, rồi mới quyết định phát hành bản vá (ví dụ 1.9.1). Chưa nên tuyên bố "hoàn thiện" vì phần lớn tính năng sau kiểm toán mới ở mức NODE TESTED, chưa chạy trên Node 12 hay TV.

## 10. Kết quả chạy cuối đợt
`node --test test/` → **277 tests, 277 pass, 0 fail, 14,0 s** (Node v26.13.0); `node scripts/i18n-check.js en` → OK; `scripts/build-unsigned.sh` (thư mục tạm) → dựng được, gói có `core/netguard.js`, 0 tệp chữ ký/chứng chỉ. Trạng thái git cuối: 25 tệp sửa + 6 tệp mới chưa commit (và checkpoint 11-30 cũ chưa theo dõi) (xem `CHECKPOINT_2026-12-01.md`).

# Trạng thái tính năng — KutitPlay 2.1.0 (Samsung S95B, Tizen 6.5) — đồng bộ ngày 07/12/2026 (sau kiểm toán `AUDIT_2.1.0.md`)

**Nhãn trạng thái (đọc kỹ, không suy diễn):**
- **TV VERIFIED** — người dùng xác nhận trên TV thật (S95B + JBL L75ms).
- **NODE TESTED** — có test tự động trên Node (dev dùng **Node 26**; TV chạy Node 12.16.3, **chưa chạy test trên Node 12**), chưa thử trên TV.
- **BROWSER PREVIEW** — xem/đo trong trình duyệt xem trước 1920×1080 (không có loa, không có dịch vụ nền thật).
- **MOCKED** — chỉ thử với máy chủ/loa/mạng giả.
- **NOT VERIFIED** — chưa thử, hoặc chưa có người xác nhận.
- **KNOWN LIMITATION** — giới hạn đã biết (nền tảng hoặc thiết kế), xem `KNOWN_LIMITATIONS.md`.

Ràng buộc giữ nguyên: TV tự làm giao diện, thư viện, quét USB, SSDP, UPnP/SOAP, máy chủ HTTP và phát tới loa mạng; gửi tệp gốc, **không chuyển mã**; không EQ, ReplayGain hay tuyên bố bit-perfect; không dùng Android box/PC/NAS làm trung gian phát.

## Phát nhạc và loa
| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Tìm/chọn loa UPnP, xác minh 6 mức, loa mặc định, đổi tên (tên có sẵn), quên loa | TV VERIFIED | Nhập tên loa bằng remote chưa hỗ trợ |
| Phát/Tạm dừng/Dừng/Trước/Sau/Tua/Lặp/Xáo/Âm lượng/Tắt tiếng/tắt-bật JBL/rút USB | TV VERIFIED | Từ các bản trước; không đổi ở 1.9.0 |
| Tự phục hồi khi loa ngắt luồng / bấm Home / đổi mạng (≈4–6 s) | TV VERIFIED + KNOWN LIMITATION | JBL tự reset luồng khi bấm Home (nhạc khựng vài giây rồi tiếp tục — người dùng quan sát lại ở 1.9.0); TV standby thì nhạc dừng |
| Thử lại tự động khi loa báo 701/705 | NODE TESTED | Chưa thử lại trên TV kể từ 1.4.1 |
| **Bản 1.9.1 (đã cài lên TV, chưa có xác nhận từng mục):** dừng loa cũ khi chuyển loa; giữ trạng thái `error`; phục hồi khi kẹt PAUSED sau Play; UI về Stopped khi dịch vụ khởi động lại; thử lại lệnh tua 701; tua người dùng thắng tua khôi phục | NODE TESTED (fake renderer) | 6 test hồi quy `test/audit-playback.test.js`; **NOT VERIFIED trên TV/JBL** (đã cài, chờ người dùng thử) |
| Thời lượng loa báo sai/không báo gây phát lại; yêu cầu phát chậm > 12 s; xáo+lặp tất cả phát lại đúng bài vừa xong | KNOWN LIMITATION (nghi ngờ, chưa chứng minh trên thiết bị) | Xem `KNOWN_LIMITATIONS.md` |
| Phát khi USB bị rút giữa chừng, tệp rất lớn, khởi động lại dịch vụ thật | NOT VERIFIED | Chỉ có test giả lập |
| Loa TV: phát bằng chính loa của TV qua `<audio>` trong giao diện, điều khiển bởi phiên phát của dịch vụ nền (service v9) | TV VERIFIED (người dùng, 04/12/2026) | Phát/tạm dừng/tua/chuyển bài/âm lượng/FLAC/DSD bị từ chối; Home rồi quay lại tự phát tiếp. 2.1.0. |
| Google Cast: quét (mDNS) và phát (CASTV2): chọn như loa thường; phát/tạm dừng/tua/âm lượng/chuyển bài từ USB; từ chối DSD; tệp gốc không chuyển mã | TV VERIFIED (người dùng xác nhận 04/12/2026: chọn loa, phát nhạc USB, điều khiển, thử FLAC hi-res, từ chối DSD) + thử thật trên JBL L75ms từ Mac và từ dịch vụ TV qua API + NODE TESTED (thiết bị Cast giả) | **NOT VERIFIED:** đổi qua lại UPnP↔Cast khi đang phát trên TV, khi ứng dụng khác chiếm loa Cast, FLAC hi-res có bị hạ mẫu không (người dùng báo OK, không rõ chi tiết); KNOWN LIMITATION: không phát DSD, JBL đôi khi hủy lần mở ứng dụng đầu (đã thử lại), chỉ ứng dụng nhận nhạc mặc định |

## Nguồn nhạc
| Nguồn | Trạng thái | Ghi chú |
|---|---|---|
| USB (đọc thẻ nhạc, quét tăng dần, bìa nhúng, mã codec) | TV VERIFIED | |
| DLNA/UPnP (MinimServer: 6.453 bài, 437 thư mục; quét, phát, tua, cây thư mục) | TV VERIFIED | Trần 9.000 bài (40.000 khi chỉ mục ở IndexedDB) — chưa quét > 9.000 bài thật |
| WebDAV (PROPFIND, Range, proxy có đăng nhập) | MOCKED | **Chưa thử với NAS thật** |
| Google Drive / OneDrive (đăng nhập qua QR trên điện thoại, quét, phát) | MOCKED + NOT VERIFIED | Người dùng đã thử thật ở 1.7.x/1.8.x (đăng nhập được); phát qua proxy sau bản sửa `_svcCap` chưa có xác nhận lại |
| SMB | — | Không làm |

## Thư viện và giao diện
| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Bài hát/Nghệ sĩ/Album/Thể loại/Yêu thích/Lịch sử/Tìm, sắp xếp, lọc định dạng; danh sách thông minh; thói quen nghe | TV VERIFIED | Không đơ ở 6.450 bài |
| Hàng đợi (sửa, lưu, khôi phục), danh sách phát | TV VERIFIED | Một trường hợp "Phát từ bài này" báo lỗi chưa lấy được thông báo chính xác |
| **Kiểu giao diện** Gốc / Luxury (Cài đặt → Giao diện; Typography và Gallery đã bỏ, bản cũ tự chuyển sang Luxury), nhớ lựa chọn sau khi thoát app | TV VERIFIED (người dùng thử 1.9.0: đổi kiểu, nhớ lựa chọn, Gallery OK, Typography OK sau chỉnh) | Đổi kiểu **khi đang phát nhạc thật** chưa thử riêng (trình duyệt xem trước không có loa); kiểm: 30 lần đổi không thêm listener `document/window`, không `setInterval`, DOM ổn định, trạng thái phát không đổi — BROWSER PREVIEW |
| Classic giữ nguyên 1.8.4 | NODE TESTED + diff | Hàm dựng Đang phát giống hệt 1.8.4 (so sánh mã); CSS khác 1.8.4 ở 3 quy tắc (bỏ phông CJK, hộp tìm ảnh bìa mới) |
| Typography/Gallery với tên bài/album/nghệ sĩ dài, thiếu metadata, thiếu ảnh bìa, tên có dấu | BROWSER PREVIEW | Đáy ≤ 1016 px, tiêu đề tự co 104→40 px không cắt; chữ chạy cho dòng quá dài |
| Độ tương phản (WCAG) | BROWSER PREVIEW + KNOWN LIMITATION | Chữ phụ `--dim` 5,8:1; Gallery: chữ phụ trên vệt sáng đĩa ~4:1; chưa đo trên OLED thật |
| Bìa album dạng lưới (DLNA URL + ảnh nhúng), thư mục dạng lưới có bìa | TV VERIFIED (từ 1.6.1/1.8.x) | Chưa đọc `folder.jpg` |
| Tìm ảnh bìa trực tuyến (MusicBrainz/CAA, Deezer, iTunes) với từ khóa tự điền, độ phân giải và nguồn từng ảnh | TV VERIFIED một phần | Người dùng đã chọn ảnh cho thư mục trên TV thật (nên tìm/chọn chạy được); độ phân giải hiển thị là **cỡ danh định** (CAA 500, Deezer 1000/500, iTunes 600), không phải số đo; tỷ lệ tìm thấy nhạc Việt chưa đo |
| Ảnh bìa đặt theo thư mục/album hiện ở ô danh sách bên ngoài (sửa lỗi 1.9.0) | NODE TESTED + BROWSER PREVIEW | Gói đã cài lên TV; **chưa có xác nhận riêng của người dùng** |
| **Bản 1.9.1 (đã cài lên TV, chưa có xác nhận từng mục):** ô bỏ qua bài đã ẩn; cảnh báo lưu thất bại; thông báo phạm vi khi bỏ ảnh | NODE TESTED | `test/covers.test.js` |
| Hoàn tác ảnh bìa | KNOWN LIMITATION | Chỉ "Bỏ ảnh bìa đã chọn" (không khôi phục giá trị trước) |
| Giao diện Tiếng Việt / English | TV VERIFIED | Từ 1.9.0 đã bỏ tiếng Trung/Hàn (người từng chọn zh/ko tự về Tiếng Việt — chưa kiểm trên thiết bị có dữ liệu zh/ko); bàn phím ảo chỉ Latin/số |
| Chống lưu ảnh OLED | TV VERIFIED một phần | Làm tối nửa màn hình chưa kiểm được |
| Lời bài hát (.lrc/.txt, nhúng, đồng bộ) | NODE TESTED | Người dùng không có tệp để thử |
| Codec/định dạng: MP3, FLAC, DSF (UPnP, JBL L75ms) | TV VERIFIED (người dùng báo; không có log/ghi âm) | Đã nghe: MP3 128 kbps, FLAC 16/44.1, 24/44.1, 24/192, DSD64. Chưa nghe: FLAC 24/48 (chỉ kiểm byte) |
| WAV | MỘT PHẦN | Chỉ **âm thử 3 s 440 Hz** đã nghe; WAV nhạc thật **chưa** |
| M4A, ALAC, AAC, OGG, Opus, DFF | NODE TESTED | Chỉ tệp mẫu Node |
| Cài đặt theo nhóm, nhật ký lỗi (đã che bí mật), kiểm tra cập nhật, kiểm mạng, Giới thiệu | TV VERIFIED | Chưa cấu hình kho GitHub cho kiểm cập nhật |

## Lưu trữ, độ tin cậy, bảo mật
| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Chỉ mục trong IndexedDB (≈64 MB), chuyển dữ liệu có kiểm lại, tự quay về localStorage | NODE TESTED | Đo IndexedDB ở trình duyệt Mac: 30.000 bài/8,5 MB; **chưa đo trên TV**. Mô phỏng 20.000 bài trong Node: lưu ≈33 ms, tải ≈43 ms (ước ×8 trên TV) |
| Sao lưu / khôi phục qua điện thoại (QR), không chứa bí mật | NODE TESTED | Chưa thử bằng điện thoại thật |
| Cài đè giữ dữ liệu (mã gói `GrapePlay1`, khóa `g2p.*`) | TV VERIFIED | |
| Kiểm toán bảo mật (loopback, token, đường dẫn, bí mật trong log/API, danh sách cho phép ảnh) | NODE TESTED (PoC Node 26) | Xem `SECURITY.md`; **chưa chạy trên Node 12/TV thật** |
| 1.9.1: chặn chuyển hướng tới loopback/link-local, kiểm Host, thân JSON không phải đối tượng, cổng ảnh bìa | NODE TESTED | `test/security.test.js`; đã cài lên TV nhưng chưa có kiểm thử trên TV cho các đường này |
| Gói phát hành 1.9.0 (tag, SHA-256, nội dung gói khớp tag, không chứng chỉ/email/DUID) | NODE TESTED (kiểm tra tệp) | Xem `RELEASE_AUDIT_1.9.0.md` |

## Cố ý không làm
EQ, ReplayGain, tuyên bố bit-perfect, chuyển mã, "AI" (cần khóa API và gửi dữ liệu ra ngoài), phát qua Android box/PC/NAS trung gian, SMB, nhập tiếng Trung/Hàn/dấu tiếng Việt bằng bàn phím ảo.

## Việc còn mở
1. Thử trên TV (bản 2.1.0 đã cài): chuyển loa khi đang phát, bài lỗi giữa hàng đợi, đổi kiểu giao diện khi đang phát, ảnh bìa thư mục/album ở danh sách ngoài.
2. Thử trên TV: đổi qua lại loa UPnP và loa Cast khi đang phát; ứng dụng khác (Google Home/Spotify) chiếm loa Cast; kiểm FLAC hi-res trên Cast có bị hạ mẫu không (người dùng báo phát được; chưa biết thiết bị có hạ mẫu).
2b. Đo lỗi "bấm Home nhạc khựng" của loa UPnP bằng nhật ký dịch vụ (Loa TV đã được sửa riêng ở 2.1.0).
3. Chạy bộ test trên **Node 12** thật (hoặc dựng môi trường Node 12) — hiện chỉ kiểm cú pháp ES2019 bằng acorn.
4. Thử Google Drive/OneDrive bằng tài khoản thật; WebDAV với NAS thật; M4A/ALAC/OGG/Opus/DFF và lời bài hát khi có tệp.
5. Quét DLNA > 9.000 bài thật nếu có máy chủ đủ lớn; đo IndexedDB/hiệu năng thư viện lớn trên TV.
6. Các mục P2 chưa sửa (xem `RELEASE_AUDIT_1.9.0.md`): Content-Type bắt buộc cho POST, giới hạn kết nối LAN, chi phí `has()` ở thư viện rất lớn.

## UPnP Now Playing Monitor (2.3.0)
- Mã, kiến trúc, kiểm thử: `docs/UPNP_MONITOR.md`. **NODE TESTED/MOCKED:** parser DIDL, thăm dò, GENA, lệnh, bảo mật, nhật ký stream info (23 test). **BROWSER PREVIEW:** bố cục. **TV VERIFIED** (người dùng báo, bản 2.3.0–2.3.2 trên S95B + JBL L75ms): màn UPnP hiển thị và chạy tốt; nhật ký "stream info" cho thấy bài DSF được gửi nguyên bản (DSD64). **NOT VERIFIED:** kịch bản B qua mconnect, GENA thật của JBL, bài kế tiếp thật, Trước/Sau/tua thật trên JBL.

## Giao diện Luxury (2.5.0)
| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Skin Luxury, Nghe thuần, Môi trường, 5 kiểu hiệu ứng | TV VERIFIED (người dùng xác nhận "chạy tốt") | Hiệu ứng chỉ để trang trí, không phân tích âm thanh thật |
| Màn Album / Nghệ sĩ thẻ rộng 4 cột, trang Album ảnh bìa lớn, nút biểu tượng tròn | TV VERIFIED (người dùng xác nhận "chạy tốt") | |
| Hàng nút Đang phát (Phát ở giữa), hàng nút phụ giãn đều, thanh trượt âm lượng ở menu trái | TV VERIFIED (người dùng xác nhận "chạy tốt") | |
| Công tắc Hiệu ứng (gradient, ánh vàng) | BROWSER PREVIEW | Người dùng chưa báo kết quả bật thử; tốc độ vẽ trên TV NOT VERIFIED |

## Trang Đang phát và âm lượng (2.5.1)
| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Luxury: bố cục Đang phát, khối loa + âm lượng ở menu trái, nút Nghe thuần/Môi trường gộp | TV VERIFIED (người dùng xác nhận "chạy tốt") | |
| Gốc: thanh âm lượng khóa/mở bằng OK, nút loa tắt/bật tiếng, thông tin loa cùng hàng | TV VERIFIED (người dùng xác nhận "chạy tốt") | |
| Nhớ và đọc lại âm lượng loa khi khởi động | NODE TESTED (kiểm tra mã) + chạy trên TV chưa được người dùng xác nhận riêng | Đọc âm lượng thật của JBL sau khi khởi động lại app: NOT VERIFIED |

## Luxury: loa và âm lượng ở trang Đang phát (2.5.2)
| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Cụm loa + âm lượng dưới cột tên bài hát; bỏ khối loa ở menu trái | TV VERIFIED (người dùng xác nhận "chạy tốt") | Chỉ chỉnh được âm lượng từ trang Đang phát |

## 2.5.3
| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Luxury: chữ thường (giữ chữ hoa cho logo và dòng nhãn nhỏ) | TV VERIFIED (người dùng xác nhận "chữ đọc rõ") | |
| Tiếng Anh: dòng thời gian nghe, dòng "no self-update" | TV VERIFIED (người dùng xác nhận "chạy tốt") | Ghi chú bản mới theo ngôn ngữ: kiểm tra mã và trình duyệt; chưa thử tải thật từ GitHub trên TV |
| Bỏ công tắc Hiệu ứng và `ui-luxury-fx.css` của Luxury | NODE TESTED | |
| Ảnh bìa trang Đang phát Gốc và Luxury cùng 760 px, hàng 5 nút của Gốc cân đối | TV VERIFIED (người dùng xác nhận) | Đo ở 1920x1080 |
| Nút Nghe thuần trong giao diện Gốc (màu xanh; ▲ ▼ chuyển Nghe thuần/Môi trường) | TV VERIFIED (người dùng xác nhận) | |

## 2.6.0
| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Hết nháy khi di chuyển khung chọn (bỏ hiệu ứng chuyển màu 120 ms) | TV VERIFIED (người dùng xác nhận "hết nháy") | |
| Luxury Hybrid Cinema 2.0: Trang chủ mới, hộp thoại, dòng "Tiếp theo", trình phát thu nhỏ | NODE TESTED + BROWSER PREVIEW | Đã cài trên TV, chưa có xác nhận từng mục; xem `UI_HYBRID_CINEMA_2.md` |
| Hộp xác nhận bắt đầu ở "Hủy"; hỏi trước khi thoát (cả hai giao diện) | NODE TESTED + BROWSER PREVIEW | Chưa có xác nhận trên TV |
| Giao diện Gốc: menu hai cột, trang album, khoảng cách, tên dài, Thói quen, UPnP trống | NODE TESTED + BROWSER PREVIEW | Chưa có xác nhận trên TV |
| Logo mới, icon vuông | BROWSER PREVIEW | Đã cài trên TV, chưa có xác nhận |

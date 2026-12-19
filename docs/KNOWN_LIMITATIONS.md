# Giới hạn đã biết (KutitPlay; số đo gốc từ bản 1.0.0)

Mỗi mục ghi bằng chứng; chi tiết đo ở `PHASE*_STATUS.md`.

## Nền tảng (không sửa được trong ứng dụng)
- **Standby thật** làm TV mất mạng (~2 phút khi đo) và đóng băng tiến trình service: nhạc dừng. Tự phát tiếp sau khi bật lại đã thấy khi bộ điều khiển chạy trên Mac; **chưa kiểm bằng service** (chỉ kiểm khi bấm Home).
- **Ứng dụng giao diện bị ẩn/đóng băng** khi Home, hộp thoại USB hệ thống hoặc standby (Samsung: ứng dụng bị tạm dừng khi ẩn). Vì vậy server và hàng đợi nằm trong **service nền**.
- **Bấm Home làm JBL tự reset luồng** (JBL gửi RST; service không khựng). Nguyên nhân chưa xác định; có cơ chế phục hồi (≈4–6 s).
- `listStorages()` của TV báo ổ USB đã rút là MOUNTED; tên mount/nhãn ổ đổi sau mỗi lần gắn lại → app nhận diện ổ bằng `.device_info_<uuid>` (ổ **không có** tệp này chưa được hỗ trợ khi có nhiều ổ).
- `webapis.network`/`productinfo` bị chặn với chứng chỉ Public (IP TV lấy bằng cách khác).
- Không chụp được ảnh màn hình qua giao thức debug (không ảnh hưởng người dùng).

## Thiết bị
- **JBL L75ms trả lời chậm sau khi nghỉ** (đo 09/12/2026: lần đầu ~8 s, sau đó 0,02 s); app đợi tới 12 s mỗi lần gọi và chỉ coi là mất kết nối khi lỗi kéo dài ≥ 12 s, nên lần Play đầu có thể chờ vài giây.
- **Mới thử với một loa: JBL L75ms.** Yamaha WXC-50: **chưa thử** (không có hồ sơ tương thích). Loa khác: chưa biết.
- JBL báo thời lượng FLAC 24/44.1 **lệch** thẻ (320 s vs 336 s); với FLAC 16/44.1 và 24/192 thì khớp. Chưa giải thích.
- Cổng điều khiển UPnP của JBL **đổi sau mỗi lần tắt/bật** (43725 → 39357 → 36057 …); app tìm lại bằng SSDP.
- Chưa biết loa có xuất đúng tần số/độ sâu bit gốc (24/192, DSD) hay hạ mẫu/chuyển PCM — không đo được từ phần mềm. App chỉ bảo đảm **byte gửi đi nguyên bản** (SHA-256 khớp).

## Âm thanh/thư viện
- Nghe đã xác nhận: MP3 128 kbps, FLAC 16/44.1, 24/44.1, 24/192, DSD64 (DSF). **Chưa nghe**: FLAC 24/48 (byte đã kiểm), WAV nhạc thật (âm thử WAV 3 s nghe được), M4A/ALAC/AAC/OGG/Opus (thẻ đọc được từ 1.2.0, chưa nghe thử trên loa), DSD128+/DFF. ALAC và WMA chưa có cảnh báo trước khi phát (xem `AUDIT_2.1.0.md`).
- Ảnh bìa nhúng hiển thị được cho MP3/FLAC/DSF/DFF/M4A (từ 1.6.1/1.7.2); **chưa** cho Ogg/Opus.
- **Nguồn DLNA:** chỉ mục lưu nén (bỏ trường mặc định, URL tương đối): đo với máy chủ MinimServer thật (6.453 bài, URL dài) = 3,24 MB ≈ 500 byte/bài, nên chỉ mục 4,5 MB chứa ≈9.400 bài mạng; quét dừng ở 9.000 bài và báo rõ. Muốn hơn cần đổi cách lưu chỉ mục (kế hoạch Phase 11). Bản 1.1.0–1.1.3 lưu không nén (≈717 byte/bài với máy chủ này: 6.453 bài = 4,63 MB, sát trần).
- Chỉ mục thư viện: từ 1.6.0 dùng IndexedDB (trần ≈64 MB; 30.000 bài = 8,5 MB, **chỉ đo ở trình duyệt Mac, chưa đo TV**). Nếu IndexedDB không dùng được và rơi về `localStorage` thì trần ≈4,5 MB ≈ **16.000 bài** (đo: 25.000 bài = 7 MB, bị từ chối lưu).
- Nhập chữ bằng remote: chỉ bàn phím ảo (tìm kiếm, playlist); không có dấu tiếng Việt.

## Độ tin cậy chưa kiểm
Nhiều lần Home liên tiếp; Home ở cuối bài; JBL tắt/bật với phiên mới của service; rút USB khi đang quét; mất Wi-Fi/đổi mạng (TV đo được nối Ethernet); chạy dài (soak) không can thiệp; đo RAM native; hơn 8 kết nối thật; standby hàng giờ.

## Bảo mật
Link nhạc chỉ cần token + cùng mạng /24: ai trong LAN biết token đều tải được tệp đó (token 12 byte ngẫu nhiên, hết hạn 6 giờ, thu hồi khi dừng/đổi bài). Xem `SECURITY.md`.

## 1.5.0
- Google Drive/OneDrive: đã đăng nhập thử với tài khoản thật (CHANGELOG 1.7.x); **phát qua proxy sau bản sửa chưa được xác nhận**, kiểm thử tự động chỉ dùng máy chủ giả; đăng nhập Google ở chế độ Testing hết hạn sau 7 ngày; phải tự tạo khóa API. Xem `CLOUD_SETUP.md`.
- Ngôn ngữ: chỉ còn Tiếng Việt và English (đã bỏ zh/ko); chưa kiểm độ dài chữ trong mọi màn hình trên TV; bàn phím màn hình không gõ được dấu tiếng Việt/CJK.

## 1.6.0
- Chỉ mục lớn nằm trong IndexedDB (≈64 MB). Nếu IndexedDB không dùng được trên TV, app tự quay về `localStorage` (≈4,5 MB, ≈9.000 bài mạng) — Cài đặt → Thư viện cho biết đang dùng cái nào. Chưa đo trên TV với 30.000 bài (đo trên Mac: nạp lại + đổi tab 50–100 ms).
- Ghi IndexedDB là bất đồng bộ: tắt TV ngay trong vài mili-giây sau khi quét xong có thể mất lần lưu cuối (quét lại sẽ bổ sung).
- Sao lưu không gồm chỉ mục thư viện (cần quét lại sau khi khôi phục trên TV mới), mật khẩu WebDAV và nguồn đám mây (nhập/đăng nhập lại). Sao lưu/khôi phục cần điện thoại cùng mạng; tệp được phục vụ qua http thường trong LAN, hết hạn sau 10 phút.

## 1.6.1
- Bìa thư mục = bìa của bài đầu tiên có ảnh bên trong (nhúng hoặc URL DLNA). Ảnh rời `folder.jpg`/`cover.jpg` chưa được dùng. (Từ 1.7.2 nguồn đám mây có bìa nhúng, mỗi ô bìa tốn một yêu cầu đọc đoạn byte tới OneDrive/Google khi lần đầu hiện; chưa đo trên TV.)

## 1.7.0
- Tìm ảnh bìa cần Internet trên TV; ảnh đã chọn cũng cần Internet để hiển thị (hỏng địa chỉ → quay về ảnh gốc). **Nhạc Việt độc lập có thể không có trong MusicBrainz**; Deezer/iTunes có thể có — chưa đo tỷ lệ tìm thấy trên thư viện thật. Quyền sử dụng ảnh của Deezer/iTunes kém rõ ràng hơn nguồn mở; ảnh thuộc chủ sở hữu.
- Bàn phím ảo chỉ gõ Latin/số: tìm tên có dấu phải gõ không dấu (các nguồn thường vẫn tìm được).
- Bìa do máy chủ DLNA gán theo thư mục (như thư mục lẫn nhiều bài) vẫn hiện nếu không đặt ảnh thay thế.

## 1.7.1
- Đám mây: lỗi phát và bước dán Google được sửa nhưng **chưa xác nhận lại với tài khoản thật**; nguyên nhân chính xác việc không thấy trang lỗi sau khi cho phép trên Google chưa biết (có thể do trình duyệt nhúng hoặc cổng bị chặn). Nếu vẫn kẹt, phương án thay thế (tài khoản dịch vụ, không cần chuyển hướng) chưa làm.
- Ổ USB đã rút chỉ được nhận biết sau khi app đọc danh sách bộ nhớ (mở app hoặc "Tải lại danh sách"); tên ổ đã rút hiển thị bằng mã ngắn vì app không lưu nhãn ổ.

## 1.7.2
- Chữ chạy chỉ áp dụng cho Đang phát và hộp "đang phát" ở menu trái; danh sách/lưới vẫn cắt bằng dấu "…". Chuyển động chữ chưa kiểm trên TV (OLED, độ mượt).

## 1.9.0/1.9.1 và kiểm toán (chưa sửa; xem `RELEASE_AUDIT_1.9.0.md`)
- **Ảnh bìa:** không có "hoàn tác" thật (chỉ "Bỏ ảnh bìa đã chọn" xóa ảnh đang có hiệu lực, không khôi phục giá trị cũ); với 500 ảnh bìa đã chọn và 20.000 bài, dựng lưới Album tốn ~0,1 giây trên máy tính (ước ~1 giây trên TV) mỗi lần đổi thư viện/bìa; khóa ảnh theo thư mục `d:<nguồn>:<thư mục>` có thể trùng nếu một mã nguồn là tiền tố của mã khác (`dlna:u` và `dlna`); đường dẫn NFC/NFD khác nhau cho khóa khác nhau; ảnh chọn cho tệp bị đổi tên/di chuyển mất tác dụng và vẫn chiếm chỗ trong giới hạn 5.000; các màn thư mục đã mở sâu không tự dựng lại sau khi quét lại thư viện.
- **Chỉ mục lớn:** 20.000 bài có URL mạng ≈ 4,2 MB, sát giới hạn 4,5 MB của đường `localStorage` (đường IndexedDB chứa gấp ~15 lần); `save()` tuần tự hóa trên luồng chính (~0,3 giây trên TV mỗi lần quét xong).
- **Phát nhạc (nghi ngờ/chưa chứng minh trên thiết bị):** loa báo thời lượng sai hoặc không báo (`RelTime` NOT_IMPLEMENTED) có thể khiến mỗi lần hết bài bị coi là "loa dừng sớm" và phát lại; yêu cầu bắt đầu phát chậm (> 12 giây) có thể làm giao diện báo lỗi trong khi dịch vụ đang phát; khi bật xáo trộn + lặp tất cả, lần xáo lại ở cuối vòng có thể phát lại đúng bài vừa xong (≈ 1/n); Range `bytes=0-<số rất lớn>` trả 416 thay vì kẹp theo RFC; `/media` gửi header trước khi mở tệp nên lỗi quyền/tệp biến mất hiện là kết nối bị ngắt thay vì 404/500; nếu ai đó bấm phát lại ngay trên loa khi app đang ở trạng thái "tạm dừng", app tạm dừng loa lần nữa.
- **Giao diện:** Gallery: chữ phụ (`--dim`) trên vệt sáng của đĩa than có tương phản ước ~4:1 (< 4,5:1 cho chữ nhỏ); chữ trắng trên nút tím đang chọn 4,35:1 (đạt ngưỡng chữ lớn); Classic vẫn dùng `inset:0` (Chromium 85 chưa hỗ trợ, hiện không ảnh hưởng vì ảnh đã đặt rộng/cao 100%).
- **Kiểm thử:** toàn bộ test chạy trên **Node 26**, dịch vụ trên TV chạy **Node 12.16.3**; cú pháp được kiểm bằng acorn (ES2019) nhưng chưa chạy trên Node 12 thật.

## Loa TV (2.1.0)
- **Nhạc dừng khi bấm Home / thoát ứng dụng**: phần phát nằm trong giao diện (`<audio>`), Samsung đóng băng giao diện khi ẩn. Quay lại ứng dụng: phiên phát thấy giao diện trở lại và phát tiếp từ vị trí cũ (có thể vài giây).
- Âm lượng trong ứng dụng chỉ là mức của ứng dụng; âm lượng tổng của TV chỉnh bằng remote.
- Không phát được DSD; các định dạng khác tùy trình phát của TV. Đã được người dùng thử trên TV (2.1.0).

## Google Cast (sau 1.9.1)
- **Phát tới Cast dùng giao thức Cast thật nhưng chỉ ứng dụng nhận nhạc mặc định (`CC1AD845`):** không có ứng dụng riêng, không gapless, không hiển thị bìa/tiêu đề lên màn hình của thiết bị ngoài siêu dữ liệu cơ bản (tên bài, nghệ sĩ, album).
- **Không phát được DSD** (từ chối trước, chọn loa UPnP/DLNA). **FLAC độ phân giải cao** có thể bị thiết bị hạ mẫu hoặc từ chối tùy máy — chưa kiểm (chỉ thử WAV 44,1 kHz/16 bit trên JBL L75ms). Không có bit-perfect; âm lượng là của thiết bị Cast.
- **JBL L75ms (đã đo): mở ứng dụng nhận mất ~3 giây và đôi khi bị thiết bị hủy lần đầu (`LAUNCH_ERROR CANCELLED` sau ~5 giây).** Client thử lại tối đa 3 lần trong 11 giây; nếu thiết bị vẫn từ chối, bài báo lỗi "không mở được ứng dụng phát nhạc". Bài đầu tiên trên một loa Cast vì vậy có thể chậm hơn UPnP vài giây.
- Một thiết bị Cast chỉ chơi cho **một người gửi** một lúc: nếu ứng dụng khác (Google Home, Spotify…) chiếm thiết bị, phiên của KutitPlay có thể bị ngắt (chưa thử trên thiết bị thật; `session.js` sẽ thử phục hồi như khi loa UPnP ngắt luồng).
- Chứng chỉ TLS của thiết bị Cast tự ký nên **không được kiểm tra** (chỉ LAN; cùng mức tin cậy với HTTP thuần của UPnP). URL phát (có token) được gửi tới thiết bị.
- **Đã chạy trên TV qua API dịch vụ** (Node 12 + TLS tới JBL thật: quét và phát 3 giây OK); người dùng đã xác nhận trên TV (04/12/2026) việc chọn loa, phát nhạc USB, điều khiển, thử FLAC hi-res và từ chối DSD; **chưa kiểm chi tiết hạ mẫu của FLAC hi-res.** Quét từ TV đôi khi thấy ít thiết bị hơn (lần thử: 2/3 thiết bị trong 4 giây). Thiết bị không tuân RFC 6762 §6.7 (không trả lời unicast cho truy vấn kiểu này) sẽ không hiện; chỉ IPv4 và cùng mạng L2/mDNS; thiết bị ngủ sâu có thể không trả lời trong 4 giây; nhóm loa Cast hiện như một thiết bị; tối đa 8 giao diện mạng, 40 thiết bị quét/30 thiết bị lưu.
- Màn Loa chỉ hiện tối đa 3 hàng Cast (1 khi có 2 loa UPnP, 0 khi có từ 3 loa UPnP) để không tràn vùng an toàn; đầy đủ trong hộp thoại "Thiết bị Google Cast".

- **Loa JBL L75ms tạm dừng khi bật lại TV (TV VERIFIED, 2026-12-19):** khi loa đang phát qua mạng (ví dụ mconnect) và TV nối với loa bằng HDMI-ARC/eARC, bật lại TV làm loa tạm dừng khoảng 1 giây sau đó (nhật ký dịch vụ: loa tự báo `PAUSED_PLAYBACK`, không có lệnh Pause/Stop nào của app), và Play sau đó phát lại từ đầu. Rút cáp HDMI-ARC thì hết. Nguyên nhân là TV/loa tự chuyển đầu vào âm thanh qua ARC/CEC, không phải KutitPlay; app không tự phát lại (sẽ là giành quyền điều khiển). Cách tránh: tắt Anynet+ (HDMI-CEC) trên TV hoặc không dùng ARC khi nghe qua mạng.
- **UPnP Now Playing Monitor:** màn hình đã chạy trên S95B + JBL L75ms (người dùng báo), nhưng kịch bản mconnect, GENA thật và Trước/Sau/tua thật **chưa kiểm chứng**; chỉ theo dõi khi mục "UPnP" đang mở (TV ở chế độ chờ thì không); nhãn BIT-PERFECT là nhãn theo định dạng lossless/DSD, không đo định dạng xuất của loa; không chọn được bài bất kỳ trong hàng đợi của bộ điều khiển khác. Chi tiết: `docs/UPNP_MONITOR.md`.

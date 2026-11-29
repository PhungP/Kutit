# Phase 6 — Thư viện nhạc & playlist — trạng thái (2026-11-28)

## Đã làm
- **Lõi (Node, 72/72 test đạt):** `tags.js` (ID3v2.2–2.4, FLAC STREAMINFO/Vorbis/Picture, WAV, MP3 Xing/CBR; chỉ đọc phần đầu tệp, ảnh bìa chỉ trả về vị trí), `library.js` (nghệ sĩ/album/thể loại, tìm kiếm không phân biệt dấu/hoa thường, yêu thích, gần đây, sắp xếp; playlist: tạo/đổi tên/xóa/thêm/bớt/sắp xếp, tên duy nhất), `scanner.js` (quét cây thư mục, quét lại gia tăng theo kích thước+thời gian sửa, hủy được, giới hạn tệp/độ sâu/thời gian, một thư mục lỗi không dừng quét, quét dở không xóa bài). Kiểm bằng **tệp thật** (MP3 + FLAC của bạn) và hệ tệp giả.
- **Trên TV:** `tvfs.js` (tizen.filesystem), nguồn đọc tệp từng khối qua Worker (Worker không có `tizen.*` nên Worker hỏi luồng chính từng khối 64 KB), giao diện Thư viện (tab: Bài hát, Nghệ sĩ, Album, Thể loại, Yêu thích, Gần đây, Danh sách, Tìm, Nguồn), danh sách cuộn theo cửa sổ, bàn phím ảo trên màn hình (tìm kiếm, đặt tên playlist), menu bài hát (phát từ bài này, yêu thích, thêm vào danh sách, bỏ/di chuyển trong danh sách).

## Kết quả đo thật trên S95B (nguồn: bộ nhớ riêng của app `wgt-private`, KHÔNG phải USB)
- Cần quyền `filesystem.read` (không có → `SecurityError`). Danh sách bộ nhớ thấy được: internal0, images, videos, camera, downloads, music, documents, wgt-package, wgt-private… **Không có bộ nhớ ngoài (USB) lúc đo** (chưa cắm).
- `FileStream.readBytes` trả mảng số thường; 64 KB ≈ 12–20 ms; byte khớp. Ghi 36 MB ≈ 14 s (cần `filesystem.write`, chỉ để dàn dữ liệu thử; đã bỏ quyền này khỏi `config.xml`).
- Quét 3 tệp (kể cả duyệt 17 thư mục của vùng riêng): 453 ms; quét lại: 320 ms, 3 tệp không đọc lại. Thẻ đọc trên TV trùng kết quả trên Mac (FLAC 44.1k/16, 332 s; MP3 177 s — khớp con số loa báo 2:57, giải thích độ lệch 3:12 trước đây là do ước tính theo bitrate có ảnh bìa 241 KB trong thẻ ID3).
- **Phát bài thư viện qua JBL từ tệp đọc theo khối:** tải đủ FLAC 36 MB từ server TV: **khớp SHA-256**, đoạn Range khớp, mất 16 s (≈2,2 MB/s) trong lúc JBL đang phát. FLAC Hi-Res 24/192 stereo cần khoảng 1,2 MB/s → còn dư khoảng 2 lần với một luồng; chưa thử.
- Hàng đợi: FLAC → Sau → MP3 chạy; JBL báo trạng thái, server ghi JBL tải; "gần đây" lưu qua khởi động lại; yêu thích lưu bền; playlist tạo bằng bàn phím ảo bằng phím D-pad (mô phỏng qua giao thức debug) và lưu bền.
- **Giới hạn chỉ mục:** `localStorage` ≈ 4,5 MB → khoảng 16.000 bài (đo: 25.000 bài = 7 MB → app báo "quá lớn", không âm thầm mất dữ liệu). Thư viện lớn hơn cần lưu bằng tệp.

## Lỗi tìm thấy và đã sửa khi thử
Bàn phím trong hộp thoại bị xếp dọc (CSS `.dlg .btn` là block); bấm vào "Không rõ nghệ sĩ" ra danh sách rỗng (so sánh tên hiển thị với tên thật); yêu thích/gần đây không lưu → tách khóa lưu riêng nhỏ (không ghi lại cả chỉ mục mỗi lần bấm tim); cuộn danh sách dùng sai khóa focus.

## Chưa chứng minh / chưa làm
- **USB chưa thử** (cần cắm USB): tên/nhãn bộ nhớ ngoài, loại `EXTERNAL`, tốc độ đọc USB, rút USB khi đang quét/phát. Bộ lọc "USB" trong giao diện chỉ dựa trên giả định `type === 'EXTERNAL'`.
- **RAM:** đường đọc theo khối không giữ cả tệp trong bộ nhớ JS; heap JS quan sát 10–26 MB, không tăng sau khi truyền 36 MB — nhưng `performance.memory` thô (làm tròn) và không thấy bộ nhớ native → **chưa chứng minh** "không nạp RAM".
- Quét thư viện lớn (hàng nghìn bài): tốc độ chưa đo. Ảnh bìa chưa hiển thị (đã lưu vị trí trong tệp). Thẻ M4A/ALAC/OGG chưa đọc (chỉ tên tệp). Đổi tên loa vẫn dùng tên có sẵn. Giao diện thư viện chưa được người dùng xem trên TV thật (tôi chỉ kiểm bằng DOM và phím giả lập). Tất cả kiểm thử D-pad ở Phase này là phím mô phỏng, không phải remote thật.

---
## Thử với USB thật (2026-11-28) — S95B + USB của người dùng
- Sau khi cắm USB, `sdb` mất kết nối một lần (phải `sdb connect` lại); app liệt kê **`removable_sda1`, type `EXTERNAL`, `MOUNTED`** → giả định `EXTERNAL` = USB **đúng**. Gốc USB đọc được (có `System Volume Information`, `autorun.inf`, thư mục "24bit …", thư mục "DSD … [DSF]").
- **Quét:** 14 bài, 3 thư mục, 0 lỗi, ~0,4–0,5 s; lưu chỉ mục 7.204 byte. Toàn bộ là **FLAC 24-bit**: 13 bài 44,1 kHz, 1 bài 48 kHz, stereo, 150–488 s, ~1,5–1,7 Mbps, 31–97 MB/bài, có ảnh bìa nhúng. Thẻ đọc đủ (tên, album, số thứ tự). Nghệ sĩ trong thẻ ghi "Bang Kieu" (không dấu) — hiển thị đúng theo thẻ.
- **Không quét được DSD/DSF** (thư mục "DSD … [DSF]"): định dạng `.dsf` không nằm trong danh sách đuôi hỗ trợ; bị bỏ qua, chưa có thông báo cho người dùng. Chưa biết JBL có phát được DSD không.
- **Tốc độ đọc USB qua FileStream:** 20 MB liên tục trong 8,0 s = **2,5 MB/s**; đọc khối cuối tệp 25 ms. FLAC 24/44,1 cần ≈0,2 MB/s (dư ~12 lần); 24/192 ≈1,2–1,5 MB/s (dư ~2 lần, chưa thử).
- **Phát FLAC 24-bit/44,1 từ USB qua JBL:** SOAP chấp nhận, JBL gửi HEAD tới TV, báo `PLAYING`, vị trí tăng đều 1 s/giây. **Lệch thời lượng chưa giải thích được:** JBL báo 320 s, thẻ FLAC (STREAMINFO) ghi 336 s cho cùng bài (với FLAC 16-bit trước đây hai con số khớp 332 = 332). **Nghe được: người dùng xác nhận trong chat (FLAC 24-bit/44,1 từ USB qua JBL).** Chưa kiểm byte khớp cho tệp USB (không có bản gốc trên Mac để so SHA-256; cơ chế đọc giống đường đã kiểm byte với tệp nội bộ).

## DSD (DSF, DSD64) và 24/192 (2026-11-28)
- **Đã thêm đọc DSF** (`tags.js`: header `DSD `/`fmt `, tần số lấy mẫu, số kênh, số mẫu → thời lượng; ID3 theo con trỏ metadata) + 2 test (74/74 đạt). Quét lại USB: thêm **13 bài DSF** (DSD64: 2.822.400 Hz, 1 bit, stereo, 79–257 s, 56–182 MB/bài, có thẻ và ảnh bìa), quét 27 tệp mất 2,1 s, 14 FLAC cũ không đọc lại. Kích thước khớp DSD64 stereo (≈705,6 kB/s). MIME gửi cho loa: `audio/x-dsf` (không có DLNA profile).
- **Phát DSF qua JBL** (bài "Guitar Interlude", 79 s): SOAP chấp nhận, JBL gửi HEAD tới TV, báo `PLAYING`, vị trí tăng đều, **thời lượng loa báo 78 s** (thẻ ghi 79 s). Đây chỉ là báo cáo của loa; **người dùng xác nhận trong chat: nghe nhạc bình thường** (DSD64 qua JBL L75ms). Chưa biết loa có chuyển DSD → PCM hay dùng đường riêng.
- **24/192: chưa thử** — USB không có tệp 24/192 (chỉ có 24/44,1 và 24/48). Cần người dùng cung cấp một tệp mẫu. Băng thông cần ≈1,2–1,5 MB/s so với đo USB 2,5 MB/s.
- Lệch thời lượng 320 s (loa) so với 336 s (thẻ) ở FLAC 24-bit vẫn chưa giải thích; DSF lệch 1 s (78 vs 79).

## FLAC 24/192 từ USB (2026-11-28)
- Sau khi người dùng chép thêm vào USB, `sdb` mất kết nối một lần (đã `sdb connect` lại và nạp lại app). Quét lại: 29 → 37 bài, **8 bài FLAC 24-bit/192 kHz stereo** (album "Mùa Thu Ru Em"), 232–315 s, 144–195 MB/bài, **~4,9 Mbps ≈ 0,6 MB/s**; quét 35 tệp 0,39 s, 27 tệp không đọc lại, 0 lỗi.
- Băng thông cần ≈0,6 MB/s so với USB đo 2,5 MB/s → dư ~4 lần (thấp hơn ước tính trước đây 1,2–1,5 MB/s vì FLAC nén).
- Phát "Quên Đi Tình Yêu Cũ" (thẻ: 232 s) qua JBL trong 30 s: SOAP chấp nhận; trạng thái Preparing → Buffering (~2–3 s) → **Playing**; vị trí tăng đều 1 s/giây, **không có gián đoạn** trong 30 s; **thời lượng loa báo 232 s = thẻ (khớp)**. Độ trễ từ lệnh Play đến khi loa báo Playing ≈ 5 s. Chưa thử phát cả bài hay nhiều bài liên tiếp. **Nghe được: người dùng xác nhận trong chat (FLAC 24/192 từ USB qua JBL).** Chưa biết loa có xuất đúng 192 kHz hay hạ mẫu (không đo được từ phần mềm).

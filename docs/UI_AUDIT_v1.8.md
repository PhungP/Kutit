# Kutit — kiểm toán UI/UX (nền: v1.7.2/1.7.3, mục tiêu: UI polish 1.8.0)

Phạm vi: chỉ giao diện. Không đổi kiến trúc phát, giao thức DLNA/UPnP, xác thực đám mây, cơ sở dữ liệu. Mọi phát hiện dưới đây có **bằng chứng** (mã nguồn có số dòng và/hoặc đo/chụp màn hình thật trong trình duyệt xem trước ở 1920×1080 với dữ liệu giả: 144 bài, 24 album, bìa sinh bằng canvas). **Chưa có phép đo nào trên TV trong đợt này** — xem mục "Độ tin cậy".

## 0. Những gì đã kiểm và KHÔNG cần sửa (bằng chứng)
- **Điều hướng D-pad:** cơ chế `Focus` (app/ui.js) là tìm kiếm không gian theo 4 hướng. Tôi chạy một bộ "bò" tự động trên **12 trạng thái màn hình** (Trang chủ, Thư viện: Album/Bài hát/Thư mục/Nghệ sĩ/Thể loại/Tìm, Danh sách phát, Nguồn, Loa, Cài đặt, Đang phát): từ **mọi** phần tử bấm 4 hướng → **0 phần tử không tới được, 0 ngõ cụt, 0 phần tử không quay lại được thanh điều hướng**. Không có bẫy focus. → Không viết lại cơ chế focus.
- **Vòng focus không làm xê dịch bố cục:** `.f{border:3px solid transparent}` (ui.css:17) — viền luôn có, chỉ đổi màu. Đo: Đang phát, Loa, Cài đặt không có phần tử nào dịch khi đổi focus (trừ F-05 bên dưới).
- **Hệ token đã có:** `:root` (ui.css:2-8) có màu, bán kính, cỡ chữ; bán kính dùng token ở 15/21 chỗ; màu cứng chỉ ~12 chỗ (gradient bìa, trạng thái). Bảng chữ trong JS chỉ có 3 cỡ nội dòng (22/20/32 px, tổng 15 chỗ). → Phase 2 chỉ cần chỉnh nhỏ, không "thiết kế lại".
- **Chuyển động hiện có** ngắn và đúng mục đích: màu nền/viền 120 ms (ui.css:17), thanh tiến 120 ms. Không có thư viện hoạt ảnh.
- **Vùng an toàn / 4K:** `html,body{width:1920px;height:1080px}` (ui.css:10) + `viewport width=1920` → TV co giãn lên 4K; lề 56 px trên/dưới (5,2%), 72 px hai bên (3,75%). Đạt, **ngoại trừ F-01/F-02 làm nội dung tràn qua lề dưới**.

## 1. Phát hiện (ưu tiên P0–P3)
| ID | Màn hình/thành phần | Bằng chứng | Hiện trạng | Vấn đề | Đề xuất | Ưu tiên | Rủi ro / thành phần |
|---|---|---|---|---|---|---|---|
| F-01 | Hộp thoại menu (trackMenu, hàng đợi, nguồn…) | main.js:170-172 `dialogEl`; ui.css:62-63 `.dlg` không có max-height. **Đo:** menu bài hát trong ngữ cảnh danh sách phát có 11 nút → hộp cao **1138 px**, `top = -29`, `bottom = 1109` trên màn 1080 | Nút xếp một cột, hộp cao theo nội dung | Tiêu đề bị cắt phía trên và nút cuối ("Đóng") nằm ngoài màn hình; remote không thấy mục đang focus | Vùng nút cuộn được, `max-height` theo màn hình, focus tự cuộn (Focus.set đã gọi scrollIntoView) | **P1** | Thấp. main.js `dialogEl`, ui.css `.dlg` |
| F-02 | Danh sách dòng (Bài hát, Thư mục, Hàng đợi…) | ui.css:37-38 `.row`, `.list{max-height:830px}`; libui.js:4 `ROWS=8`. **Đo (tab Bài hát):** một tên dài xuống dòng → dòng cao **143 px**; `list.scrollHeight 972 > 830`, đáy danh sách y=**1100 > 1080**, 2 dòng bị cắt, dòng cuối ngoài màn hình; chụp màn hình xác nhận | Nhãn dòng xuống dòng thoải mái; cửa sổ trượt cố định 8 dòng | Chiều cao dòng không đều → tràn qua vùng an toàn; focus vào dòng bị cắt làm danh sách tự cuộn (đo: 59 phần tử dịch khi focus hàng 7–8) | Mỗi dòng một dòng chữ, cắt bằng dấu "…"; cột phải không co; chiều cao dòng cố định | **P1** | Thấp-vừa. ui.css `.row`, libui.js `listBody` |
| F-03 | Menu hành động trong hộp thoại | main.js:171 `(i === 0 ? ' primary' : '')`; ui.css:24 `.btn.primary{background:accent}`. **Chụp:** focus ở mục thứ 5 → mục thứ 1 vẫn nền xanh đặc, mục đang focus chỉ có viền mỏng | Nút đầu luôn nền xanh | Điểm nhấn tĩnh mạnh hơn focus → remote khó biết đang ở đâu; mâu thuẫn với Thư viện (xanh = đang chọn) | `primary` chỉ khi hộp thoại khai báo (hộp xác nhận); menu không có. Focus là thứ nổi nhất | **P1** | Thấp. main.js `dialogEl`/`confirm` |
| F-04 | Trạng thái rỗng (Thư viện lưới…) | libui.js:88 — thông báo rỗng nằm trong `.grid` (5 cột × 250 px); chụp: chữ bị ép vào một ô ~250 px, 3 dòng; ghi "quét USB" dù nguồn là DLNA/đám mây; không có hành động | Một dòng chữ mờ | Trông như lỗi, không dẫn người dùng đi đâu | Thành phần `empty-state` chung: biểu tượng + câu + nút ("Đến Nguồn") trải hết bề ngang | **P2** | Thấp. libui.js, ui.css |
| F-05 | Đang phát — thanh tua | ui.css:50-51 `.seek.focus .bar{height:14px}` (8→14). **Đo:** focus vào thanh tua → tiêu đề dịch **−3 px**, hàng nút **+3 px** (cột canh giữa theo chiều dọc) | Thanh dày lên khi focus | Làm xê dịch bố cục — trái yêu cầu "không layout shift" | Giữ chiều cao hộp cố định (14 px), vẽ thanh bằng `transform:scaleY` | **P2** | Rất thấp. ui.css |
| F-06 | Ảnh bìa không vuông | ui.css:45 `.art img{object-fit:cover}`, :30 `.tcov img{object-fit:cover}`; ảnh người dùng gửi từ TV (bìa ghép ngang bị cắt hai bên) | Luôn cắt đầy khung | Bìa không vuông mất một phần nội dung; yêu cầu "đúng tỉ lệ" | Khi ảnh lệch >8% so với vuông: `object-fit:contain` trên nền tối; ảnh vuông giữ nguyên | **P2** | Thấp. ui.js `coverImg`, ui.css |
| F-07 | Ảnh bìa xuất hiện | ui.js:`coverImg` — ảnh hiện đột ngột khi tải xong (không chuyển) | "Bật lên" | Lưới bìa nhấp nháy nhẹ khi tải | Hiện dần 160 ms; ảnh đã giải mã sẵn (cache) hiện ngay | **P2** | Thấp. ui.js, ui.css |
| F-08 | Hộp thoại / toast / chuyển màn hình | ui.css:61-63 không có animation; `render()` dựng lại toàn bộ DOM (`setKids`) | Xuất hiện/biến mất tức thì | Cứng, thiếu tinh tế. **Lưu ý kỹ thuật:** animation CSS gắn thẳng vào phần tử mới sẽ **phát lại ở mỗi lần dựng lại** (bàn phím ảo dựng lại mỗi phím) → phải kích hoạt đúng một lần khi mở | Vào hộp thoại/toast mờ dần 160–200 ms, chỉ lần mở đầu; không đụng đường phát | **P2** | Vừa-thấp. main.js, ui.css |
| F-09 | Toast | main.js:177; controller.toast phân loại warn/info chỉ để ghi nhật ký (controller.js `toast`), giao diện không phân biệt | Mọi thông báo cùng một kiểu | Lỗi và thông tin trông giống nhau | Viền trái màu theo mức (lỗi/cảnh báo), cùng kiểu dáng | **P2** | Thấp. controller.toast, main.js |
| F-10 | Nút điều khiển Đang phát — chú thích | ui.css:55 `.cbtn .cap{font-size:18px}`; `.blab{font-size:18px}` | 18 px | Quá nhỏ khi ngồi sofa (1080p) | 22 px | **P2** | Rất thấp. ui.css |
| F-11 | Nguồn | libui.js `sourcesView`: loại nguồn chỉ là chữ ("Máy chủ DLNA · 0 bài · quét …") | Chữ dài | Khó quét mắt khi có nhiều nguồn (USB/DLNA/WebDAV/Drive/OneDrive) | Huy hiệu loại nguồn + dòng trạng thái ngắn | **P2** | Thấp. libui.js |
| F-12 | Trang chủ | Chụp: 2 thẻ chữ, ~75% màn hình trống; thẻ "Tiếp tục nghe" không có ảnh bìa | Thưa | Kém "cao cấp" | Thêm ảnh bìa nhỏ vào thẻ "Tiếp tục nghe" (dữ liệu có sẵn, không thêm tính năng) | P3 | Thấp. screens.js — **không làm đợt này** |
| F-13 | Thư viện — lưới | libui.js:4 `GROWS=2` (10 ô/trang); chụp: ~30% đáy màn hình trống | 5×2 | Mật độ thấp nhưng 3 hàng không vừa (tính: cần ~960 px, còn ~770 px) | Giữ nguyên; không đổi | P3 | — **không làm** |
| F-14 | Cài đặt | Chụp: nhóm rõ, mô tả phải 22 px mờ | Đã tốt | — | Không đổi | — | — |
| F-15 | Cỡ chữ nội dòng | 15 chỗ `style: 'font-size:22px'` trong libui/screens/settingsui | Lặp | Khó bảo trì, không phải lỗi người dùng thấy | Đưa vào lớp dùng chung | P3 | Thấp — **không làm** (rủi ro > lợi ích đợt này) |

## 2. Hướng thiết kế
Giữ nguyên bản sắc Kutit (nền OLED đen, một màu nhấn xanh, thanh điều hướng trái). Nguyên tắc: **focus là thứ nổi nhất trên màn hình**; mọi hàng/hộp có chiều cao dự đoán được (không tràn vùng an toàn); trạng thái rỗng/lỗi trông có chủ đích; chuyển động chỉ để báo "có thay đổi" (≤200 ms) và không bao giờ phát lại khi dựng lại.

## 3. Phạm vi triển khai
Làm: **F-01, F-02, F-03** (P1) và **F-04…F-11** (P2). Không làm: F-12…F-15 (P3), cơ chế focus (đã đạt), mọi thứ trong "ràng buộc".
Tệp dự kiến sửa: `app/ui.css`, `app/ui.js` (coverImg), `app/main.js` (dialogEl, toast), `app/libui.js` (listBody/empty/sources), `app/controller.js` (mức toast), `app/nowplaying.js` (nếu cần cho F-05 không đổi). Không đụng `src/core`, dịch vụ nền, phát nhạc.
Rủi ro hồi quy: danh sách (tính lại số dòng/ cắt chữ), hộp thoại (cuộn + focus), ảnh bìa (bộ đệm phần tử), animation (phát lại khi dựng lại → đã chặn bằng cờ mở-một-lần).

## 4. Độ tin cậy
Bằng chứng ở trên là **trình duyệt xem trước trên Mac** (Chromium, 1920×1080, dữ liệu giả) + đọc mã. **Chưa đo trên TV** (độ mượt animation, phông, màu OLED, khoảng cách ngồi). Phần kiểm trên TV thật ghi riêng ở báo cáo cuối.

## 5. Kết quả triển khai (đo lại sau khi sửa, cùng bộ dữ liệu giả, 1920×1080, trình duyệt xem trước)
| ID | Trước | Sau |
|---|---|---|
| F-01 | Menu 11 nút: hộp cao 1138 px, top −29, bottom 1109 | Hộp 64→1024 px, khu vực nút cuộn, mục cuối vẫn trong khung khi focus |
| F-02 | Dòng cao 143 px (tên dài), đáy danh sách y=1100, 2 dòng bị cắt | Mọi dòng 88 px, 7 dòng, đáy y=928, 0 dòng bị cắt |
| F-03 | Menu có 1 nút xanh đặc cố định + viền focus mỏng | 0 nút xanh trong menu; hộp xác nhận vẫn có "Đồng ý" xanh |
| F-04 | Chữ rỗng ép trong ô ~250 px, 3 dòng | Biểu tượng + câu trải ngang + nút "Đến mục Nguồn" (thư viện trống) — bấm đi tới màn Nguồn |
| F-05 | Focus thanh tua: tiêu đề −3 px, hàng nút +3 px | 0 px |
| F-06 | Bìa ngang/dọc bị cắt | Bìa lệch >8% hiện nguyên ảnh (đo: 420×200 và 200×330 → "fit"; 300×305 → cắt như thường) |
| F-07 | Bìa bật lên đột ngột | Hiện dần 160 ms |
| F-08/F-09 | Hộp thoại/thông báo xuất hiện tức thì, mọi thông báo giống nhau | Hiện dần một lần; cảnh báo/lỗi có viền màu |
| F-10 | Chú thích 18 px | 20 px, vừa một hàng ở vi/en/zh/ko |
| F-11 | Chữ dài "Máy chủ DLNA · 0 bài · quét …" | Chấm trạng thái + huy hiệu loại + "0 bài · quét …" |

**Kiểm bằng máy:** `node --test test/`: 249 đạt (gồm 7 guard mới `test/uipolish.test.js`); cú pháp mọi tệp; bộ "bò" focus (339 phần tử, 16 trạng thái); đo bố cục bằng script trong trình duyệt xem trước.
**Chưa kiểm trên TV (không được tuyên bố đã kiểm):** độ mượt animation 160–200 ms trên chip Tizen, độ đọc được ở khoảng cách sofa (chữ 20 px, huy hiệu), hiệu ứng trên màn OLED, phông CJK, hành vi thực của cuộn trong hộp thoại bằng remote, chuyển động chữ chạy khi có nhiều thay đổi.
**Rủi ro hồi quy:** danh sách (7 thay vì 8 dòng mỗi trang, mọi màn dùng `listBody`), hộp thoại (khung cuộn + focus), bộ đệm ảnh (`wireImg`/lớp `fd`/`fit`), animation chỉ kích hoạt khi mở.
**Khuyến nghị:** sẵn sàng cho một bản thử trên TV (không phải phát hành ngay): cần bạn xác nhận 6 điểm "chưa kiểm" ở trên rồi mới commit/phát hành.

## 6. Phản hồi sau khi thử 1.8.x trên TV (người dùng) → 1.8.2
- **"Cửa sổ chi tiết loa JBL nhiều thông tin, chữ bị khuất":** đo lại xác nhận khối chữ 1075 px > hộp 960 px, đỉnh hộp −106 px (tiêu đề cắt). Đã sửa bằng khung cuộn có focus (xem CHANGELOG 1.8.2). Đây là trường hợp cực đoan của F-01: hộp nút đã cuộn được nhưng **văn bản** thì chưa.
- **"Đang phát: bìa nhỏ, hàng 5 nút lệch, hàng 8 nút sát nhau, đơn điệu":** đồng ý; đã thiết kế lại bố cục (bìa 640 px, lưới 5 ô đều, hai nhóm nút phụ, viên thuốc âm lượng có màu nhấn, chip định dạng). Bộ "bò" focus chạy lại: Đang phát 20 phần tử, 0 vấn đề.
- Chưa kiểm trên TV: cảm giác cuộn bằng remote, độ nổi bật của màu nhấn trên OLED, vị trí bìa 640 px trên TV thật.

## 7. Góp ý bổ sung của người dùng → 1.8.3
| Góp ý | Xử lý | Đo |
|---|---|---|
| Tên album bị cắt nhiều | Tối đa 2 dòng, luôn dành chỗ 2 dòng (chiều cao ô cố định) | Ô 347 px khi chưa bù → 339 px sau khi thu bìa; đồng nhất ở 4 ngôn ngữ |
| Nghệ sĩ và năm hơi nhỏ | 20 → 22 px, màu sáng hơn; năm tách riêng, không bị cắt | — |
| Dãy tab dài, dễ nhầm với bộ lọc | Gạch chân màu nhấn cho tab đang chọn; bộ lọc là ô viền mảnh nhỏ hơn; giữ dấu cả trong màn chi tiết | Luôn 1 tab được đánh dấu qua mọi lần chuyển focus; 0 bộ lọc mang dấu |
| Tăng khoảng cách tên album ↔ nghệ sĩ | 6 → 8 px | — |
Đánh đổi: bìa nhỏ hơn 20 px (228 → 208) và hàng sát nhau hơn 4 px để giữ phần "1–10 / 24" trong vùng an toàn 1024 px. Chưa kiểm trên TV: độ đọc của chữ 22 px và độ nổi của gạch chân ở khoảng cách sofa.

## 8. Quyết định của người dùng sau khi thử 1.8.3 → 1.8.4
- Tên album hai dòng, chữ nghệ sĩ/năm lớn hơn, khoảng cách rộng hơn: **hoàn tác** (về 1.8.2). Lý do là sở thích của người dùng; số đo ở mục 7 chỉ còn giá trị tham khảo.
- Thay vào đó: **chữ chạy khi di chuyển tới** ô hoặc dòng có tên dài (cả lưới lẫn danh sách) — không đổi chiều cao hay khoảng cách nào.
- **Dãy tab/bộ lọc:** giữ nguyên bản 1.8.3.

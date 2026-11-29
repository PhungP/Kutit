# Phase 5 — Giao diện TV (D-pad) — trạng thái (2026-11-28)

## Đã làm (`app/`)
- Khung: thanh điều hướng trái (Đang phát · Thư viện · Loa · Cài đặt) + vùng nội dung 1920×1080, chữ ≥ 24 px, viền focus vàng luôn thấy, không hoạt ảnh.
- `ui.js`: quản lý focus không gian (D-pad), phân vùng rail/nội dung/hộp thoại. `controller.js`: trạng thái, quét có hủy, chọn/đổi tên/quên loa, phát/tạm dừng/dừng/tua ±10 s/trước/sau, lặp/ngẫu nhiên (`core/queue.js`, 8 test), âm lượng/tắt tiếng, kiểm tra thiết bị. `screens.js` + `main.js`: các màn hình, hộp thoại, phím OK/Back/mũi tên/phím media.
- **Đang phát** hiển thị: tên, nghệ sĩ, loa đang dùng + trạng thái **do loa báo**, vị trí/thời lượng/thanh tiến trình, các nút điều khiển, âm lượng. **Loa**: tên, hãng/model/IP, 6 mức xác minh dạng nhãn, khả dụng/không thấy, Quét lại/Hủy quét, menu (Chọn, Đổi tên, Kiểm tra thiết bị, Quên). **Thư viện**: chỉ 1 bài mẫu trong gói app; mục USB ghi rõ "chưa hỗ trợ". **Cài đặt**: máy chủ, số loa, xóa dữ liệu, giới hạn đã biết.
- "Kiểm tra thiết bị" chỉ báo những gì quan sát thật (mô tả, AVTransport, SOAP, âm lượng); "Phát thử" hỏi người dùng có nghe thấy không — **chỉ người dùng bấm "Có" mới ghi mức playback**.

## Cách kiểm thử và giới hạn bằng chứng
Chạy trên **S95B thật** ở chế độ debug; **không chụp được ảnh màn hình** (`Page.captureScreenshot` không phản hồi trên TV) nên **tôi chưa xem được giao diện bằng mắt**. Đã kiểm bằng: đọc DOM/cấu trúc/tọa độ (viewport 1920×1080, không phần tử focus nào ngoài màn hình), gửi phím từ Mac qua giao thức debug (mô phỏng phím remote, không phải remote thật) và đọc lại focus/trạng thái. Kết quả phát nhạc thật: vị trí 0:07→0:38 tăng đều, loa báo "Đang phát", server ghi loa tải nhạc.
**Cần người dùng nhìn TV thật để đánh giá bố cục, màu, độ đọc được.**

## Lỗi tìm thấy khi thử trên TV và đã sửa
1. `replaceChildren` và `inset` (CSS) không có trong Chromium 85 → thay bằng cách tương thích.
2. Điều hướng focus theo tâm phần tử nhảy sai với phần tử rộng (Xuống từ "Quét lại" nhảy sang thanh bên) → đổi sang khoảng cách mép/chồng lấn.
3. Phải/Trái nhảy sang hàng khác (từ "Tắt tiếng" sang "⏭") → chỉ di chuyển ngang trong cùng hàng; Trái ở cột đầu về mục menu của màn hình hiện tại; Xuống/Lên không nhảy giữa thanh bên và nội dung.
4. Đóng hộp thoại làm mất vị trí focus → khôi phục đúng phần tử trước đó.
5. Vào màn "Đang phát" từ Thư viện để focus ở thanh bên → nay vào nút Phát.
6. Một lần thử làm tôi vô tình bật/tắt "Tắt tiếng" của JBL hai lần (do focus sai, đã khôi phục về không tắt tiếng; âm lượng vẫn 7).

## Chưa làm / hạn chế đã biết
Thư viện thật (USB, nghệ sĩ/album/thể loại, tìm kiếm, ảnh bìa, yêu thích), playlist lưu trữ, nhập chữ bằng remote (đổi tên chỉ chọn tên có sẵn), đồng bộ trạng thái khi loa đang phát bài do thiết bị khác/ phiên trước điều khiển (app khởi động ở `Idle` và bỏ qua báo cáo "cũ"), hiển thị lỗi mạng chi tiết hơn, phím media chưa kiểm thử, Yamaha chưa thử, chưa đo RAM/standby.

## Xác nhận của người dùng (2026-11-28)
- Người dùng xem giao diện trên TV thật và nhận xét **"đẹp"** (nhận xét chủ quan; chưa có đánh giá chi tiết về từng màn hình).
- Hộp thoại "Bạn có nghe thấy nhạc từ loa không?" được **người dùng trả lời bằng remote thật** → registry của app ghi `playback` với `source: user-confirmed` (đọc lại từ localStorage trên TV; đủ 6 mức cho JBL L75ms, FLAC 16/44.1).

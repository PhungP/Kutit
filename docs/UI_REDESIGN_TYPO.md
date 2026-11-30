> **TRẠNG THÁI (30/11/2026): có sẵn như một KIỂU GIAO DIỆN chọn được**, không phải giao diện mặc định. Mặc định vẫn là kiểu Gốc (1.8.4). Chọn tại Cài đặt → Giao diện → Kiểu giao diện. CSS: `app/ui-typo.css`; mã: `app/skin.js` và các nhánh `TY` / `skin.is('typo')` trong `nowplaying.js`, `main.js`, `screens.js`, `libui.js`. Bản chụp và patch cũ còn ở `release/typo-redesign-*` (ngoài git).

# KutitPlay — redesign "Typography-first / Dark Hi-Fi Minimalism" (kế hoạch, hệ thiết kế, báo cáo)

Phạm vi: **chỉ giao diện** (CSS + dựng DOM). Không đổi phát nhạc, DLNA/UPnP, quét thư viện, lưu trữ, mạng, kiến trúc, tên/ID gói, **phiên bản**, chữ ký. Không commit/push/tag/release.
Lưu ý nền tảng: KutitPlay là ứng dụng web **Tizen (Samsung)**, không phải Android TV; D-pad/focus/10-foot UI áp dụng giống nhau. Màu nhấn thương hiệu hiện tại là **xanh lam #4cc2ff** (không phải tím): **giữ nguyên** vì không được đổi nhận diện.

## 1. Kiểm kê (Phase 1)
- Kiến trúc: DOM dựng bằng `h()` (ui.js); mọi màn hình là hàm thuần từ trạng thái; một lớp `Focus` hình học (4 hướng) đã kiểm bằng bộ "bò" tự động (0 ngõ cụt). Phong cách nằm gần như hoàn toàn trong `app/ui.css` (token `:root` + lớp dùng chung `.row/.card/.btn/.tile/.nav/.tab/.cbtn/.dlg`).
- Giữ nguyên: logic focus, `data-key`, mọi hành vi, cửa sổ cuộn, chữ chạy, trạng thái rỗng, hiện dần ảnh, tab/bộ lọc, ngôn ngữ vi/en.
- Thay đổi: ngôn ngữ thị giác (chữ làm trung tâm), thanh điều hướng (đánh số, chữ hoa thưa), Đang phát, Trang chủ, danh sách/lưới/thẻ, nút, hộp thoại, thông báo.
- Rủi ro: tràn chữ ở 2 ngôn ngữ (chữ dài, HOA có dấu), độ cao dòng cố định (7 dòng/trang), vùng an toàn 1024 px, tương phản chữ mờ trên OLED, hiệu năng animation.

## 2. Hệ thiết kế (đã áp dụng trong `app/ui.css`)
- **Màu:** `--bg #0a0a0b`, `--text #f4f4f2`, `--text2 #b9bac0`, `--dim #8a8b92`, nhấn `--accent #4cc2ff`; trạng thái `--ok/--warn/--bad`. Không gradient, blur, bóng; chỉ vạch `inset` làm dấu focus.
- **Chữ:** một họ phông (SamsungOne → dự phòng), **hai độ đậm 400/700**; thang `--fs-display 88`, `--fs-h1 64`, `--fs-lg 40`, `--fs-body 28`, `--fs-small 24`, `--fs-xs 20`; nhãn HOA giãn chữ `.14em`.
- **Khoảng cách/hình:** `--s1..s6` = 8/16/24/40/64/96 px; lề `--mx 96`, `--my 64`; một bán kính `--r 4px`; chuyển động `.12s/.18s`.
- **Focus:** vạch trái màu nhấn (danh sách), gạch chân (điều hướng/tab/nút chữ), viền quanh bìa (lưới Album), phím lấp đầy màu nhấn (bàn phím ảo). Không scale (trừ `scaleY` thanh tua), không glow.

## 3. Báo cáo cuối (30/11/2026)
**Màn hình đã làm và đã xem trong trình duyệt xem trước 1920×1080:** Đang phát (main, Hàng đợi có dữ liệu, Lời bài hát đồng bộ và không đồng bộ), Trang chủ, Thư viện (tab, lưới Album, danh sách), Danh sách phát (và chi tiết, menu danh sách), Nguồn, Loa, Cài đặt, hộp thoại menu, hộp thoại văn bản dài cuộn được, bàn phím ảo.
**Thành phần refactor:** `ui.css` (toàn bộ), `main.js` (điều hướng, hộp thoại), `nowplaying.js`, `screens.js`, `libui.js`, `settingsui.js`; test `uipolish.test.js`.
**Chức năng giữ nguyên:** phát nhạc, quét, DLNA/UPnP, đám mây, DB, `data-key`, logic Focus, cuộn, chữ chạy, trạng thái rỗng.
**Focus/điều hướng:** không đổi cách đi (hình học 4 hướng); bộ "bò" tự động 30 trạng thái × 2 ngôn ngữ = 594 phần tử, 0 ngõ cụt/không tới được/không quay lại được, không nội dung nào vượt y=1024.
**Cập nhật theo ảnh Concept 1:** thanh trái icon + hình chữ nhật (màu nhấn vẫn xanh lam), Đang phát bố cục chữ trái/bìa phải, tiêu đề tới 120 px, nút Phát tròn, dải "Tiếp theo" và đồng hồ; nav không còn đánh số 00–06. Hai quyết định do người dùng chọn: giữ xanh lam, giữ icon ở thanh trái (mục chọn là hình chữ nhật, không phải viên thuốc) (trái với đoạn mô tả cấm icon/khung).
**Chỉnh ở lần rà cuối:** eyebrow Đang phát một dòng; Lời bài hát (tiêu đề lớn, vạch nhấn); ô nhập bàn phím ảo 36 px; `.dscroll pre` không thừa hưởng gạch chân của ô nhập.
**Build/test:** `node --test test/` → 255 đạt, 0 lỗi. Gói xem thử dựng bằng `scripts/build-release.sh` (không đổi version).
**Vấn đề còn tồn tại / chưa kiểm:**
- Chưa thử trên TV thật: chữ HOA có dấu tiếng Việt, tương phản `--dim` trên OLED, độ đậm khi SamsungOne thiếu trọng lượng.
- Chưa xem trực quan: cửa sổ QR đám mây và hộp tìm ảnh bìa (cần mạng/dịch vụ nền; CSS của chúng không đổi so với phần đã kiểm).
- Màn Artists/Genres vẫn dùng chung lớp danh sách (chưa theo kiểu editorial riêng).
- Một test khôi phục phát có hẹn giờ thật từng lỗi một lần khi máy tải nặng; chưa tìm nguyên nhân.
**Đề xuất:** cài thử lên TV (cần bạn đồng ý), xem phản hồi về cỡ chữ/tương phản, rồi chốt số phiên bản (ví dụ 1.9.0) trước khi commit/tag/release.

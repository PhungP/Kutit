# Changelog

## 2.6.0 — Luxury Hybrid Cinema 2.0, chỉnh giao diện Gốc, hết nháy khung chọn

Đã cài trên TV; trên TV người dùng mới xác nhận hết nháy, các mục còn lại chưa được xác nhận.

- **Trang chủ Luxury mới:** ảnh bìa bài đang phát, thiết bị phát, số liệu thư viện, nghe gần đây, yêu thích, lịch sử nghe, truy cập nhanh các nguồn; không phải cuộn.
- **Hộp thoại (cả hai giao diện):** hộp xác nhận luôn bắt đầu ở **Hủy**, nút kia ghi rõ hành động (Xóa, Ẩn, Thoát…). Luxury: nút lớn, focus tô đặc, menu dài chia hai cột.
- **Hỏi trước khi thoát:** bấm Back ở mọi trang trừ Đang phát.
- **Đang phát (Luxury):** thêm dòng "Tiếp theo", nền chuyển sắc nhẹ, thông số âm thanh dạng monospace. Menu trái có ảnh bìa ở trình phát thu nhỏ.
- **Logo mới**, icon vuông trên màn hình chính; Luxury dùng logo vàng champagne.

**Giao diện gốc và thao tác** (NODE TESTED + BROWSER PREVIEW)

- Khung chọn hiện ngay, bỏ hiệu ứng chuyển màu 120 ms ở cả hai giao diện; khi dùng chuột không còn bôi đen chữ hay đổi hình con trỏ. TV VERIFIED: người dùng xác nhận hết nháy trên TV.
- Menu bài hát dài chia hai cột, không còn nút nằm ngoài màn hình.
- Trang album hiện 5 bài mỗi trang, không còn bài bị cắt ở đáy; bỏ tên album lặp hai lần.
- Thêm khoảng cách giữa các hàng nút, tiêu đề và danh sách; tên bài dài ở Trang chủ kết thúc bằng "…"; màn Thói quen gọn hơn; nút ở trang UPnP trống không còn kéo hết chiều ngang.

## 2.5.3 — Nghe thuần cho giao diện Gốc, Luxury chữ thường, tiếng Anh
- **Giao diện Gốc:** thêm nút **Nghe thuần** (màn hình đen, ảnh bìa, tên bài, 5 kiểu hiệu ứng; ▲ ▼ chuyển Nghe thuần/Môi trường); ảnh bìa trang Đang phát nâng lên 760 px, bằng Luxury.
- **Luxury:** bỏ công tắc Hiệu ứng (gradient, ánh vàng) và `ui-luxury-fx.css`; chữ hoa đổi sang chữ thường (giữ chữ hoa cho logo và dòng nhãn nhỏ phía trên tiêu đề).
- **Tiếng Anh:** dòng "Nghe hôm nay / 7 ngày / tổng" dịch đúng khi có số giờ; dòng "Không có tự cập nhật…" đã có bản dịch; ghi chú bản mới hiện theo ngôn ngữ giao diện (phần sau dòng ẩn `<!--EN-->` của ghi chú release).

## 2.5.2 — Luxury: loa và âm lượng ở trang Đang phát
- Cụm thông tin loa và âm lượng chuyển sang trang Đang phát, dưới cột tên bài hát: tên loa và trạng thái bên trái, nút loa (OK tắt/bật tiếng) và thanh âm lượng bên phải; thanh khóa mặc định, bấm OK để mở khóa rồi ◀ ▶ mới chỉnh (OK hoặc Back khóa lại).
- Bỏ khối loa và âm lượng ở đáy menu trái trên mọi màn hình. Hệ quả: chỉ chỉnh được âm lượng từ trang Đang phát.

## 2.5.1 — chỉnh trang Đang phát và âm lượng
- **Luxury, trang Đang phát:** tiêu đề nhỏ 25%, ảnh bìa lớn hơn (760 px, bỏ hàng "Tiếp theo" để lấy chỗ), khối chữ căn giữa dọc; hàng Ngẫu nhiên / Trước / Phát / Sau / Lặp chia 5 cột, Phát ở giữa; bỏ nút tắt tiếng riêng; gộp Nghe thuần và Môi trường thành một nút (▲ ▼ chuyển qua lại); bỏ "/ 005" sau chữ Đang phát.
- **Luxury, menu trái:** thông tin loa và thanh âm lượng gộp thành một khối ở đáy menu, trên mọi màn hình; OK vào thanh để tắt/bật tiếng; thanh không viền khi chưa chọn.
- **Gốc, trang Đang phát:** thông tin loa nằm cùng hàng với thanh âm lượng. Thanh âm lượng khóa mặc định; bấm OK để mở khóa rồi ◀ ▶ mới chỉnh (OK hoặc Back khóa lại); biểu tượng loa là nút tắt/bật tiếng riêng.
- **Âm lượng (mọi giao diện):** app nhớ mức âm lượng gần nhất của từng loa và hiện ngay khi khởi động, rồi thay bằng mức thật khi loa trả lời (cả khi nhận lại phiên đang phát).

## 2.5.0 — giao diện Luxury
- **Kiểu giao diện Luxury** (đen OLED, vàng champagne, viền mảnh) thay cho Typography và Gallery; bản đang dùng hai kiểu cũ tự chuyển sang Luxury. Chỉ còn hai kiểu: Gốc và Luxury.
- **Nghe thuần** và **Môi trường**: màn hình đen với ảnh bìa, tên bài, định dạng và 5 kiểu hiệu ứng (sóng, cột tần số, phổ tần, vòng tròn, ánh sáng). Hiệu ứng chỉ để trang trí (nhạc phát trên loa nên TV không có tín hiệu để phân tích), dừng khi không phát và khi TV bật giảm chuyển động.
- **Album, Nghệ sĩ, Chi tiết Album** theo bản mẫu: thẻ rộng 4 cột, trang album có ảnh bìa lớn, thẻ định dạng (FLAC, 24-bit / 96 kHz, Hi-Res) và nút tròn.
- **Trang Đang phát:** nút biểu tượng tròn; hàng Ngẫu nhiên / Trước / Phát / Sau / Lặp chia 5 cột, Phát nằm giữa ô tên bài; hàng nút phụ giãn đều.
- **Âm lượng** là thanh trượt ở đáy menu trái (◀ ▶ chỉnh, OK tắt tiếng).
- **Hiệu ứng (gradient, ánh vàng)**: công tắc trong Cài đặt, mặc định tắt; chỉ nạp thêm `ui-luxury-fx.css` khi bật.

## 2.4.0 — giao diện Gốc: trang Đang phát và menu
- **Trang Đang phát (giao diện Gốc):** Yêu thích, Hàng đợi, Lời, Chi tiết xuống hàng chân màn hình, giãn đều và căn giữa dưới ảnh bìa; nhóm âm lượng căn giữa dưới cột tên bài và nút nhạc; ảnh bìa lớn hơn, bố cục cân đối.
- **Menu bên trái (giao diện Gốc):** bỏ vạch chọn; mục đang mở tô đậm và màu xanh (UPnP màu cam).
- Typography và Gallery không đổi.

## 2.3.3 — màn UPnP gọn hơn, nhật ký lệnh
- **Màn UPnP:** bỏ nhãn BIT-PERFECT; dòng thông số hiện bitrate (do loa/máy chủ khai, hoặc trung bình từ kích thước tệp, hoặc tốc độ DSD chính xác) thay cho số kênh.
- **Chẩn đoán:** nhật ký ghi mọi lệnh làm thay đổi loa (Play, Pause, Stop, Seek, Next, Previous, đặt địa chỉ phát) và mọi lần loa đổi trạng thái. Nhờ đó xác định được loa JBL tạm dừng khi bật TV là do liên kết HDMI-ARC, không phải app (xem `docs/KNOWN_LIMITATIONS.md`).
- **An toàn:** khi bộ điều khiển khác (ví dụ mconnect) đang phát luồng riêng trên loa, phiên phát nền buông ra và không gửi Pause/Stop/phát lại đè lên.

## 2.3.2 — chỉnh giao diện
- **Ô đang phát thu nhỏ (góc dưới trái):** dòng thông tin file nhạc cùng màu chữ "Play" của từng giao diện; tên bài không đổi màu khi chọn; giao diện Gốc cũng có dòng thông tin dưới tên bài.
- **Trang chủ (Gốc):** chỉ hiện số dòng vừa trong vùng an toàn, không còn dòng bị cắt ở đáy màn hình.
- **Thư viện:** bỏ chữ "(Back: quay lại)" ở tiêu đề.

## 2.3.1 — hoàn thiện màn UPnP
- **Giao diện:** mục UPnP có màu cam riêng (kể cả ô chọn), ảnh bìa lớn không viền, nhãn Hi-Res đặt góc phải dưới ảnh bìa, nút Trước/Sau/tua chỉ hiện khi loa hỗ trợ, căn lại hàng nút.
- **Tên bài dài:** tên ngắn hoặc đến 2 dòng đứng yên; từ 3 dòng trở lên chạy thành một dòng chữ chạy. Sửa lỗi tên có dấu tiếng Việt chồng bị chạy nhầm.
- **DSD:** hiện "DSD64/128/256" thay cho "352.8 kHz · 8-bit" (máy chủ mô tả DSD theo kiểu PCM/byte).
- **Nhật ký:** mỗi bài ghi một dòng "stream info" (protocolInfo, tần số, bit, kênh, đuôi tệp; không ghi địa chỉ luồng) để biết máy chủ gửi DSD hay PCM.

## 2.3.0 — mục UPnP: xem loa UPnP/DLNA đang phát gì
- **Mục "UPnP" mới trong menu:** hiển thị bài mà loa UPnP/DLNA (ví dụ JBL L75ms) **đang thật sự phát**, kể cả khi bài do mconnect hay bộ điều khiển UPnP khác bắt đầu; không dùng hàng đợi của KutitPlay. Tên bài, nghệ sĩ, album, ảnh bìa do loa báo, thời lượng, vị trí, trạng thái; bài kế tiếp khi loa báo.
- **Không giành quyền điều khiển:** mở màn hình, thăm dò hay nhận sự kiện không bao giờ đổi bài hay phát/dừng; chỉ nút bạn bấm mới gửi lệnh (Phát/Tạm dừng, Dừng, Trước/Sau và tua 10 giây khi loa báo hỗ trợ).
- **Nhãn:** Hi-Res theo tần số/độ sâu bit loa báo; BIT-PERFECT cho luồng lossless phát thẳng từ máy chủ (nhãn theo định dạng, không phải số đo).
- **Giao diện kiểu JBL**, màu cam chỉ trong mục UPnP; nút điều khiển bằng biểu tượng.
- Dịch vụ nền lên v10 (API `/api/monitor*`, nhận sự kiện GENA từ loa). Chi tiết và hạn chế: `docs/UPNP_MONITOR.md`. **Chưa kiểm chứng trên JBL L75ms thật**; các mục TV VERIFIED sẽ cập nhật sau khi thử.

## 2.2.5 — ảnh bìa thư mục đám mây, thứ tự ưu tiên ảnh bìa
- **Thư mục Google Drive / OneDrive (kể cả "Được chia sẻ với tôi") hiện ảnh bìa** lấy từ file ảnh trong thư mục (`cover`, `folder`, `front`, `album`, `art`… .jpg/.png, dưới 4 MB); các thư mục con được đọc nền (tối đa 24) để ô thư mục có bìa ngay.
- **Thứ tự ưu tiên ảnh bìa:** lựa chọn của người dùng → ảnh nhúng trong file nhạc → ảnh file trong thư mục. "Không bìa" vẫn chặn ảnh thư mục.

## 2.2.4 — duyệt thư mục đám mây kiểu lười, báo lỗi Drive rõ hơn
- **Google Drive / OneDrive: không quét cả cây nữa.** Mở Thư viện → Thư mục → nguồn đám mây: chỉ đọc đúng thư mục bạn mở (kèm "Làm mới"); bài hiện theo tên tệp và phát được ngay. Album/Nghệ sĩ/Bài hát chỉ chứa bài đã quét đầy đủ (nút "Quét" ở mục Nguồn vẫn còn).
- **Drive:** gặp giới hạn tốc độ (429, 403 rateLimit) hoặc lỗi máy chủ 5xx thì chờ và thử lại tối đa 4 lần; lỗi 403 hiện đúng lý do của Google thay vì "đăng nhập bị từ chối"; danh sách "Được chia sẻ với tôi" không còn dùng orderBy.

## 2.2.3 — xác nhận khi ẩn, con trỏ mặc định ở "Đóng", hiện lại mục đã ẩn
- **Mọi nút "Ẩn bài này" / "Ẩn thư mục chứa bài"** (kết quả phổ tần, Chi tiết, menu bài) giờ hỏi xác nhận; con trỏ mặc định ở **"Hủy"**. Nút "Ẩn thư mục" ở đầu thư mục vẫn có hộp xác nhận.
- **Cửa sổ phổ tần:** con trỏ mặc định ở nút **"Đóng"**.
- **Hiện lại:** Cài đặt → Thư viện → "Bài và thư mục đã ẩn — hiện lại (N)": bấm một dòng để hiện lại bài/thư mục đó, hoặc "Hiện lại tất cả".

## 2.2.2 — màu phổ tần đúng bảng màu Spek, sửa nút "Đóng" bị khuất
- Spectrogram dùng đúng **bảng màu "spectrum" của Spek** (công thức của SoX: đen → xanh/tím → đỏ → cam → vàng → trắng) trên thang -120…0 dBFS.
- Cửa sổ phổ tần: các nút ("Ẩn bài này", "Ẩn thư mục chứa bài", "Đóng") xếp **một hàng** dưới hình, hình nhỏ lại (760 px) nên "Đóng" không còn bị khuất.

## 2.2.1 — phổ tần dạng spectrogram như Spek
- "Kiểm tra phổ tần" giờ vẽ **spectrogram kiểu Spek**: thời gian ngang, tần số dọc (kHz), màu theo mức dBFS (đen → tím → đỏ → cam → vàng → trắng), thang màu dB bên phải, tiêu đề tên bài · định dạng · tần số mẫu; vạch đứt chỉ tần số nội dung dừng. Kết luận chất lượng giữ nguyên bên dưới. Test: 378.

## 2.2.0 — thư mục được chia sẻ, phổ tần, ẩn bài/thư mục
- **Google Drive / OneDrive quét và phát cả mục được chia sẻ:** mỗi nguồn đám mây có thêm thư mục ảo "Được chia sẻ với tôi" ở gốc (Drive: `sharedWithMe`, lối tắt thư mục, ổ dùng chung; OneDrive: `sharedWithMe` và thư mục đã "Thêm lối tắt vào OneDrive", bài của ổ khác được định danh `driveId~~itemId`). **OneDrive cần quyền `Files.Read.All`:** thêm quyền này trong Entra rồi **đăng nhập lại** nguồn (tài khoản cũ chỉ có `Files.Read` vẫn quét phần của mình bình thường, riêng thư mục chia sẻ báo lỗi hướng dẫn đăng nhập lại). Làm mới token không còn gửi `scope` nên không làm hỏng tài khoản cũ. Google Drive không đổi quyền.
- **Kiểm tra phổ tần** (Chi tiết bài / menu bài → "Kiểm tra phổ tần"): đọc tối đa 16 MB đầu của tệp gốc (USB, DLNA, WebDAV, đám mây), giải mã bằng bộ giải mã của trình duyệt TV, vẽ phổ trung bình, tìm tần số nội dung dừng (cắt lowpass) và kết luận: tốt / khá / thấp / kém; cảnh báo tệp lossless nhiều khả năng chuyển từ MP3/AAC, hoặc 96/192 kHz nhưng chỉ tới ~22 kHz (nâng mẫu). Không phân tích được DSD/WMA. Không chuyển mã khi phát, không lưu gì.
- **Ẩn bài / ẩn thư mục:** từ kết quả phổ tần, menu bài, Chi tiết, hoặc nút "Ẩn thư mục" ở đầu một thư mục. Mục ẩn vẫn nằm trong chỉ mục (quét lại không làm hiện lại), hiện lại ở Cài đặt → Thư viện → Mục đã ẩn (từng mục hoặc "Bỏ ẩn tất cả"). Được lưu cùng yêu thích/lịch sử nên đi theo sao lưu.
- Test: 377 (+6: thư mục chia sẻ, ẩn mục, phổ tần).

## 2.1.7 — kiểm tra bản mới không dùng bộ nhớ đệm
- Yêu cầu tới GitHub dùng `cache: 'no-store'`: Chromium của TV không còn trả kết quả cũ (báo 2.1.5 khi đã có 2.1.6).

## 2.1.6 — sửa lỗi "chưa cấu hình kho cập nhật"
- Bản cũ đã lưu `updateRepo` rỗng nên đè lên kho mặc định `PhungP/Kutit`; giờ giá trị rỗng không hợp lệ và tự dùng mặc định.

## 2.1.5 — thông báo bản mới và hướng dẫn tải/cài trên TV
- **Tự báo khi có bản mới:** sau khi mở app (và mỗi 6 giờ), nếu bật "Tự báo khi có bản mới" (mặc định bật; Cài đặt → Cập nhật) app hỏi GitHub (`PhungP/Kutit`, mặc định) **tối đa 1 lần/ngày**, lỗi mạng thì thử lại sau 1 giờ. Có bản mới → hiện thông báo một lần cho mỗi phiên bản và thẻ "Có bản mới X" ở Trang chủ dẫn tới Cài đặt → Cập nhật.
- Màn Cập nhật: ghi chú bản mới, nút tải về TV + kiểm SHA-256, **Mã QR trang tải** (quét bằng điện thoại), "Cách cài đặt" cập nhật cho gói `.zip` unsigned (giải nén, ký bằng chứng chỉ Samsung của bạn, `tizen install`). Nhận cả tệp `.wgt` lẫn `.zip` đính kèm bản phát hành.
- App **không tự cài** (Tizen không cho phép). Tắt tự báo thì app không gọi mạng ra ngoài. Test: +1 (371).

## 2.1.4 — sửa lỗi "liên tục mất kết nối" với loa UPnP chậm (JBL L75ms) (test 370)
- **Nguyên nhân (đo trên TV 09/12/2026):** JBL nghỉ một lúc rồi trả lời lần đầu mất ~8 s (12 lần `GetTransportInfo`: 8,0 / 8,0 / 2,7 / 1,2 s rồi 0,02 s); trong khi client chỉ đợi 6 s và mỗi lần dò định kỳ bị cắt ở 3 s (thêm ở 2.1.1), nên lần Play đầu báo "speaker unreachable" và vài lần dò chậm liên tiếp bị coi là mất loa (nhật ký: lặp "unreachable / reachable again"). Thêm: JBL đổi cổng điều khiển sau khi tắt/bật, nhưng dịch vụ chỉ dò lại khi đã ở trạng thái "disconnected", không dò khi Play đầu lỗi; giao diện gửi lại cổng cũ cho tới khi xóa rồi thêm lại loa.
- **Sửa:** chờ tối đa 12 s mỗi lần gọi loa UPnP (trước 6 s) và 10 s cho mỗi lần dò (trước 3 s); loa UPnP chỉ bị coi là mất kết nối khi các lần dò lỗi kéo dài ≥ 12 s (ngoài 3 lần liên tiếp); khi `SetAVTransportURI` lỗi mạng thì dò lại loa bằng UDN (SSDP) một lần rồi thử lại; giao diện chờ tới 40 s cho lệnh Play và cập nhật địa chỉ/cổng loa trong danh sách ngay cả khi Play lỗi. Loa TV và Cast không đổi hành vi.
- Test: +2 (`session`: cổng đổi trước lần Play đầu; vài lần dò chậm chưa bị coi là mất kết nối) → 370, chạy trên cả Node 26 và Node 12.16.3.

## 2.1.3 — biểu tượng cho thư mục gốc của thư viện (test 368; đã thử trên trình duyệt, chờ thử trên TV)
- Tab Thư viện → Thư mục, ở cả dạng Lưới (ô bìa lớn) và Danh sách (biểu tượng nhỏ bên trái): **OneDrive** và **Google Drive** dùng logo gốc (SVG lấy từ Wikimedia Commons, nhúng sẵn trong app, không tải từ mạng); **DLNA** biểu tượng máy chủ; **WebDAV** biểu tượng quả cầu; **USB** biểu tượng USB; **bộ nhớ TV** biểu tượng màn hình TV.
- Logo OneDrive/Google Drive là nhãn hiệu của Microsoft/Google, chỉ dùng để nhận biết nguồn thuộc dịch vụ nào.

## 2.1.2 — nhóm P3 của kiểm toán (test 368, cả Node 26 và Node 12.16.3 thật; đã thử trên TV 07/12/2026)
- **Dịch vụ:** (S-1) URL nguồn WebDAV/đám mây trỏ về chính máy này (loopback, link-local…) bị từ chối ngay khi nạp bài, trả 400 thay vì 500; (S-3) `proxyRemote` không còn để lỗi thành unhandled rejection; (S-4) danh sách ổ đọc từ đĩa được nhớ 1 giây thay vì liệt kê hai lần mỗi yêu cầu `/m`; (S-5) danh sách WebDAV bỏ tên `.`, `..` hoặc chứa `/`, `\`; (SEC-4) tối đa 256 kết nối đồng thời; (SEC-6) trang điện thoại (sao lưu, đám mây) gửi `Content-Security-Policy` (chỉ mã nội tuyến, không tải gì từ ngoài, không nhúng khung).
- **Loa TV (P3-6):** hộp thư bỏ lệnh quá 6 giây chưa được giao diện lấy, nên giao diện vừa tỉnh dậy không phát lại lệnh cũ.
- **Công cụ:** `scripts/node12-shim.js` + `scripts/run-tests-node12.js` chạy toàn bộ test bằng bộ chạy tối giản (không cần `node:test`), để chạy được trên Node 12.16 thật (đã chạy **366/366 trên Node v12.16.3 thật** và trên Node 26; không tìm thấy lỗi sản phẩm nào, chỉ khác biệt môi trường trong mã test).
- **Phiên phát Cast:** (S3) hết bài được nhận ra bằng `idleReason FINISHED` của Cast và ngưỡng 2% độ dài (tối thiểu 4 s), nên tick trễ hoặc độ dài thẻ lệch vài giây không còn bị coi là "loa dừng sớm" rồi phục hồi; (S5) khi ứng dụng khác chiếm loa Cast, phiên dừng và không tự khởi chạy lại đá ứng dụng kia ra (màn chờ Backdrop không tính là ứng dụng lạ).
- **Giao diện TV:** thêm `Content-Security-Policy` (thẻ meta trong `index.html`): chỉ mã/CSS cùng gốc hoặc nội tuyến, không `eval`, không `<object>`, không form, `base-uri 'none'`; ảnh/âm thanh/kết nối vẫn cho http(s) vì nguồn nhạc và bìa nằm trên LAN. Kiểm trong trình duyệt: không có vi phạm; cần thử trên TV.
- Còn mở: S4 (lệnh Dừng không tới được TV khi giao diện đóng băng, hiếm; chỉ ghi nhận).

## 2.1.1 — ổn định hóa sau kiểm toán 2.1.0 (nhóm P1 + P2; test Node 364; đã thử trên TV 07/12/2026: người dùng xác nhận phát từ USB, chọn loa khác dừng loa cũ, Loa TV qua Home; `tv-smoke.sh` trên Node v12.16.3 thật: dịch vụ v9, POST thiếu header bị 403, quét Cast thấy 2 thiết bị; test vẫn chưa chạy trên Node 12)
Chi tiết phát hiện: `docs/AUDIT_2.1.0.md`. Không thêm tính năng.
- **Bảo mật K-1:** mọi `POST /api/*` cần header `X-Kutit: 1` (header tùy biến buộc trình duyệt gửi preflight mà dịch vụ không bao giờ trả lời), nên trang web mở trên TV không còn vô hiệu hóa dịch vụ (`/api/retire`) hay giả lệnh. Giao diện (`controller.js` http), dịch vụ mới tự gọi `retire` (`service.js`) và test đã được cập nhật; GET không đổi.
- **Phiên phát:** (P2-1) chọn loa khác khi đang phát nay dừng phiên cũ và thôi theo dõi nó; (P2-2) mất kết nối quá 3 phút thì phiên kết thúc (idle), không tự phát lại khi loa trở lại; (P2-3) phục hồi đang khởi động không bị kích hoạt lại (trước đây đốt hết 5 lần phục hồi); (P2-4) mỗi lệnh gọi của tick giới hạn 3 s, lệnh người dùng chờ khóa quá 10 s bị bỏ (không còn nhảy hai bài); (P3-7) Loa TV không chờ 12 s khi chưa có giao diện.
- **Loa TV:** (P2-5) một lần đồng bộ đang bay không thể khởi động `<audio>` sau khi đã bỏ chọn loa.
- **CSS:** bỏ `inset:0` trong `ui.css` (Chromium 85).
- **Công cụ:** `scripts/check-syntax.js` (cú pháp Node 12 / Chromium 85, `app/core` = `src/core`; gọi trong test và trong hai script build), `scripts/tv-smoke.sh` (kiểm chỉ đọc dịch vụ trên TV), `docs/NODE12_TESTING.md`.
- Tài liệu: thêm `README.md` gốc, sửa các dòng lỗi thời/quá mức trong `KNOWN_LIMITATIONS`, `CLOUD_SETUP`, `FEATURE_IMPLEMENTATION_STATUS` (WAV chỉ âm thử), `INSTALL` (bỏ IP LAN riêng).
- **Nhóm P2 (chưa thử trên TV):** (K-3) bộ tách khung Cast nối danh sách mảnh thay vì ghép lại mỗi lần (hết O(n²)); (K-4) hàng đợi tối đa 20000 bài, thêm bài dùng một `Set`; (K-5) 413 khi hàng đợi đầy, số token media bị chặn; (P3-8) xáo + lặp-tất-cả không phát lại bài vừa hết; (K-6) `/api/session/play` chỉ nhận loa Cast ở địa chỉ mạng riêng, loa UPnP ở mạng riêng (loopback chỉ cho loa thử), `controlUrl` phải cùng máy với loa; (K-7) `netguard` chặn thêm `localhost.localdomain`, `*.localdomain`, `ip6-localhost`, `fec0::/10`, `64:ff9b::/96`, dạng IPv4-compatible, và máy khách HTTP của dịch vụ từ chối tên phân giải về địa chỉ nội bộ (`app/service/safelookup.js`); (S1) mở lại giao diện thì nhận lại phiên đang phát trong dịch vụ; (S2) dịch vụ đã `retired` không còn được coi là còn sống; kiểm tra codec theo từng loa: Loa TV và Cast chỉ nhận định dạng đã xác nhận (mp3, flac, wav, aac/m4a, ogg/opus; Loa TV còn hỏi chính `<audio>`), từ chối DSD/ALAC/WMA/lạ kèm gợi ý chuyển sang UPnP/DLNA, UPnP không bị hạn chế; (S-2) khôi phục sao lưu chỉ nhận nguồn DLNA/WebDAV có địa chỉ http(s), không mật khẩu.
- **Màn Loa:** ba ô cố định luôn hiện cùng lúc — Loa TV / UPnP-DLNA / Google Cast; ô đang dùng sáng và ghi tên loa, hai ô kia ghi "chưa chọn".
- Test: +8 (`security` K-1, `session-local` P2-2/3/4/P3-7, `localplayer` P2-5, `localspeaker` P2-1, `syntax`) → 357; nhóm P2 thêm `hardening-p2` (8 test) → 364. Còn mở: S-3…S-5, S3–S5, P3-6, SEC-4/6, CSP trong `AUDIT_2.1.0.md`.

## 2.1.0 — "Loa TV": phát nhạc bằng chính loa của TV (test Node 349; người dùng đã thử trên TV; chưa chạy test trên Node 12 thật)
- **Chọn "Loa TV"** (màn Loa, nút cạnh "Thêm loa theo IP") như một loa thường: hàng đợi, lặp/xáo, chuyển bài, tua, tạm dừng, âm lượng dùng lại đúng phiên phát của dịch vụ nền. Dịch vụ nền không có đầu ra âm thanh nên **giao diện phát bằng phần tử `<audio>`**, nói chuyện với dịch vụ qua `POST /api/local/sync` (loopback, kiểm `Host`, thân ≤ 2 KiB, dịch vụ phiên bản 9).
- Giao thức: giao diện hỏi mỗi ~300 ms (gửi trạng thái, vị trí, âm lượng, lỗi); dịch vụ trả các lệnh chưa được xác nhận (nạp bài, phát tiếp, tạm dừng, dừng, tua, âm lượng, tắt tiếng). Lệnh đánh số, xác nhận theo `epoch` nên dịch vụ khởi động lại không làm giao diện bỏ sót/lặp lệnh; nạp bài hoặc dừng thay thế các lệnh đang chờ.
- **Giới hạn:** nhạc **dừng khi thoát ứng dụng (Home)** (Samsung đóng băng giao diện); quay lại thì dịch vụ thấy giao diện trở lại và **tự phát tiếp từ vị trí cũ**. Nút âm lượng trong ứng dụng chỉ chỉnh mức của ứng dụng, âm lượng tổng chỉnh bằng remote. Không phát được DSD; định dạng khác tùy TV (lỗi `<audio>` được báo rõ). Chỉ phát nhạc từ USB, DLNA, WebDAV, đám mây (như Cast).
- Mã: `src/core/localdriver.js` (bộ điều khiển `<audio>` dùng chung, test bằng audio giả), `app/localplayer.js` (nối vào giao diện, chỉ chạy khi Loa TV đang được chọn; chọn loa khác là tắt tiếng ngay), `app/service/localhub.js` (hộp thư lệnh), `app/service/localplayer.js` (client cùng giao diện với UPnP/Cast), `registry.upsertLocal`, `profiles`, `screens`/`main`.
- **Người dùng đã xác nhận trên TV (04/12/2026):** chọn Loa TV, phát từ USB, tạm dừng/tua/chuyển bài/âm lượng, FLAC hi-res, DSD bị từ chối; sau khi sửa lỗi Home → quay lại, nhạc tiếp tục phát. **Lỗi đã sửa trước phát hành:** bấm Home làm Samsung tạm dừng `<audio>`, phiên phát hiểu nhầm là người dùng tạm dừng (nhạc phát vài giây rồi dừng). Nay trình phát tự phát tiếp phần tử bị hệ thống dừng và phiên phát bỏ qua trạng thái dừng thoáng qua 6 giây sau khi ứng dụng quay lại.
- Kiểm: `<audio>` thật trong Chromium: nạp WAV, phát, tạm dừng, tiếp, tua, âm lượng, hết bài, URL hỏng (báo lỗi), dừng. Bố cục màn Loa xấu nhất (3 loa UPnP + Cast) vẫn dưới y=1024.
- Test: +17 (`test/localplayer.test.js` 10, `test/session-local.test.js` 4, `test/localspeaker.test.js` 3) → 349.

## 2.0.0 — Google Cast: quét VÀ phát tới loa Cast (test Node 332; thử thật trên loa JBL L75ms từ Mac, từ dịch vụ nền của TV qua API, và người dùng đã thử trên TV bằng giao diện/remote)
- **Quét loa Google Cast** (Loa → "Quét lại" quét cả UPnP và Cast, hoặc nút "Quét Google Cast"). Dịch vụ nền gửi truy vấn **multicast DNS** `_googlecast._tcp.local` từ cổng ngẫu nhiên nên thiết bị trả lời unicast thẳng về (RFC 6762 §6.7); thêm một bộ nghe thụ động best-effort trên nhóm mDNS. Thiết bị tìm thấy được lưu trong danh sách loa (mục "Google Cast" của màn Loa: tên, kiểu máy, loại loa/nhóm/video, địa chỉ; tối đa 3 hàng, ít hơn khi có nhiều loa UPnP để không tràn vùng an toàn; phần còn lại trong hộp thoại "Thiết bị Google Cast"; thiết bị trùng IP với một loa UPnP được đánh dấu).
- **Phát nhạc tới loa Cast** (chọn như loa thường: OK trên hàng → "Chọn loa này"): dịch vụ nền nói giao thức **CASTV2** (TLS cổng 8009, protobuf), mở "ứng dụng nhận nhạc mặc định" (`CC1AD845`), nạp URL của tệp trên TV; **thiết bị tự tải TỆP GỐC từ TV, không chuyển mã** (như UPnP). Hỗ trợ phát/tạm dừng/dừng/tua/trước/sau/lặp/xáo, âm lượng và tắt tiếng của thiết bị, tự chuyển bài khi hết bài (đã thử trên loa thật), nối lại khi rớt kết nối và phục hồi khi thiết bị dừng sớm (mới thử với thiết bị giả; dùng lại toàn bộ logic của `session.js`). Chuyển giữa loa UPnP và loa Cast dừng loa cũ (và giải phóng ứng dụng nhận trên thiết bị Cast).
- **Giới hạn đã biết:** không phát được **DSD** (từ chối trước kèm thông báo; chọn loa UPnP); định dạng phát được: MP3, AAC/M4A, FLAC, WAV, OGG/Opus; FLAC độ phân giải cao tùy thiết bị (chưa kiểm); chỉ phát nhạc từ USB/DLNA/WebDAV/đám mây (không phát tệp cục bộ trực tiếp); không gapless; chỉ ứng dụng nhận nhạc mặc định của Cast.
- **Điều đo được trên loa thật (JBL L75ms):** mở ứng dụng nhận mất ~3 giây và **đôi khi thiết bị hủy lần mở đầu (`LAUNCH_ERROR CANCELLED` sau ~5 giây)**; lần thử lại thành công → client thử lại tối đa 3 lần trong ngân sách 11 giây. Phản hồi `GET_STATUS` sau khi hết bài là danh sách rỗng (client coi là "không có media", `session.js` tự chuyển bài nhờ vị trí/thời lượng đã ghi).
- Mã: `src/core/mdns.js` (mDNS), `src/core/castv2.js` (protobuf `CastMessage`, khung gói, thông điệp, phân tích trạng thái; chịu được dữ liệu độc hại), `app/service/castscan.js` (UDP), `app/service/castplayer.js` (TLS, cùng giao diện với client UPnP nên `session.js` gần như không đổi), API loopback `GET /api/cast/scan` (dịch vụ **v8**), `POST /api/session/play` nhận `renderer.kind='cast'` (kiểm IP LAN/cổng, từ chối loopback/link-local), `Registry.upsertCast/recordCastScan` (loa Cast là `kind:'cast'`, udn `cast:<id>`, tối đa 30; quét UPnP không đụng tới), hồ sơ trạng thái/chi tiết cho Cast, `Controller.castScan()`/đường phát qua dịch vụ.
- Kiểm: quét **thật** trên LAN từ Mac thấy 3 thiết bị Cast; **phát thật trên loa JBL L75ms từ Mac** qua dịch vụ và session thật (hạ âm lượng loa xuống thấp trước, trả lại đúng mức cũ sau): phát, tạm dừng (vị trí đứng yên), tiếp tục, tua, đặt âm lượng (thiết bị xác nhận), tắt/bật tiếng, tự chuyển sang bài 2 rồi kết thúc hàng đợi. Thiết bị Cast giả (máy chủ TLS) trong test mô phỏng cả lỗi nạp, rớt mạng, thiết bị im lặng/độc hại, hủy mở ứng dụng.
- **Thử trên TV (03/12/2026):** gói cài lên TV; qua `sdb forward` tôi gọi API dịch vụ của TV: `GET /api/cast/scan` thấy JBL L75ms và Google Home Mini (lần này 2 thiết bị, không thấy Android TV box trong 4 giây — thiết bị có thể trả lời chậm), rồi `POST /api/session/play` với loa JBL làm renderer Cast và một tệp WAV 3 giây do Mac cung cấp qua proxy của TV: **dịch vụ Node 12 trên TV mở TLS tới loa, mở ứng dụng nhận nhạc, nạp URL, loa phát hết 3 giây (loa tải tệp từ TV) và hàng đợi kết thúc**, mất 1,8 giây tới "playing". Chưa thử bằng giao diện/remote và chưa thử nhạc từ USB.
- **Người dùng đã xác nhận trên TV (04/12/2026):** chọn loa Cast trong mục Google Cast, phát nhạc từ USB, các điều khiển (tạm dừng/tua/âm lượng/chuyển bài), thử FLAC độ phân giải cao (báo OK; không rõ thiết bị có hạ mẫu hay không) và việc từ chối DSD. **Chưa có xác nhận riêng:** đổi qua lại giữa loa UPnP và loa Cast khi đang phát trên TV (đã test bằng thiết bị giả), phục hồi khi ứng dụng khác chiếm loa Cast.
- Test: +55 (`test/mdns.test.js`, `test/castscan.test.js`, `test/castv2.test.js`, `test/castplayer.test.js`, `test/session-cast.test.js`, `test/castspeaker.test.js`) → 332.

## 1.9.1 — kiểm toán và gia cố sau 1.9.0 (chi tiết `docs/RELEASE_AUDIT_1.9.0.md`; test Node 277/277; người dùng đã cài thử trên TV, **chưa báo kết quả từng mục**; chưa chạy test trên Node 12)
Bản vá, không tính năng mới. Mỗi mục có PoC tái hiện trước khi sửa và test hồi quy. Không đổi kiến trúc, tên hay mã gói.
- **Phát nhạc:** (F1) bắt đầu phát trên loa khác nay **dừng loa cũ** (trước: loa cũ vẫn phát); (F2) bài không đọc được / quá nhiều lần phục hồi để trạng thái **`error` + thông báo** (trước: tick kế tiếp ghi đè thành `stopped`, lỗi biến mất); (F3) loa nằm ở `PAUSED_PLAYBACK` sau lần Play đầu được **phục hồi sau 15 giây** (trước: kẹt "preparing" mãi); (F4) giao diện về **Stopped** khi dịch vụ vừa khởi động lại báo `idle` (trước: vẫn hiện Playing); (F5) lệnh tua khôi phục bị loa từ chối (701) được **thử lại tối đa 3 lần** (trước: bài phát lại từ đầu); (F6) tua do người dùng bấm không còn bị lệnh tua khôi phục cũ ghi đè.
- **Ảnh bìa:** (C1) ô album/thư mục/nguồn **bỏ qua bài đã bị ẩn** khi chọn bài làm bìa (trước: ô trống dù bài khác có ảnh); (C2) lưu thất bại (bộ nhớ đầy) nay **báo cho người dùng** thay vì "Đã đặt ảnh bìa"; (C3) "Bỏ ảnh bìa đã chọn" cho biết đã bỏ ảnh của **bài / album / thư mục**.
- **Bảo mật:** chuyển hướng proxy/đám mây tới loopback/link-local bị từ chối, bỏ thông tin đăng nhập khi khác origin (`core/netguard.js`); `/api/*` kiểm `Host`; thân JSON không phải đối tượng không còn làm treo/sập; danh sách cho phép ảnh bìa từ chối cổng khác mặc định. Còn lại và lý do: `docs/SECURITY.md`.
- **CSS:** Typography/Gallery bỏ thuộc tính `inset` (Chromium 85 chưa hỗ trợ), dùng `left:0;top:0`.
- Test: +14 (`test/security.test.js` 5, `test/audit-playback.test.js` 6, `test/covers.test.js` 2, `test/skin.test.js` 1) → 277. Ba lần chạy liên tiếp trước khi thêm test CSS cuối: 276/276, ~14 giây mỗi lần.

## 1.9.0 — kiểu giao diện chọn được (Gốc / Typography / Gallery), tìm ảnh bìa có độ phân giải + nguồn, sửa ảnh bìa thư mục, bỏ giao diện tiếng Trung/Hàn (test Node + xem trước 1080p; người dùng đã cài thử trên TV; **chưa xác nhận riêng**: tìm ảnh bìa qua mạng thật)
- **Bỏ giao diện zh/ko theo yêu cầu** (còn Tiếng Việt, English): xóa `app/lang/{zh,ko}.*`, trang điện thoại (đăng nhập đám mây, sao lưu) chỉ vi/en, bỏ phông CJK khỏi CSS, sửa ghi chú ở Cài đặt; người từng chọn zh/ko tự về Tiếng Việt. `app/lang` còn ~164 KB.
- **3 kiểu giao diện chọn được** (Cài đặt → Giao diện → Kiểu giao diện; bấm để chuyển vòng): **Gốc** (mặc định, đúng như 1.8.4, mã và CSS không đổi), **Typography** (chữ lớn, thanh trái có icon, hàng đánh số, dải "Tiếp theo", đồng hồ; focus là ô chữ nhật rỗng viền màu nhấn) và **Gallery** (theo ảnh mẫu: nền đĩa than, viên thuốc tím ở thanh trái, bìa bên phải, tên bài + nghệ sĩ xếp chồng, chip FLAC, hàng "Gần đây" bằng bìa). Gallery dùng màu tím và `@import` Typography nên tệp CSS chỉ ~2 KB. Mỗi kiểu một tệp CSS; trang chọn **một** tệp trước khi vẽ (`app/skin.js`, khóa `g2p.skin`), nên kiểu không dùng không tốn RAM. Đổi kiểu có hiệu lực ngay. Nền đĩa than là SVG vẽ tay (`app/img/vinyl.svg`, 5 KB; `node scripts/gen-vinyl.js` sinh lại), không phải ảnh chụp như mẫu. Kiểu **Studio** từng có trong bản thử đã **bị gỡ** theo yêu cầu; ai đã chọn Studio tự về kiểu Gốc.
- **Typography chỉnh theo góp ý:** tên bài tối đa 104 px, dãn dòng 1,14 để hiện đủ chân chữ; nghệ sĩ, album, dòng âm thanh nằm **ngay dưới tên bài** (khoảng trống dồn xuống trước thanh tua, thanh tua và nút không xê dịch); focus là ô chữ nhật rỗng thay cho gạch chân/vạch bên.
- **Tìm ảnh bìa trực tuyến dễ dùng hơn:** ô từ khóa **tự điền sẵn album + nghệ sĩ + tên bài** (bỏ chữ trùng; tệp chưa có thẻ thì dùng tên tệp đã làm sạch), người dùng chỉ sửa nếu cần; để nguyên thì vẫn dùng tìm chính xác theo nghệ sĩ + album. Mỗi ảnh tìm được hiện **tên, nghệ sĩ, độ phân giải (nổi bật) và nguồn** (MusicBrainz/Cover Art Archive, Deezer, iTunes); màn "Dùng ảnh này cho…" cũng ghi độ phân giải và nguồn. Độ phân giải là **cỡ danh định của ảnh sẽ tải về** theo nguồn (CAA 500 px, Deezer 1000 hoặc 500 px, iTunes 600 px), không phải số đo từng tệp. Lõi `artsearch.js` thêm trường `px` cho mỗi ảnh.
- **Sửa lỗi: ảnh bìa đã chọn cho cả thư mục không hiện ở danh sách bên ngoài, chỉ hiện khi mở thư mục** (người dùng báo trên TV). Hai nguyên nhân: (1) bộ nhớ đệm của các tab lớn (Album, Nghệ sĩ, Bài hát, Thư mục, Thể loại) và các màn thư mục đã mở không tính việc đổi ảnh bìa (`covers.rev`) nên lưới giữ bản cũ; (2) ô thư mục/nguồn/album chỉ chọn làm bìa bài có **ảnh nhúng hoặc đường dẫn ảnh sẵn**, nên thư mục không có ảnh nhúng (đúng trường hợp cần tìm ảnh trực tuyến) không bao giờ nhận ảnh đã chọn. Nay `Library.albums()` / `folderChildren()` nhận thêm `has(t)` (bài có ảnh do người dùng chọn), controller có `hasCover(t)`, khóa đệm và điều kiện dựng lại màn thư mục đã mở có `covers.rev`. Test hồi quy +1.
- Dung lượng: gói 268 → 280 KB. Test: +10 (`test/skin.test.js`, `test/artsearch.test.js`, `test/covers.test.js`). Tổng 263.

## 1.8.4 — hoàn tác phần lưới Album của 1.8.3 theo yêu cầu, thêm chữ chạy khi chọn (test Node + đo trong trình duyệt xem trước; **chưa thử trên TV**)
- **Hoàn tác về giao diện 1.8.2:** tên album **một dòng** có "…"; tên 24 px, nghệ sĩ · năm 20 px; khoảng cách tên ↔ nghệ sĩ và giữa các hàng như cũ; bìa 228 px; "1–10 / 24" như cũ (đo: ô 317 px, bìa 228, chữ 24/20 px, khoảng cách hàng 16 px — đúng bằng 1.8.2). Việc tách "năm" khỏi dòng nghệ sĩ của 1.8.3 cũng bỏ.
- **Mới: chữ chạy khi di chuyển tới ô/dòng:** tên dài bị cắt "…" lúc nghỉ; **khi ô (lưới) hoặc dòng (danh sách) đang được chọn, tên chạy tới cuối rồi quay lại** (≈70 px/giây, dừng ngắn ở hai đầu); rời đi là dừng và về lại "…". Áp dụng cho tên trong lưới (Album, Thư mục) và cho tên + dòng phụ trong mọi danh sách (Bài hát, Album dạng danh sách, Thư mục…). Chỉ phần tử đang chọn chạy (đo: 1 phần tử chạy, 0 khi chọn tên ngắn). Tên đủ chỗ thì đứng yên.
- **Giữ nguyên từ 1.8.3:** dãy tab có gạch chân cho tab đang chọn, bộ lọc là ô viền mảnh, dấu "đang chọn" giữ cả trong màn chi tiết.

## 1.8.3 — chỉnh nhẹ lưới Album và dãy tab theo góp ý (test Node + đo trong trình duyệt xem trước; **chưa thử trên TV**)
- **Tên album tối đa hai dòng** (trước: một dòng rồi "…"): mọi ô luôn dành sẵn chỗ hai dòng nên **chiều cao ô và khoảng cách giữa các hàng không đổi** (đo: mọi ô 339 px ở cả vi/en/zh/ko). Quá hai dòng vẫn cắt bằng "…".
- **Nghệ sĩ và năm lớn hơn** (20 → 22 px, màu sáng hơn một chút) và **năm không bao giờ bị cắt**: tên nghệ sĩ dài tự co lại, năm giữ nguyên. Tên album 24 → 26 px, thêm khoảng cách giữa tên album và dòng nghệ sĩ (6 → 8 px).
- Để vừa vùng an toàn (đáy ≤ 1024 px): bìa trong ô 228 → 208 px, khoảng cách hàng 16 → 12 px, dòng "1–10 / 24" sát hơn (đo: đáy 1023 px, trước khi bù là 1047 px).
- **Dãy tab và bộ lọc không còn dễ nhầm:** tab hiện là chữ với **gạch chân màu nhấn ở tab đang chọn** (cùng ngôn ngữ với thanh điều hướng bên trái), có đường kẻ phân cách; ba bộ lọc bên dưới (Sắp xếp/Định dạng/Xem) là **ô viền mảnh, nhỏ hơn**. Đo: khi chuyển focus qua cả 9 tab và 3 bộ lọc, **luôn đúng một tab mang dấu "đang chọn"**, bộ lọc không bao giờ mang dấu đó; Xuống từ tab tới bộ lọc, Lên quay lại tab. Dấu "đang chọn" nay **giữ cả khi đang ở trong màn chi tiết album** (trước đó bị mất).
- Bộ "bò" focus chạy lại 10 màn hình thư viện: 228 phần tử, 0 vấn đề. Test +1 (253).

## 1.8.2 — chỉnh giao diện theo phản hồi trên TV + đo RAM dịch vụ (test Node + xem trước; **chưa thử trên TV**)
- **Cửa sổ chi tiết loa (và mọi hộp thoại văn bản dài: Chi tiết bài, Số đo hiệu năng…):** trước đây khối chữ 1075 px nằm trong hộp 960 px nên dòng đầu bị khuất. Nay chữ nằm trong **khung cuộn**: mở ra là khung đang được focus, **Lên/Xuống cuộn** (116 px mỗi lần) kèm thanh cuộn mảnh; tới cuối bấm Xuống tiếp thì focus chuyển sang nút "Đóng". Hộp rộng hơn (≥1000 px), chữ 26 px dễ đọc, hộp luôn nằm gọn trong màn hình (đo: 136→956 px).
- **Màn hình Đang phát cân đối hơn:** ảnh bìa **520 → 640 px**; hàng 5 nút (Ngẫu nhiên, Trước, Phát/Tạm dừng, Sau, Lặp) chia **5 ô đều nhau**, nút Phát đúng giữa; hàng nút phụ tách **hai nhóm**: Yêu thích/Hàng đợi/Lời/Chi tiết ở bên trái và một **"viên thuốc" âm lượng** ở bên phải (− số âm lượng màu nhấn + và tắt tiếng, nút tròn lớn hơn, tắt tiếng hiện màu hổ phách); thêm hàng **chip định dạng** lấy từ chính tệp (FLAC · 24-bit · 96 kHz, và "Hi-Res" theo cùng quy tắc với danh sách Hi-res; không đoán gì thêm); thanh tua dày hơn. Vừa một hàng ở cả 4 ngôn ngữ (đo: 0 px tràn).
- **Đo RAM dịch vụ:** trên TV `process.memoryUsage()` bị chặn nên RAM dịch vụ luôn ra 0. Nay thử đọc RSS thật từ `/proc/self/statm`, nếu không được thì dùng thống kê heap của V8 (**đánh dấu là ước lượng**). "Số đo hiệu năng" ghi rõ nguồn số.
- Test: +2 (252). Một test khôi phục phát có hẹn giờ thật từng lỗi một lần khi máy đang tải rồi đạt lại (nhiều tiến trình cùng chạy) — chưa tìm thấy nguyên nhân gốc.

## 1.8.1 — sửa lỗi nghiêm trọng của 1.7.3/1.8.0: dịch vụ nền không khởi động được (người dùng báo "không đọc được tệp nhạc — nguồn … có thể đã bị rút")
- **Nguyên nhân — ĐÃ XÁC NHẬN trên TV sau khi cài 1.8.1:** dịch vụ chạy lại (v7) và `process.memoryUsage()` trả lỗi trên TV này (RSS/heap ghi là 0 do lớp bọc), đúng như dưới đây. Trước đó chỉ là suy ra: bộ ghi số đo thêm ở 1.7.3 gọi `process.memoryUsage()`, `os.loadavg()`… ngay lúc dịch vụ khởi động. Trên TV các lệnh đọc `/proc` này có thể bị chặn và ném lỗi → dịch vụ chết ngay → app quay về đường phát dự phòng và báo nhầm "ổ bị rút". Bằng chứng: dịch vụ **không lắng nghe** cổng nào (kể cả khi chạy trực tiếp `tizen run -p GrapePlay1.media`), cùng mã chạy tốt trên Node 26 ở Mac, và mã cũ **chết khi tôi mô phỏng `memoryUsage` ném lỗi**; mã mới thì không.
- **Sửa:** mọi lệnh số đo được bọc để **không bao giờ** làm dịch vụ dừng (khởi động, bộ định giờ, API); lỗi thì ghi số 0. Test hồi quy mô phỏng đúng lỗi đó.
- **Sửa phụ:** khi dịch vụ nền không chạy, app không còn **đánh dấu ổ USB là "đã rút"** (việc này, kết hợp "Ẩn nhạc từ ổ USB đã rút", làm nhạc USB biến khỏi thư viện) mà báo rõ "dịch vụ nền không chạy — thoát hẳn app rồi mở lại".
- Gói này chứa luôn giao diện 1.8.0 (UI polish) và bộ ghi số đo.

## 1.8.0 — UI polish (kiểm toán UI/UX có bằng chứng; xem `docs/UI_AUDIT_v1.8.md`); test Node + đo trong trình duyệt xem trước; **chưa thử trên TV**
Chỉ giao diện: không đổi phát nhạc, DLNA/UPnP, xác thực đám mây, cơ sở dữ liệu, thương hiệu. Gói này **cũng chứa bộ ghi số đo của 1.7.3** (chưa commit, đang chờ đo trên TV).
- **P1 — hộp thoại menu tràn màn hình (F-01):** menu bài hát trong danh sách phát (11 nút) cao 1138 px, tiêu đề và nút "Đóng" nằm ngoài màn hình. Nay khu vực nút cuộn được trong khung ≤ 960 px, focus tự cuộn tới mục đang chọn (đo: hộp 64→1024 px, mục thứ 11 vẫn thấy).
- **P1 — dòng danh sách tràn vùng an toàn (F-02):** tên dài xuống dòng làm dòng cao 143 px, danh sách chạm y=1100 (> 1080), 2 dòng bị cắt, focus vào dòng bị cắt làm cả danh sách xê dịch. Nay mỗi dòng **một dòng chữ có dấu "…"**, cao cố định 88 px, **7 dòng/trang** (đo: đáy y=928 ≤ 1024, 0 dòng bị cắt dù có tên rất dài).
- **P1 — focus yếu hơn điểm nhấn tĩnh (F-03):** nút đầu của mọi menu luôn nền xanh đặc trong khi mục đang focus chỉ có viền mỏng. Nay chỉ hộp xác nhận ("Đồng ý") và bàn phím ("Xong") có nút xanh; menu chỉ có focus.
- **P2:** thanh tua không còn làm lệch bố cục khi focus (đo: tiêu đề −3 px/hàng nút +3 px → 0; dùng `scaleY` thay vì đổi chiều cao) · bìa không vuông (lệch >8%) hiển thị **nguyên ảnh** trên nền tối thay vì bị cắt · bìa hiện dần 160 ms (ảnh đã có sẵn trong bộ đệm hiện ngay) · hộp thoại và thông báo hiện dần 160–200 ms **đúng một lần** (không phát lại khi dựng lại, ví dụ mỗi phím trên bàn phím ảo) · thông báo lỗi/cảnh báo có viền màu hổ phách · trạng thái rỗng trải hết bề ngang, có biểu tượng và nút "Đến mục Nguồn" khi thư viện trống (trước: chữ bị ép vào một ô 250 px) · chú thích nút điều khiển 18→20 px (vẫn vừa một hàng ở cả 4 ngôn ngữ) · Nguồn: chấm trạng thái + huy hiệu loại (DLNA/WebDAV/Google Drive/OneDrive).
- **Đã kiểm và giữ nguyên:** cơ chế focus (bộ "bò" tự động: 13 trạng thái màn hình + 3 loại hộp thoại, 339 phần tử, **0** không tới được/ngõ cụt/không quay lại được), vòng focus không xê dịch bố cục, hệ token, vùng an toàn 4K.
- Không làm (P3, ghi trong báo cáo): ảnh bìa ở Trang chủ, mật độ lưới, gom cỡ chữ nội dòng. Test +7 (guard mã nguồn).

## 1.7.3 — bộ ghi số đo hiệu năng (Phase 11: "có số đo"); test Node; chưa thử trên TV
- TV không cho `sdb shell` đọc RAM/CPU tiến trình, nên app tự ghi: **dịch vụ nền** lấy mẫu mỗi 30 giây (RAM RSS/heap, CPU người dùng+hệ thống, tải hệ thống, RAM trống, độ trễ vòng lặp sự kiện; giữ ≈3 giờ) và **giao diện** báo JS heap + số phần tử DOM + số bài mỗi 30 giây và **thời gian khởi động** (DOM sẵn sàng / vẽ lần đầu / khởi tạo xong). Xem trong Cài đặt → Chẩn đoán → **Số đo hiệu năng** (đỉnh, trung bình, xu hướng MB/giờ khi đủ ≥10 phút) hoặc đọc `GET /api/diag` (chỉ loopback). Dịch vụ nền lên **v7**.
- Giới hạn: không đo được RAM thật của tiến trình giao diện (chỉ JS heap) hay CPU của giao diện. Số đo chỉ có ý nghĩa khi app đã chạy một lúc (nhất là lúc đang phát nhạc).
- Test +2 (242).

## 1.7.2 — ảnh bìa nhạc đám mây, hết nháy, chữ chạy cho tên dài (người dùng báo sau khi thử thật OneDrive/Google; test Node + xem trước; chưa thử lại trên TV)
- **Bài trên OneDrive/Google Drive không có ảnh bìa album/thư mục và bị nháy:** bài đám mây có ảnh nhúng nhưng app dựng địa chỉ ảnh theo kiểu USB (`vol=…` cắt từ "cloud:…" thành chuỗi vô nghĩa) nên ảnh luôn lỗi; ảnh lỗi bị xin lại ở **mọi lần vẽ lại** → nhấp nháy. Sửa: dịch vụ nền có `GET /api/cover?cloud=…` đọc **đúng đoạn byte của ảnh nhúng** qua tài khoản đã đăng nhập (không tải cả tệp), nhớ 1 ngày; app chỉ xin ảnh sau khi tài khoản đã được đăng ký với dịch vụ (và đăng ký sẵn lúc mở app). Mọi ảnh lỗi nay được nhớ là hỏng **20 giây** thay vì xin lại liên tục (đo ở xem trước: 9 lần vẽ lại chỉ 1 yêu cầu). Bìa thư mục/album lấy từ bài đầu tiên có ảnh như trước.
- **Chữ chạy cho tên dài:** tên bài, nghệ sĩ, album ở trang **Đang phát** và tên bài trong hộp "đang phát" ở menu trái trượt tới cuối rồi về, dừng ngắn ở hai đầu; chỉ chạy khi chữ thực sự dài hơn khung (tốc độ ≈70 px/giây), tên ngắn đứng yên.
- Test +1 (240).

## 1.7.1 — sửa lỗi người dùng báo khi thử thật (OneDrive, Google Drive, ổ USB đã rút); test Node + xem trước; chưa thử lại trên TV/tài khoản thật
- **OneDrive/Google Drive không phát được:** `_svcCap` (kiểm tra nguồn nào phát qua dịch vụ nền) chỉ biết `dlna:` và `dav:`, thiếu `cloud:` nên bài đám mây không bao giờ vào đường phát qua dịch vụ. Lỗi có từ 1.5.0 (test giả không đi qua đường này). Đã sửa + test hồi quy so khớp mọi loại nguồn từ xa với `_svcCap`. Thêm: máy chủ tải xuống của OneDrive/Google thường **từ chối HEAD** nên dịch vụ nay trả lời HEAD bằng một yêu cầu GET dải 1 byte và đọc kích thước từ `Content-Range`; token không bao giờ tới máy chủ tải xuống (đã có test chuyển hướng 302 giữa hai máy chủ). **Chưa thử lại với tài khoản OneDrive thật.**
- **Google Drive kẹt ở bước dán địa chỉ:** địa chỉ chuyển hướng dùng cổng 1 (nằm trong danh sách cổng bị chặn của Chrome/Safari nên một số điện thoại không hiện gì cả) — đổi sang cổng `41823`. Trang điện thoại thêm mục "Không thấy trang lỗi nào?" (đừng dùng trình duyệt nhúng trong Zalo/Messenger/camera, cách xem và sao chép thanh địa chỉ, làm bước này trên máy tính) bằng 4 ngôn ngữ. **Chưa xác nhận trên điện thoại thật; nguyên nhân chính xác trên máy của bạn chưa rõ.**
- **Ổ USB đã rút vẫn nằm trong thư viện, không có cách xóa:** Nguồn → mục mới **"Ổ USB đã rút (bài còn trong thư viện)"** liệt kê từng ổ (mã ngắn, số bài, thư mục ví dụ) với **Xóa ổ này khỏi thư viện** / **Xóa tất cả ổ đã rút** (có xác nhận; không đụng tới tệp trên ổ). Mới: Cài đặt → Thư viện → **"Ẩn nhạc từ ổ USB đã rút khỏi thư viện"** (mặc định Bật) giấu bài của ổ đã rút khỏi mọi danh sách để không bấm nhầm; chỉ mục vẫn giữ bài (cắm lại là hiện lại, yêu thích/danh sách phát không mất). Sửa thêm: nút "Xóa các bài của nguồn này" trên ổ USB cắm sẵn trước đây không xóa gì (dùng nhãn thay vì mã ổ) và nay có xác nhận.
- Lời bài hát cho nguồn đám mây: báo rõ "chưa hỗ trợ" thay vì "nguồn không sẵn sàng". Test +4 (239).

## 1.7.0 — tìm ảnh bìa trực tuyến (người dùng yêu cầu; test Node + xem trước + gọi thật 3 nguồn bằng truy vấn mẫu; chưa thử trên TV)
- **Nguyên nhân bìa sai ở bài `06 - Holiday.flac`** (người dùng gửi ảnh Chi tiết): bài nằm trong thư mục `24bit New` của MinimServer, thư mục lẫn nhiều bài không có thẻ nhạc; ảnh bìa là **ảnh cấp thư mục do máy chủ gửi**, app chỉ hiển thị đúng thứ đó.
- **Tìm ảnh bìa trực tuyến** (menu bài hát và Chi tiết → "Tìm ảnh bìa trực tuyến"): do người dùng bấm, không tự động. Nguồn miễn phí không cần khóa: **MusicBrainz + Cover Art Archive** (có kiểm ảnh tồn tại), **Deezer**, **iTunes Search**. Ô tìm kiếm điền sẵn nghệ sĩ + album (hoặc tên tệp đã làm sạch) và sửa được; chọn ảnh rồi áp dụng cho **chỉ bài này / cả album / cả thư mục**; "Ẩn ảnh bìa của bài này" và "Bỏ ảnh bìa đã chọn" để hoàn tác. Ưu tiên: bài > album > thư mục.
- **Chỉ lưu địa chỉ ảnh** (`g2p.covers.v1`, có trong sao lưu), không tải ảnh về, không ghi vào tệp nhạc. Địa chỉ phải là https trên máy chủ cho phép (coverartarchive.org/archive.org, dzcdn.net, mzstatic.com) dù JSON từ xa nói gì.
- Dịch vụ nền lên **v6** (`service/artsvc.js`): TV gọi API (User-Agent `KutitPlay/… ( https://github.com/PhungP/Kutit )` theo yêu cầu MusicBrainz, giãn ≥1,1 s, thử lại một lần khi 503, nhớ kết quả 10 phút, một nguồn lỗi không làm hỏng các nguồn khác). Chỉ chữ trong ô tìm (và nghệ sĩ/album nếu biết thẻ) rời khỏi TV.
- Test +6; chuỗi mới có đủ EN/中文/한국어.

## 1.6.1 — ảnh bìa album + thư mục dạng lưới (người dùng báo; test Node + xem trước; chưa thử trên TV)
- **Sửa: Album dạng lưới không có ảnh bìa** (nguồn DLNA): bìa album chỉ lấy từ ảnh nhúng trong tệp, bỏ qua địa chỉ ảnh bìa mà máy chủ DLNA cung cấp. Nay lấy cả hai. Bìa USB (ảnh nhúng) do dịch vụ nền phục vụ nên trước đây chỉ hiện sau lần phát đầu tiên; nay app tìm/khởi động dịch vụ ngay khi mở (nếu thư viện có ảnh nhúng) và vẽ lại lưới khi dịch vụ sẵn sàng.
- **Thư mục: thêm chế độ Lưới / Danh sách** (nút "Xem:" ở tab Thư mục và trong từng thư mục; nhớ lựa chọn, mặc định Danh sách như cũ). Ô thư mục dùng **ảnh bìa của bài đầu tiên có ảnh trong thư mục đó** (kể cả thư mục con); nguồn cũng có bìa. Thư mục không có ảnh nào hiện biểu tượng nốt nhạc. Chưa đọc ảnh rời kiểu `folder.jpg`/`cover.jpg` trong thư mục USB (trình quét chỉ đọc tệp nhạc).

## 1.6.0 — Phase 11: chỉ mục lớn + sao lưu/khôi phục (test Node + trình duyệt xem trước; chưa thử trên TV)
- **Chỉ mục thư viện không còn bị giới hạn ≈4,5 MB của `localStorage`:** khóa lớn `g2p.library.v1` nay nằm trong **IndexedDB** (đọc một lần vào bộ nhớ lúc mở app, ghi nền gộp lệnh), các khóa khác vẫn ở `localStorage`. Trần ≈64 MB (hàng chục nghìn bài), DLNA tới 40.000 bài mỗi nguồn. **Chuyển dữ liệu an toàn:** chỉ mục cũ được chép sang IndexedDB, đọc lại so sánh, rồi mới xóa bản trong `localStorage`; mọi lỗi/chậm/không có IndexedDB → tự quay về `localStorage` như cũ, không mất dữ liệu (`core/idbstore.js`). Đã thử với IndexedDB thật trong trình duyệt: 30.000 bài = 8,5 MB lưu/nạp lại được, đổi tab 50–100 ms (máy Mac, **TV chậm hơn**); chuyển dữ liệu thật từ `localStorage` đạt.
- **Sao lưu / khôi phục qua điện thoại** (Cài đặt → Chung): mã QR → điện thoại tải về tệp `.json` (danh sách phát, yêu thích + lịch sử nghe, loa đã lưu, cài đặt, ngôn ngữ, danh sách nguồn) hoặc tải tệp lên để khôi phục; TV hiển thị nội dung và **hỏi xác nhận** trước khi thay; áp dụng nguyên khối (lỗi thì hoàn lại). **Không** chứa mật khẩu WebDAV, mã/khóa đám mây, chỉ mục thư viện, nhật ký, hàng đợi. Nguồn đã có trên TV được giữ nguyên khi khôi phục (`core/backup.js`, `service/backupsvc.js`).
- Dịch vụ nền vẫn v5. Test: +11 (IndexedDB giả, chuyển dữ liệu, lỗi ghi, 30.000 bài, sao lưu, dịch vụ).

## 1.5.0 — Giao diện EN/中文/한국어 + Google Drive / OneDrive (test Node + xem trước; chưa thử trên TV, chưa thử tài khoản thật)
- **Ngôn ngữ giao diện:** Tiếng Việt, English, 中文 (giản thể), 한국어. Chọn tại Cài đặt → Chung → Ngôn ngữ giao diện; nhớ lại lần sau. Mã và dữ liệu vẫn tiếng Việt; chữ chỉ được dịch lúc hiển thị (`app/i18n.js`, bảng trong `app/lang/*.json`, kiểm bằng `scripts/i18n-check.js`). Bản dịch zh/ko do máy dịch, **cần người bản ngữ xem lại**. Nhật ký lỗi và vài thông báo kỹ thuật giữ ngôn ngữ gốc; bàn phím trên màn hình vẫn chỉ gõ Latin/số; phông CJK trên TV chưa kiểm.
- **Google Drive và OneDrive** trong Nguồn → Thêm nguồn mạng, có **cửa sổ mã QR + hướng dẫn** để thêm khóa API (Client ID) và đăng nhập bằng điện thoại. Chi tiết, quyền, giới hạn: `docs/CLOUD_SETUP.md`. Mới: `core/qr.js` (bộ mã QR thuần JS, giải mã thật bằng Core Image), `core/cloud.js`, `service/cloudsvc.js` + `cloudpage.js` (trang điện thoại 4 ngôn ngữ, token, proxy), `cloudops.js`. Dịch vụ nền lên **v5**.
- Bài đám mây phát qua dịch vụ nền (Bearer mới, chỉ tới máy chủ của nhà cung cấp, không lộ token cho máy chủ tải xuống). Không chuyển mã.
- Test: +10 (QR, giao thức OAuth, ghép nối, quét, proxy) và kiểm ngôn ngữ.

## 1.4.1
- **Lỗi 701 khi bấm bài ngay sau khi cài lại ứng dụng** (người dùng báo; nhật ký lỗi cho thấy rồi tự phát được sau một lúc): UPnP 701 "transition not available" / 705 "transport is locked" nghĩa là loa còn bận (ví dụ vẫn giữ luồng cũ sau khi ứng dụng được cài lại). Trước đây service coi đó là lỗi cuối cùng ngay lần đầu. Nay service **thử lại có giới hạn** cho `SetAVTransportURI` và `Play`: 4 lần, chờ 0,5 → 1 → 1,5 → 2 giây (tối đa ≈5 giây), ghi từng lần thử vào nhật ký phiên ("speaker busy (UPnP 701), retry n/4"); dừng sớm nếu người dùng đã dừng; các lỗi UPnP khác (ví dụ 714) không thử lại. Có test với loa giả trả 701 hai lần rồi nhận; và loa kẹt bận thì báo lỗi sau đúng 4 lần thử.
- **Liên kết GitHub của ứng dụng** đổi thành `https://github.com/PhungP/Kutit` (theo chủ dự án): hiển thị ở Giới thiệu, `config.xml` (`<author href>`), `docs/README.md`. Tên nhà phát triển, định danh PhungP và dòng bản quyền không đổi. Ô nhập "Kho cập nhật" gợi ý sẵn `PhungP/Kutit` (chỉ gợi ý, không tự bật; chưa xác minh kho có bản phát hành).

## Đổi tên và thông tin nhà phát triển (theo yêu cầu của chủ dự án)
- **Tên ứng dụng: SamPlayer → KutitPlay** (Apps trên TV, giao diện, màn chờ, `config.xml`, gói `.wgt`, tài liệu hướng dẫn). Các mục lịch sử bên dưới và trong `TEST_REPORT.md` giữ nguyên tên SamPlayer vì phản ánh đúng các bản đã dựng lúc đó. Mã gói `GrapePlay1`, khóa lưu `g2p.*`, số phiên bản **không đổi**.
- **Thông tin chính thức:** Developed by **Phan Kim Phụng** · GitHub https://github.com/PhungP/Kutit (người dùng PhungP; đường dẫn do chủ dự án cung cấp sau đó thay cho trang cá nhân) · © 2026 Phan Kim Phụng. All rights reserved. Nằm ở một nơi trong mã (`app/i18n.js`, `DEV`) và hiển thị ở **Cài đặt → Giới thiệu**; `config.xml` có `<author href>` và `<license>`; `docs/README.md` có mục Tác giả.
- **Giới thiệu** gọn: tên, phiên bản, "Developed by", dòng GitHub (nhấn OK để mở trình duyệt của TV; nếu TV không cho mở thì hiện hộp thoại chứa địa chỉ — **chưa xác minh trên TV**), bản quyền. Mã gói chuyển sang Chẩn đoán.
- Không đổi: chức năng phát nhạc, thư viện, kết nối loa, xử lý âm thanh, kiến trúc, mã gói, số phiên bản.

## 1.4.0 — Phase 10: cài đặt, nhật ký, cập nhật (test Node + xem trước; chưa thử trên TV)
- **Nhật ký lỗi trong ứng dụng** (Cài đặt → Chẩn đoán → Xem nhật ký lỗi): vòng đệm 400 mục (thời gian, mức, phân hệ, mã, nội dung; mục giống hệt liên tiếp gộp thành "×n"), lưu qua lần mở lại (≤200 mục, lỗi lưu ngay), lọc Lỗi / Lỗi+cảnh báo / Tất cả, nguồn **Ứng dụng** hoặc **Service nền** (log của service + sự kiện phiên phát, API mới `GET /api/session/events`), bấm dòng để xem đủ, xóa. Ghi: mọi thông báo của app, lỗi JavaScript chưa bắt, lỗi loa/phiên, kết quả quét, vòng đời (ẩn/hiện), kiểm tra mạng, cập nhật. **Che thông tin nhạy cảm trước khi ghi** (Authorization, Basic/Bearer, `user:pass@`, `token=/password=/key=…`, JSON mật khẩu, chuỗi truy vấn của URL); có test.
- **Sửa lỗi có từ 1.0.0:** `onHidden`/`onVisible` được gọi khi giao diện ẩn/hiện nhưng chưa từng được định nghĩa (lỗi TypeError mỗi lần); nay ghi nhật ký và, khi hiện lại trong phiên phát, đồng bộ trạng thái ngay.
- **Cài đặt chia nhóm:** Chung (màn hình khi mở app: Trang chủ/Thư viện/Danh sách phát/Đang phát/Loa/lần trước; **bước tua** 5/10/15/30/60 giây), Thư viện, Phát nhạc, Mạng, Giao diện (OLED), Cập nhật, Chẩn đoán, Giới thiệu. Cài đặt lưu có phiên bản và kiểm giá trị (`g2p.settings.v1`). **Không có mục ngôn ngữ**: chưa có bản dịch đầy đủ (bảng chuỗi mới có phần điều hướng) — không thêm công tắc không chạy.
- **Kiểm tra cập nhật** (Cài đặt → Cập nhật): đặt kho GitHub `chủ/tên-kho` (**chưa cấu hình sẵn; tôi không biết kho nào của bạn**), kiểm tra bản mới nhất qua `api.github.com`, hiện ghi chú, **tải về TV và kiểm SHA-256** (cài đặt thuần JS, kiểm với Node `crypto`; so với giá trị trong ghi chú bản phát hành hoặc tệp `.sha256`), hiện **hướng dẫn cài đặt**. **Không tự cài**: Tizen không cho ứng dụng cài gói; gói vẫn phải ký bằng chứng chỉ có DUID của TV. Dữ liệu được giữ vì mã gói không đổi.
- **Kiểm tra mạng**: service nền, từng loa đã lưu (đọc mô tả, thời gian), địa chỉ IP của TV; kết quả ghi vào nhật ký.
- Giới thiệu: tên, **phiên bản đang chạy** (đọc từ gói), mã gói. Nhà phát triển/kho mã/giấy phép: chưa khai báo (không bịa).
- Chưa làm: xuất nhật ký ra tệp (TV không có chỗ lấy tệp ra dễ dàng; xem qua màn hình), sao lưu/khôi phục dữ liệu (Phase 11).

## 1.3.0 — Phase 9: lời bài hát, danh sách thông minh, thói quen nghe (test Node + xem trước; chưa thử trên TV/loa)
- **Lời bài hát** (nút "Lời" ở màn Đang phát): tìm **tệp `.lrc`/`.txt` cùng tên cạnh bài**, rồi **lời nhúng** trong tệp (ID3 USLT cho MP3/DSF/DFF, thẻ `LYRICS`/`UNSYNCEDLYRICS` cho FLAC/Ogg/Opus, `©lyr` cho M4A). Đọc khi mở, **không lưu vào chỉ mục**; không bịa lời (không có thì nói thẳng). **LRC đồng bộ**: hiện 9 dòng quanh dòng đang hát, dòng hiện tại sáng; mỗi giây chỉ thay dòng khi đổi dòng (không dựng lại cả màn). Lời thường: cuộn bằng Lên/Xuống. Hỗ trợ nhiều mốc thời gian trên một dòng, thẻ `offset`, dấu từ `<mm:ss>`, UTF-8/UTF-16/Windows-1252, CRLF. Bài DLNA không có lời (máy chủ không cung cấp). Tệp WebDAV tìm được qua bộ chuyển `fs` (chưa thử với NAS thật).
- **Danh sách thông minh** (mục Danh sách phát): Mới thêm, Nghe nhiều, Chưa nghe bao giờ, FLAC, Hi-res (≥24 bit, >48 kHz hoặc DSD), DSD, Ngẫu nhiên (50 bài, bốc một lần mỗi lần mở). Tính cục bộ từ chỉ mục và lịch sử, không lưu gì, có Phát/Xáo trộn/+Hàng đợi/+Danh sách như danh sách thường.
- **Thói quen nghe** (tab Thư viện): hôm nay, 7 ngày qua, tổng cộng, biểu đồ 7 ngày, nghệ sĩ/album nghe nhiều, 10 bài nghe nhiều. Dữ liệu theo ngày (giữ 90 ngày) lưu cục bộ cùng lịch sử; "Xóa lịch sử nghe" xóa cả phần này. Dữ liệu cũ vẫn đọc được.
- **AI: không triển khai** (theo đặc tả chỉ làm nếu có phương án an toàn): cần khóa API và gửi dữ liệu ra Internet, trái "không khóa API bắt buộc, không gửi thư viện lên".

## 1.2.2
- **Bài USB không hiện Codec dù đã quét lại** (người dùng báo): bộ quét bỏ qua tệp không đổi (kích thước + thời gian sửa), nên tệp đã lập chỉ mục bằng bộ đọc cũ không bao giờ được đọc lại. Thêm **phiên bản bộ đọc thẻ** (`META_VER`, lưu trong chỉ mục là `mv`): tệp do bộ đọc cũ lập chỉ mục được đọc lại **một lần** rồi lại được bỏ qua như thường. Đây cũng là cơ chế để các lần nâng cấp bộ đọc sau này tự cập nhật thư viện. Cần **quét lại** nguồn USB một lần sau khi cài.

## 1.2.1 — sửa theo ảnh chụp của người dùng (1.2.0 trên TV)
- Danh sách định dạng loa khai báo: bỏ tham số MIME khi gom nhóm (`audio/L16;rate=48000;channels=2` rơi vào "khác"), thêm `audio/vorbis` vào OGG/Opus, tách DSD thành DSF/DFF (loa thường chỉ nhận một). Kiểm bằng danh sách thật của JBL L75ms.
- **Bitrate bài DLNA** tính từ kích thước/thời lượng khi có cả hai (máy chủ khai báo tốc độ PCM không nén: 4608 kbps cho FLAC 24/96).
- **Codec bài DLNA** suy ra từ MIME chỉ khi MIME xác định được (FLAC, MP3, DSD); `audio/mp4` (AAC hay ALAC) và `audio/ogg` (Vorbis hay Opus) vẫn để trống.
- Lỗi loa cũ được ghi "Lỗi cũ, đã phát lại bình thường sau đó" thay vì "Lỗi gần nhất" khi đã phát lại tốt.

## 1.2.0 — Phase 8: thông tin âm thanh (test Node với **tệp thật tạo bằng afconvert** và tệp tổng hợp; chưa thử trên TV/loa)
- **Đọc thẻ và thông số** cho **M4A (AAC, ALAC)**, **OGG Vorbis**, **Opus**, **DFF (DSDIFF)** và AAC thô (ADTS); trước đây các định dạng này chỉ được nhận tên tệp. Ảnh bìa nhúng đọc được cho M4A và DFF. Mọi bộ đọc không bao giờ ném lỗi với tệp hỏng; thông số không có (ví dụ độ sâu bit của AAC, thời lượng DST) để trống, không đoán.
- **Codec** hiển thị trong Chi tiết (AAC, ALAC, FLAC, MP3, PCM, DSD, Vorbis, Opus); mức DSD đặt tên đúng (DSD64/128/256/512). Chỉ mục lưu thêm `codec` và `composer` (nén). **Bài đã quét cần quét lại** để có Codec.
- **Khả năng loa tự khai báo**: đọc `ConnectionManager.GetProtocolInfo` ở "Xử lý sự cố", lưu vào loa, hiện trong Chi tiết loa (nhãn rõ "chỉ là khai báo, chưa phải đã nghe thử").
- MIME mới theo đuôi tệp: `audio/opus`, `audio/x-dff`, `oga`. Bộ quét nhận thêm `.dff`, `.oga`. **Chưa thử các MIME này với JBL.**
- `docs/AUDIO_FORMATS.md`: bảng định dạng (đọc được / đã nghe) và nghiên cứu DSD (DoP/PCM không làm, vì sao).

## 1.1.9 — bản thử trên TV
- **Phát một bài DLNA/NAS từ Thư viện → Bài hát báo lỗi "too large"** (người dùng báo trên TV, ~6.450 bài): lệnh phát gửi **toàn bộ danh sách** (6.453 bài ≈ 2,6 MB) cho service, vượt giới hạn 1,5 MB (và 2.000 bài). Nay chỉ gửi **cửa sổ tối đa 1.000 bài bắt đầu từ bài đã chọn** (gần cuối danh sách thì lấy lùi để bài vẫn nằm trong); thông báo nói rõ khi cắt. Kích thước cũng được ước tính theo độ dài URL để không vượt 1,3 MB.
- Cùng lỗi tiềm ẩn: endpoint sửa hàng đợi chỉ nhận 8 KB nên "+ Hàng đợi" cho album vài chục bài đã lỗi "too large" (bản 1.1.8 trở về trước); nay nhận 1,5 MB, và mỗi lần thêm tối đa 1.000 bài. Có test dịch vụ (900 bài phát + 300 bài thêm) và test cửa sổ.
- Đã kiểm ở 1.1.8: ngắt kết nối loa (loa dừng, hiện "chưa chọn loa"), đổi tên loa bằng bàn phím ảo.

## 1.1.8 — bản thử trên TV
- **Ngắt kết nối loa** (người dùng báo ở 5.4b): app không báo rõ trạng thái và loa vẫn phát. Nay: gửi lệnh dừng và **kiểm kết quả** (nếu không được thì thử tạm dừng); nếu loa không dừng thì thông báo nói thẳng "KHÔNG dừng được loa — loa có thể vẫn đang phát"; thôi đồng bộ phiên; màn Loa có dòng đầu "Đang dùng: <tên> · <trạng thái>" hoặc "Chưa chọn loa". Nguyên nhân loa vẫn phát chưa xác định (không có nhật ký service).
- **Đổi tên loa** có "Nhập tên mới…" bằng bàn phím ảo (kèm tên gợi ý như trước). Chưa gõ được dấu tiếng Việt.

## 1.1.7 — bản thử trên TV
- **Không tạo được danh sách phát** (người dùng báo ở 4.5): bàn phím ảo trong hộp thoại (tạo/đổi tên danh sách, thêm loa theo IP, đăng nhập WebDAV) bị hỏng **từ 1.1.0**: khi thêm tùy chọn ở Phase 7 tôi đặt một chú thích `//` ngay giữa dòng, nó nuốt luôn câu lệnh `const build = …` sau đó (lỗi `build is not defined`), nên bấm nút chỉ không mở hộp thoại. Đã sửa; kiểm trong trình duyệt: tạo danh sách, đổi tên, thêm IP, WebDAV, tạo danh sách từ nhiều bài đều chạy. Thêm test giữ cho hàm này khỏi hỏng lại.
- "Phát từ bài này" trong Hàng đợi thất bại nay hiện **lý do** (thông báo từ loa/service) thay vì im lặng; nguyên nhân gốc của lỗi người dùng báo chưa xác định (cần thông báo và bài cụ thể).

## 1.1.6 — bản thử trên TV
- **Đang phát nhạc, vào Thư viện → Bài hát thì con trỏ đơ** (người dùng báo trên TV, thư viện ≈6.450 bài DLNA): mỗi lần dựng tab (và mỗi lần bấm Lên/Xuống ở mép danh sách) đều sắp xếp lại cả thư viện bằng `localeCompare` + chuẩn hóa chuỗi (NFD + regex) gọi hàng chục nghìn lần, rồi tạo lại ~6.450 dòng. Đo trên Mac với 6.453 bài: sắp xếp theo tên 63 ms (TV chậm hơn nhiều lần). Sửa: (1) `norm()` có bộ nhớ đệm có giới hạn; (2) so sánh chuỗi chuẩn hóa bằng `<` thay `localeCompare`; (3) tab Album/Nghệ sĩ/Bài hát/Thư mục/Thể loại chỉ dựng một lần cho mỗi (phiên bản thư viện, số yêu thích, nguồn offline, sắp xếp, lọc). Mac: sắp xếp theo tên 63 → ~6 ms (lần đầu), dựng lại ≈1 ms. **Chưa xác nhận trên TV.**

## 1.1.5 — bản thử trên TV
- **Màn hình/con trỏ chuột nháy** (người dùng báo; ban đầu tưởng là ảnh, người dùng chỉ ra là con trỏ chuột): bộ điều khiển phát tín hiệu cập nhật mỗi giây khi đang phát và giao diện dựng lại toàn bộ màn hình mỗi lần (có từ bản 1.0.0), làm DOM bị thay liên tục dưới con trỏ/focus. Nay chỉ dựng lại khi có thay đổi nhìn thấy được (so sánh trạng thái bỏ qua vị trí phát); riêng Đang phát chỉ cập nhật thanh tiến trình và hai nhãn thời gian, giữ nguyên bìa, nút và focus. Đo trong trình duyệt xem trước: Trang chủ 5 nhịp = 0 thay đổi DOM; Đang phát: nút/ảnh giữ nguyên nút DOM. **Chưa xác nhận trên TV** đây có phải nguyên nhân duy nhất.
- Ảnh bìa dùng lại cùng một phần tử `<img>` giữa các lần dựng lại (tránh tải lại và chớp ảnh).

## 1.1.4 — bản thử trên TV
- **Vẫn chỉ thấy album** (người dùng báo sau 1.1.3). Tôi đã **duyệt thử máy chủ thật của người dùng từ Mac** (MinimServer trên Synology DS120j, 6.453 bài): gốc có 10 góc nhìn, góc nhìn thư mục tên **"[folder view]"** (có ngoặc vuông) nên bộ nhận diện của 1.1.3 không khớp. Nay nhận cả dạng ngoặc vuông; bỏ các thư mục dẫn đường ">> Tag View"/">> Hide Contents" của MinimServer. Quét thử đủ **6.453 bài, 437 thư mục gốc, 18–24 giây, 482 lần gọi, 0 lỗi, bỏ 122 bài trùng** (FLAC 5.987, DSF 444, DFF 3, WAV 19).
- **Chỉ mục lưu nén:** với máy chủ này bản không nén tốn 4,63 MB (717 B/bài) — sát trần 4,5 MB; bỏ trường mặc định và dùng URL/bìa tương đối còn 3,24 MB (501 B/bài). Đọc được dữ liệu cũ. Trần quét: 9.000 bài (≈9.400 bài vừa chỉ mục).
- **Cần quét lại nguồn DLNA** để có cây thư mục (quét hoàn chỉnh xóa các mục cũ theo Album).

## 1.1.3 — bản thử trên TV
- **Tab Thư mục không hiện thư mục của máy chủ DLNA, chỉ thấy album** (người dùng báo): bộ quét đi qua mọi "góc nhìn" của máy chủ (Album, Nghệ sĩ, Thư mục…) theo thứ tự tên, nên chạm giới hạn trong góc nhìn Album trước khi tới cây thư mục, đồng thời cùng một bài bị nạp nhiều lần. Nay: dùng góc nhìn "Folders/Browse Folders/Thư mục" của máy chủ nếu có (ở gốc hoặc trong "Music"), bỏ bài trùng theo URL tệp, bỏ thư mục Pictures/Video; không có góc nhìn thư mục thì quét tất cả như cũ; góc nhìn thư mục rỗng thì quay về quét tất cả. **Cần quét lại nguồn** để cập nhật đường dẫn (quét hoàn chỉnh sẽ xóa các mục cũ).

## 1.1.2 — bản thử trên TV
- **DLNA chỉ quét được 5.000 bài** (người dùng báo: máy chủ có hơn 6.000 bài): giới hạn do tôi đặt. Nâng lên 9.500 bài (≈477 B/bài ⇒ chỉ mục 4,5 MB chứa ≈9.900), 10.000 thư mục, 12 phút; thông báo khi dừng nói rõ lý do. Lớn hơn cần đổi cách lưu chỉ mục.

## 1.1.1 — bản thử trên TV (SamPlayer)
### Đã sửa sau khi kiểm TV
- **Bài DLNA/WebDAV không phát được** (người dùng báo: quét máy chủ DLNA thấy bài nhưng không phát): `playTrack` thăm dò mọi bài có `src` bằng hệ tệp của TV trước khi phát, nên bài mạng bị coi là "nguồn không còn (đã rút USB?)". Nay chỉ bài trên bộ nhớ của TV mới bị thăm dò (`_isLocalFile`). Test Phase 7 đã bỏ sót vì không có test cho `playTrack`; đã thêm test hồi quy.

## 1.1.0 — SamPlayer (nhánh sau 1.0.0; cài thử trên TV 28/11/2026: đổi tên và dữ liệu còn nguyên đạt; các tính năng còn lại chưa kiểm)

### Phase 1 — thương hiệu và hệ thiết kế
### Added
- Ảnh bìa nhúng: `GET /api/cover` (service, chỉ loopback, chữ ký ảnh, giới hạn 4 MB) và hiển thị ở màn Đang phát.
- Hàng đợi lưu lại qua lần mở app (`Queue.snapshot/restore`; khóa `g2p.queue.v1`, `g2p.np.v1`); phát tiếp từ vị trí đã lưu qua đường service.
- Chống lưu ảnh OLED (`app/oled.js`): dịch hình ±6 px, giảm sáng sau 5 phút, màn hình chờ sau 15 phút; công tắc ở Cài đặt.
- `app/i18n.js`: tên sản phẩm một nơi + bảng chuỗi (mới có chuỗi điều hướng, vi/en).
- Màn chờ chữ SamPlayer (tắt khi app khởi tạo xong, tối đa 4 s).
- `scripts/make-icon.py`: sinh biểu tượng không cần thư viện ngoài.
### Phase 2 — điều hướng (kiểm bằng trình duyệt xem trước với dữ liệu thử, không phải TV)
- Thanh điều hướng 6 mục: Trang chủ, Thư viện, Danh sách phát, Nguồn, Loa, Cài đặt. Đang phát mở từ thẻ "Tiếp tục nghe" hoặc mini-player cuối thanh; mục Đang phát hiện ở đầu thanh khi đang ở màn đó.
- Trang chủ: tiếp tục nghe (bài hiện tại/đã khôi phục), nhắc chọn loa/thêm nhạc, 5 bài nghe gần đây, 5 bài yêu thích. Chỉ đọc chỉ mục đã có, không quét, không tải bìa.
- Danh sách phát và Nguồn thành màn riêng (trước là tab trong Thư viện, còn 7 tab). Mở danh sách có cuộn riêng nên Thư viện giữ vị trí.
- Nhớ vị trí focus mỗi màn khi chuyển qua lại; Back đóng danh sách đang mở.
- Màn khởi động: Trang chủ (hoặc Loa nếu chưa chọn loa).

### Phase 1 (tiếp) — đổi thương hiệu, ghi chú
- Thương hiệu hiển thị: GRAPE2Play → **SamPlayer** (tên app, mô tả, tiêu đề, logo chữ, bài âm thử, tài liệu người dùng). Giữ `GrapePlay1`/`GrapePlay1.media`, khóa `g2p.*` và `app: 'grape2play-media'` để cài đè không mất dữ liệu.
- `ui.css` viết lại theo token (nền đen OLED, một màu nhấn xanh, focus viền mảnh). Bố cục màn hình chưa đổi (Phase 2–4).
- `scripts/build-release.sh` đặt tên gói `SamPlayer-<phiên bản>.wgt`.

### Phase 3 — Đang phát (test Node + trình duyệt xem trước)
- `app/nowplaying.js`: bìa 520 px (hình nốt nhạc khi không có bìa), tiêu đề/nghệ sĩ/album cắt chữ gọn, dòng loa (chấm trạng thái + tên + trạng thái), thanh tiến trình **focus được: ◀ ▶ tua 10 s**, hàng điều khiển chính (Ngẫu nhiên, Trước, **Phát/Tạm dừng lớn**, Sau, Lặp) và hàng phụ (Yêu thích, Hàng đợi, Âm −/mức/+, Tắt tiếng, Chi tiết). Biểu tượng SVG nội tuyến.
- Hàng đợi xem theo thứ tự phát; Chi tiết chỉ liệt kê thông số có trong chỉ mục tệp (không nhãn bit-perfect); hàng đợi khôi phục cũng đặt lại `queueSource`.
### Phase 4 — Thư viện (xem trước với 42 bài giả + test Node)
- **Lưới album có bìa** (5×2 ô/trang, chỉ dựng ô đang hiện), D-pad cuộn trang ở mép; tab Album mặc định. Chi tiết album/nghệ sĩ/thể loại/thư mục/yêu thích có bìa, số bài, **Phát** và **Xáo trộn**; Back về đúng ô.
- Tab Thư mục (cây thư mục USB), sắp xếp (tên/nghệ sĩ/năm|album/mới thêm), lọc định dạng, Lưới/Danh sách; lựa chọn được nhớ (`g2p.libview.v1`). Tìm kiếm có xếp hạng, không dấu. Sửa lỗi không cuộn ngược được từ dòng đầu; Thư viện/Danh sách phát không dựng lại mỗi giây khi phát.
- Core: `albums(artist,pred)`, `sortAlbums`, `formats`, `folderChildren`, `tracksUnder`, sắp xếp `added`.
### Phase 5 — Hàng đợi, danh sách phát, lịch sử (test Node + xem trước; đường sửa hàng đợi qua service chưa thử với loa thật)
- **Sửa hàng đợi khi đang phát:** thêm vào cuối, phát tiếp theo, xóa, di chuyển, xóa hết (giữ bài đang phát), phát từ bài bất kỳ. API service mới `GET/POST /api/session/queue` (`session.queueOp`), **không gửi lệnh tới loa** (trừ "phát từ bài này"); bài đang phát không xóa được; giao diện đọc lại hàng đợi khi `qsig` đổi (thứ tự xáo trộn đúng). Core `Queue`: `insertNext/append/move/clearOthers/jumpTo/posOf`. Controller: `app/queueops.js`.
- Màn Hàng đợi: menu theo dòng, di chuyển bằng Lên/Xuống, Xóa hàng đợi, Lưu thành danh sách phát. Danh sách phát: Xáo trộn, Thêm vào hàng đợi, Nhân bản, sắp xếp lại, thêm nhiều bài.
- **Lịch sử:** số lần nghe, lần cuối, thời gian nghe (cộng khi loa báo đang phát), lưu cục bộ; tab Lịch sử, "Nghe nhiều" ở Trang chủ, thống kê và **Xóa lịch sử nghe** ở Cài đặt.
- Chưa làm: gõ dấu tiếng Việt khi đặt tên danh sách.
### Phase 6 — Loa (test Node + xem trước với loa giả)
- Trạng thái loa theo bằng chứng (`core/profiles.js`): nhãn tổng từ 6 mức xác minh, chi tiết kèm thời điểm; "Đã nghe thử" chỉ khi bạn xác nhận. **Hồ sơ tương thích theo dữ liệu** (JBL L75ms đã thử; Yamaha WXC-50 chưa thử; loa lạ không hồ sơ).
- Hành động: Chọn/Ngắt kết nối, **Kết nối lại**, Yêu thích (★), **Loa mặc định**, Đổi tên, Chi tiết, **Xử lý sự cố**, Quên loa, **Thêm loa theo IP**. Registry: `favorite`, `defaultUdn`, `lastError/lastOk`. Controller: `app/speakerops.js`.
### Phase 7 — Nguồn mạng (test Node với máy chủ giả; xem `docs/SOURCES_RESEARCH.md`)
- **DLNA/UPnP** (`core/dlna.js`): SSDP tìm máy chủ, `ContentDirectory.Browse` phân trang có giới hạn/hủy/chống vòng lặp, DIDL; loa phát thẳng từ máy chủ. **WebDAV** (`core/webdav.js`): PROPFIND + Range + Basic; phát qua proxy trong service (chuyển nguyên byte, Range/HEAD, không rò đăng nhập, bỏ đăng nhập khi chuyển hướng).
- Kho nguồn (`core/sources.js`, `app/sourceops.js`), màn Nguồn có "Nguồn mạng", bàn phím ảo có hàng ký hiệu và ẩn mật khẩu. **Bộ quét an toàn hơn (cả USB):** không xóa bài khi thư mục/tệp đọc lỗi hoặc kết quả rỗng.
- Không làm: SMB, Google Drive/OneDrive, URL/radio. Mật khẩu WebDAV lưu văn bản thường trên TV.

### Unchanged (cố ý)
- Đường phát: `service/session.js` (trừ phần sửa hàng đợi), `mediaserver.js` (`/m/` cho tệp USB, `/api/serve`), `core/{avtransport,upnp,ssdp,playback,range}.js`.
### Deferred
- EQ, ReplayGain, bit-perfect: ngoài phạm vi, không có mã hay giao diện.

# Danh mục kiểm trên Samsung S95B + loa thật (sau Phase 7)

Mục đích: biến các mục "chưa kiểm trên TV" thành kết quả thật. **Chưa có dòng nào dưới đây được chạy** — điền cột Kết quả (Đạt / Hỏng / Ghi chú) khi làm, kèm ngày. Theo `Definition of Done`, một tính năng phần cứng chỉ được ghi "đã kiểm" khi có: TV, loa, nhạc thật, **nghe thấy**, định dạng, ngày.

Thứ tự đi từ rủi ro cao (đường phát, dữ liệu) tới thấp (giao diện). Dừng và báo ngay khi gặp ✱ mà hỏng.

## 0. Chuẩn bị
1. Bản dựng thử mang số phiên bản **1.1.0** (`app/config.xml`, tăng từ 1.0.0 để cài đè được). Dựng và cài theo `docs/INSTALL.md` §4 (`./scripts/build-release.sh <profile>`; gói tên `SamPlayer-1.1.0.wgt`). Sau khi cài: `sdb -s <IP_TV>:26101 shell 0 was_kill GrapePlay1.media` rồi mở lại app.
2. **Trước khi cài đè**, ghi lại trong bản 1.0.0: số bài trong thư viện, loa đã lưu, danh sách phát, yêu thích.
3. Chuẩn bị tệp nhạc: MP3 128, FLAC 16/44.1, FLAC 24/44.1, FLAC 24/192, DSD64 (DSF), WAV nhạc thật (nếu có). Có ít nhất một album có ảnh bìa nhúng.

| # | Kiểm | Mong đợi | Kết quả |
|---|---|---|---|
| 0.1 ✱ | Cài đè 1.1.0 lên 1.0.0 | Cài được; tên trong Apps đổi thành KutitPlay (hoặc ghi lại nếu vẫn tên cũ/hai ứng dụng) | |
| 0.2 ✱ | Dữ liệu sau cài đè | Thư viện, loa, danh sách phát, yêu thích còn nguyên | |

## 1. Nợ kiểm chứng từ trước (bản 1.0.0/1.1.0 với service) ✱
| # | Kiểm | Mong đợi | Kết quả |
|---|---|---|---|
| 1.1 | Phát một album FLAC trên JBL; Trước/Sau | Chuyển bài đúng; nút Trước >3 s quay về đầu bài | |
| 1.2 | Lặp: tắt → tất cả → 1 bài | Cuối danh sách/cuối bài hành xử đúng chế độ | |
| 1.3 | Ngẫu nhiên bật/tắt khi đang phát | Không ngắt nhạc; thứ tự trong Hàng đợi khớp bài kế tiếp thật | |
| 1.4 | Âm lượng −/+ và Tắt tiếng/Bật tiếng | Loa đổi thật; **bật tiếng lại sau khi thử** | |
| 1.5 | Bấm Home khi đang phát, đợi, mở lại | Nhạc tiếp tục (≈4–6 s gián đoạn), đúng vị trí | |
| 1.6 | Tắt rồi bật JBL khi đang phát | Báo mất kết nối, tự nối lại ≈9–15 s; không tự phát chồng | |
| 1.7 | Rút USB giữa bài, cắm lại | App báo rõ; sau cắm lại thư viện vẫn còn; **bài không bị xóa** (Phase 7 đổi quy tắc quét) | |
| 1.8 | Nghe từng định dạng: MP3, FLAC 16, 24/44.1, 24/192, DSD64, WAV | Nghe được, tua được | |

## 2. Giao diện trên TV (nhìn từ chỗ ngồi xem)
| # | Kiểm | Mong đợi | Kết quả |
|---|---|---|---|
| 2.1 | Chữ, nút, icon đọc rõ từ ~3 m | Đọc được mà không phải nghiêng người | |
| 2.2 | Focus (viền xanh) | Luôn thấy rõ; không có thao tác mất focus | |
| 2.3 | Khung hình (1080p có bị cắt/lệch ở TV 4K không) | Không cắt mép, không dải đen lạ | |
| 2.4 | Màn chờ chữ KutitPlay | Hiện ngắn rồi biến mất | |
| 2.5 | Biểu tượng trong Apps | Nhận ra được, không bị cắt | |
| 2.6 | Chống lưu ảnh OLED: để yên 5 phút / 15 phút | Giảm sáng, rồi màn hình chờ đen có chữ di chuyển; bấm phím đánh thức, phím đầu bị nuốt (trừ phím media) | |
| 2.7 | Điều hướng bằng D-pad: Trang chủ → Thư viện → … → quay lại | Nhớ vị trí; Back hợp lý ở mọi màn | |

## 3. Thư viện và ảnh bìa
| # | Kiểm | Mong đợi | Kết quả |
|---|---|---|---|
| 3.1 | Quét USB lại | Đạt như trước (35 bài/3,1 s với bộ đã đo) | |
| 3.2 | Lưới album: bìa nhúng hiện | Bìa đúng album; album không bìa hiện nốt nhạc | |
| 3.3 | Cuộn lưới (cả Lên/Xuống ở mép) | Mượt; ghi **mất bao lâu** để hiện bìa mỗi trang | |
| 3.4 | Bìa lớn (vài MB) | Không làm đơ/treo; ghi bìa lớn nhất đã thử | |
| 3.5 | Tab Thư mục, sắp xếp, lọc định dạng, Lưới/Danh sách | Đúng; lựa chọn còn sau khi thoát app | |
| 3.6 | Tìm không dấu ("dem buon") | Ra đúng, xếp bài khớp tiêu đề lên đầu | |

## 4. Hàng đợi, danh sách phát, lịch sử (Phase 5) ✱ đụng service
| # | Kiểm | Mong đợi | Kết quả |
|---|---|---|---|
| 4.1 | Khi đang phát: Thêm vào hàng đợi / Phát tiếp theo / Di chuyển / Xóa | **Nhạc không ngắt**; Hàng đợi hiển thị đúng thứ tự | |
| 4.2 | "Phát từ bài này" trong Hàng đợi | Nhảy sang bài đó | |
| 4.3 | Bật xáo trộn rồi mở Hàng đợi | Thứ tự hiển thị = thứ tự phát thật | |
| 4.4 | Thoát app, mở lại | Hàng đợi và vị trí được khôi phục; Phát tiếp từ vị trí đã lưu | |
| 4.5 | Danh sách phát: tạo, thêm album, nhân bản, sắp xếp lại | Đúng, còn sau khi mở lại | |
| 4.6 | Lịch sử: nghe vài bài → Trang chủ "Nghe nhiều", Cài đặt có thống kê | Số lần/thời gian hợp lý | |

## 5. Loa (Phase 6)
| # | Kiểm | Mong đợi | Kết quả |
|---|---|---|---|
| 5.1 | Quét loa; thẻ loa hiện trạng thái | JBL: "Đã nghe thử" (nếu đã xác nhận); nhãn hồ sơ đúng | |
| 5.2 | Chi tiết loa | 6 mức xác minh + hồ sơ JBL; không có thông tin sai | |
| 5.3 | Kết nối lại (loa đang bật / đang tắt) | Bật: báo thành công; tắt: báo thất bại sau ≤ ~20 s | |
| 5.4 | Ngắt kết nối; Đặt loa mặc định; mở lại app | Loa mặc định được chọn sẵn | |
| 5.5 | Thêm loa theo IP | Tìm thấy loa có IP đó (hoặc báo không thấy) | |
| 5.6 | Xử lý sự cố | Nhật ký từng bước + gợi ý hợp lý | |

## 6. Nguồn mạng (Phase 7) ✱ đụng đường byte
Cần một máy chủ DLNA thật và/hoặc NAS có WebDAV trong cùng mạng.
| # | Kiểm | Mong đợi | Kết quả |
|---|---|---|---|
| 6.1 | Thêm máy chủ DLNA (tìm bằng SSDP) | Thấy máy chủ; quét ra bài, đúng thẻ | |
| 6.2 | Phát bài DLNA trên JBL; tua; Home | Phát, tua được, Home hồi phục | |
| 6.3 | Thêm WebDAV (đúng/sai mật khẩu) | Đúng: thêm được; sai: báo "đăng nhập bị từ chối" | |
| 6.4 | Quét WebDAV; phát FLAC; tua | Phát đúng; ghi độ trễ bắt đầu phát | |
| 6.5 | Phát FLAC 24/192 qua WebDAV | Không ngắt/giật (hoặc ghi lại giới hạn) | |
| 6.6 | Tắt máy chủ rồi quét lại | Báo lỗi; **thư viện không mất bài** | |
| 6.7 | Xóa nguồn | Bài của nguồn biến mất; bài USB còn | |

## 7. Hiệu năng và bộ nhớ
Không đo được RAM từ trong app. Ghi nhận bằng quan sát: thời gian mở app lạnh, thời gian chuyển giữa các màn, có lúc nào đơ >1 s không (đặc biệt Thư viện lưới, Hàng đợi 100+ bài). Nếu `sdb` dùng được: `sdb -s <IP_TV>:26101 shell 0 was_kill`/`top` cho tiến trình `GrapePlay1`.

## Khi có lỗi
Ghi: bước nào, mong đợi, thực tế, loa/định dạng/nguồn. Lấy nhật ký service (loopback-only nên cần `sdb`): `sdb -s <IP_TV>:26101 shell` rồi đọc qua cổng 8890 trên TV (hoặc cho tôi biết, tôi sẽ thêm cách xuất nhật ký ở Phase 10). Gửi lại kết quả để tôi cập nhật `TEST_REPORT.md` và sửa lỗi.

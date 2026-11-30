# Trạng thái tính năng — KutitPlay 1.7.1 (Samsung S95B, Tizen 6.5)

Ký hiệu độ tin cậy: **TV** = người dùng xác nhận trên TV thật · **Test** = test Node / trình duyệt xem trước, *chưa* thử trên TV · **Giả** = chỉ thử với máy chủ giả · **—** = chưa làm.
Ràng buộc giữ nguyên: TV tự làm giao diện, thư viện, quét USB, SSDP, UPnP/SOAP, máy chủ HTTP và phát tới loa mạng (JBL L75ms đã thử); gửi tệp gốc, **không chuyển mã**; không EQ, ReplayGain hay tuyên bố bit-perfect; không dùng Android box/PC/NAS làm trung gian phát.

## Phát nhạc và loa
| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Tìm/chọn loa UPnP, xác minh 6 mức, loa mặc định, đổi tên (tên có sẵn), quên loa | **TV** | Nhập tên loa bằng remote chưa hỗ trợ |
| Phát/Tạm dừng/Dừng/Trước/Sau/Tua/Lặp/Xáo/Âm lượng/Tắt tiếng/Home/tắt-bật JBL/rút USB | **TV** | Nhóm 1 và 5 đạt |
| Ngắt kết nối loa: dừng loa, báo trạng thái "Đang dùng/Chưa chọn loa" | **TV** | Sửa ở 1.1.8 |
| Thử lại tự động khi loa báo 701/705 ngay sau khi cài lại app | Test | 1.4.1; chưa thử lại trên TV |
| Tự phục hồi khi loa ngắt luồng / Home / đổi mạng | **TV** (đo ≈4–6 s) | Từ 1.0.0; TV standby thì nhạc dừng (giới hạn nền tảng) |

## Nguồn nhạc
| Nguồn | Trạng thái | Ghi chú |
|---|---|---|
| USB (đọc thẻ nhạc, quét tăng dần, bìa nhúng, mã codec) | **TV** | |
| DLNA/UPnP (MinimServer: 6.453 bài, 437 thư mục; quét, phát, tua, cây thư mục) | **TV** | Trần 9.000 bài (40.000 khi chỉ mục ở IndexedDB) — chưa quét >9.000 bài thật |
| WebDAV (PROPFIND, Range, proxy có đăng nhập) | Test | **Chưa thử với NAS thật** |
| Google Drive / OneDrive (đăng nhập qua QR trên điện thoại, quét, phát) | Một phần thật | Người dùng đã thử thật ở 1.7.0: **OneDrive đăng nhập/quét được nhưng không phát được** (lỗi `_svcCap`, đã sửa ở 1.7.1, chưa thử lại); **Google kẹt ở bước dán địa chỉ** (đổi cổng + hướng dẫn ở 1.7.1, chưa xác nhận). `CLOUD_SETUP.md` |
| SMB | — | Không làm |

## Thư viện và giao diện
| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Bài hát/Nghệ sĩ/Album/Thể loại/Yêu thích/Lịch sử/Tìm, sắp xếp, lọc định dạng | **TV** | Không còn đơ ở 6.450 bài (1.1.6) |
| Danh sách thông minh, thói quen nghe | **TV** | |
| Hàng đợi (sửa, lưu, khôi phục), danh sách phát (tạo/sửa/sao chép/xóa/sắp xếp) | **TV** | Một trường hợp "Phát từ bài này" báo lỗi chưa lấy được thông báo chính xác |
| Bìa album dạng lưới (DLNA URL + ảnh nhúng), thư mục dạng lưới có bìa | Test | 1.6.1 vừa cài; chờ xác nhận. Chưa đọc `folder.jpg` |
| Tìm ảnh bìa trực tuyến (MusicBrainz/CAA, Deezer, iTunes), đặt theo bài/album/thư mục, ẩn, hoàn tác | Test | 1.7.0. Gọi thật 3 API bằng truy vấn mẫu OK; chưa thử trên TV, chưa đo tỷ lệ tìm thấy nhạc Việt |
| Giao diện Tiếng Việt / English | **TV** (báo OK ở 1.5.0) | Từ 1.9.0: đã bỏ tiếng Trung và tiếng Hàn để đơn giản và giảm dung lượng (người từng chọn zh/ko tự về Tiếng Việt); bàn phím ảo chỉ Latin/số |
| Chống lưu ảnh OLED | **TV** một phần | Làm tối nửa màn hình chưa kiểm được (bảo vệ màn hình của Samsung chạy trước) |
| Lời bài hát (.lrc/.txt, nhúng, đồng bộ) | Test | Người dùng không có tệp để thử |
| Codec/định dạng: MP3, FLAC, WAV, DSF | **TV** | |
| M4A, ALAC, AAC, OGG, Opus, DFF | Test | Chỉ có tệp mẫu Node; người dùng không dùng |
| Cài đặt theo nhóm, nhật ký lỗi (đã che bí mật), kiểm cập nhật, kiểm mạng, Giới thiệu | **TV** | Chưa cấu hình kho GitHub cho kiểm cập nhật |
| Nhà phát triển / liên kết GitHub | **TV** | Mở trình duyệt hoặc hộp thoại địa chỉ |

## Lưu trữ, độ tin cậy
| Tính năng | Trạng thái | Ghi chú |
|---|---|---|
| Chỉ mục trong IndexedDB (≈64 MB), chuyển dữ liệu có kiểm lại, tự quay về localStorage | Test | Đo IndexedDB thật ở trình duyệt Mac: 30.000 bài/8,5 MB; **chưa đo trên TV** |
| Sao lưu / khôi phục qua điện thoại (QR), không chứa bí mật | Test | 1.6.0; chưa thử bằng điện thoại thật |
| Cài đè giữ dữ liệu (mã gói `GrapePlay1`, khóa `g2p.*`) | **TV** | |

## Cố ý không làm
EQ, ReplayGain, tuyên bố bit-perfect, chuyển mã, "AI" (cần khóa API và gửi dữ liệu ra ngoài), phát qua Android box/PC/NAS trung gian, SMB, nhập tiếng Trung/Hàn/dấu tiếng Việt bằng bàn phím ảo.

## Việc còn mở
1. Thử Google Drive/OneDrive bằng tài khoản thật (cần người dùng; xem `CLOUD_SETUP.md`).
2. Thử WebDAV với NAS thật; M4A/ALAC/OGG/Opus/DFF và lời bài hát khi có tệp.
3. Xác nhận trên TV: ảnh bìa album/thư mục (1.6.1), IndexedDB và sao lưu/khôi phục (1.6.0), thử lại 701 (1.4.1).
4. Kiểm giao diện Typography-first trên TV thật (chữ HOA có dấu, tương phản chữ mờ trên OLED, độ đậm phông SamsungOne).
5. Lấy thông báo chính xác của lỗi "Hàng đợi → phát từ bài này" nếu tái hiện.
6. Quét DLNA >9.000 bài thật nếu có máy chủ đủ lớn.
Chưa có commit/tag/phát hành nào được thực hiện.

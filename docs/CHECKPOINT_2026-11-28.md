# Checkpoint dự án — 28/11/2026 (GRAPE2Play cho Samsung S95B, bản 1.0.0)

Nguồn: bản checkpoint do người dùng soạn (giữ nguyên ý) **kèm cột "đối chiếu bằng chứng"** do tôi bổ sung để mỗi câu "đã xác minh" khớp với bằng chứng thật đã ghi trong `PHASE*_STATUS.md`, `TEST_REPORT.md`. Mốc kế tiếp theo người dùng: **thiết kế lại UI/UX toàn diện và mở rộng tính năng tiến gần tương đương GRAPE2Play Android.**

## 1. Mục tiêu và ràng buộc (không đổi)
TV tự làm toàn bộ: UI, thư viện, quét USB, SSDP, điều khiển UPnP/SOAP, máy chủ HTTP, phát tới loa, quản lý phát/thiết bị, phục hồi mạng. **Không** dùng Android box, NAS trung gian, PC, Mini PC, Raspberry Pi, điện thoại hay cloud cho phát nhạc cốt lõi. Loa đích: JBL L75ms. **Yamaha WXC-50: chưa thử.**

## 2. Đối chiếu "đã xác minh" với bằng chứng
| Mục trong checkpoint | Bằng chứng thực tế | Mức |
|---|---|---|
| Nghe được: MP3 128k, FLAC 16/44.1, 24/44.1, 24/192, DSD64, WAV âm thử 3 s | Người dùng xác nhận nghe qua JBL (từng định dạng). WAV chỉ là **âm thử 440 Hz** | ✅ |
| FLAC 24/44.1: thời lượng | JBL báo 320 s, thẻ ghi 336 s — **chưa giải thích** | ⚠ ghi chú |
| SHA-256 luồng HTTP = tệp USB | Khớp cho FLAC 24/44.1, 24/48, 24/192, DSD64 (qua service); MP3 và FLAC 16/44.1 kiểm trên tệp bộ nhớ trong qua server trong ứng dụng, **không** qua service/USB | ✅ phạm vi đã nêu |
| Không tuyên bố bit-perfect ở DAC | Đúng: chỉ chứng minh **byte tới loa nguyên bản** | ✅ |
| Play, Pause, Resume, Seek, Stop | Đã đo trên loa thật (cả bản điều khiển trong giao diện và phiên trong service); Seek 20 s → 21–22 s | ✅ |
| Next | Tự chuyển bài khi hết bài trên TV thật (DSD); nút Sau trên TV chưa có xác nhận riêng của người dùng | ✅/⚠ |
| **Previous, Repeat, Shuffle, Volume, Mute (bản 1.0.0, phiên trong service)** | Chỉ có **unit test với loa giả**; **chưa** thử trên phần cứng bằng bản 1.0.0 (Âm lượng/tắt tiếng chỉ được thử trên loa thật ở bản điều khiển cũ trong giao diện; một lần tắt tiếng JBL vô ý đã được khôi phục) | ⚠ **cần kiểm trên TV** |
| Trạng thái lấy từ loa | Đúng thiết kế (máy trạng thái chỉ vào "Playing" khi loa báo) | ✅ |
| Thư viện: quét USB | Trên TV thật: 35 bài, 3,1 s | ✅ |
| Nghệ sĩ/Album/Thể loại/Tìm/Yêu thích/Gần đây/Playlist | Kiểm trên TV bằng **phím mô phỏng qua giao thức debug + đọc lại DOM** (yêu thích bền, playlist tạo bằng bàn phím ảo, tìm không dấu); **không phải do tay người dùng** (người dùng nghiệm thu: chọn loa, quét, phát hàng đợi 35 bài, Home, Kiểm tra thiết bị) | ✅/⚠ |
| Phục hồi: Home | Đã thấy ≥2 lần với phiên trong service (19:24 và nghiệm thu: "resumed at 26s"), gián đoạn ≈4–6 s; các lần trước bản service đã **dừng** và được sửa bằng thiết kế mới | ✅ |
| **Phục hồi: loa tắt/bật** | Đo thật với **bản điều khiển trong giao diện** (nối lại ~9 s sau khi báo mất kết nối, cổng điều khiển đổi 39357→36057). Với **bản 1.0.0** (phiên trong service + SSDP) mới kiểm bằng **loa giả/UDP giả**, **chưa** tắt/bật JBL thật | ⚠ **cần kiểm trên TV** |
| **Phục hồi: rút/cắm USB** | Rút giữa bài: server dọn kết nối, loa dừng, app báo rõ. Cắm lại: nhận ổ khi **mở lại app** (và sau reboot); **tự nhận không cần mở lại app chưa chứng minh** (hộp thoại USB của hệ thống che ứng dụng) | ⚠ một phần |

## 3. Giới hạn nền tảng (không có trong bản checkpoint gốc, cần giữ trong tài liệu)
Standby thật làm TV treo mạng và tiến trình (nhạc dừng, tự phát tiếp sau khi bật lại — chỉ kiểm với bộ điều khiển trên Mac); ứng dụng giao diện bị đóng băng khi Home/hộp thoại USB/standby (→ server và phiên phát nằm trong service nền); bấm Home làm JBL tự reset luồng; cập nhật gói để lại service cũ chạy (cần `was_kill`); `listStorages` nói dối; tên mount/nhãn ổ đổi (nhận diện bằng volume id). Chi tiết: `KNOWN_LIMITATIONS.md`.

## 4. Mốc kế tiếp
Thiết kế lại UI/UX và mở rộng tính năng. Phân tích khoảng cách so với bản Android: `PARITY_GAP.md`. Việc cần làm **trước** khi mở rộng (nợ kiểm chứng ở mục 2) nên chạy một lượt trên phần cứng.

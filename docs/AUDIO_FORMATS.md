# Định dạng âm thanh và DSD (Phase 8)

Nguyên tắc: KutitPlay **gửi nguyên byte tệp** tới loa; loa tự giải mã. Vì vậy "hỗ trợ định dạng" có hai nghĩa tách bạch: (1) **đọc được thẻ/thông số** ở phía TV, và (2) **loa phát được và nghe đúng**. Bảng dưới ghi từng nghĩa riêng. Không có phần nào của KutitPlay chuyển mã, chuyển DSD sang PCM/DoP, hay tuyên bố bit-perfect.

| Định dạng | Đọc thẻ/thông số (TV) | Cách đọc | Bằng chứng | Nghe trên JBL L75ms |
|---|---|---|---|---|
| MP3 | ✅ | ID3v1/v2 + khung MPEG | test thật (`track.mp3`) | **Đã nghe** (128 kbps) |
| FLAC | ✅ | STREAMINFO, Vorbis comment, ảnh | test thật | **Đã nghe** 16/44,1; 24/44,1; 24/192 (24/48 chỉ kiểm byte) |
| WAV (PCM) | ✅ | khối `fmt `/`data` | test thật (`testtone.wav`) | Chỉ nghe âm thử 440 Hz; **chưa nghe WAV nhạc thật** |
| DSF (DSD) | ✅ | tiêu đề DSF + ID3 | test | **Đã nghe** DSD64 |
| **DFF (DSDIFF)** | ✅ (mới) | `FRM8`/`PROP`/`FS  `/`CHNL`/`DSD `, ID3; DST nén: không đoán thời lượng | test tổng hợp (chưa có tệp DFF thật) | **Chưa nghe** |
| **M4A — AAC** | ✅ (mới) | cây hộp MP4: `mvhd/mdhd/stsd`, `ilst` (thẻ iTunes), `covr` | **tệp thật** do `afconvert` tạo + test tổng hợp | **Chưa nghe** |
| **M4A — ALAC** | ✅ (mới) | như trên + cấu hình `alac` (độ sâu bit và tần số thật) | **tệp thật** + test tổng hợp | **Chưa nghe** |
| **OGG Vorbis** | ✅ (mới) | trang Ogg: header nhận dạng, comment, granule trang cuối | test tổng hợp (chưa có tệp thật) | **Chưa nghe** |
| **Opus** | ✅ (mới) | `OpusHead`/`OpusTags`, dòng thời gian 48 kHz trừ pre-skip | test tổng hợp (chưa có tệp thật) | **Chưa nghe** |
| AAC thô (ADTS) | một phần: chỉ tần số/kênh | header ADTS | **tệp thật** | **Chưa nghe** |
| WMA | không đọc thẻ (quét nhận tệp, hiển thị theo tên) | — | — | Chưa nghe |

Chi tiết mỗi bài (màn **Chi tiết**) chỉ hiện trường nào **đọc được từ tệp**: *Codec* (AAC, ALAC, FLAC, MP3, PCM, DSD, Vorbis, Opus), tần số, độ sâu bit (không có cho AAC/MP3/Vorbis/Opus — không bịa), kênh, bitrate (ước lượng từ kích thước tệp/thời lượng), thời lượng, kích thước. Bài đã quét **trước** bản này chưa có Codec: quét lại nguồn để cập nhật.
Bìa nhúng: đọc được cho MP3, FLAC, DSF, DFF, M4A; **chưa** cho Ogg/Opus (ảnh nằm trong comment dạng base64 trải nhiều trang).
MIME gửi cho loa theo đuôi tệp: `audio/mp4` (m4a), `audio/aac`, `audio/ogg` (ogg/oga), `audio/opus`, `audio/x-dsf`, `audio/x-dff`. Các MIME mới **chưa được thử** với loa.

## Khả năng do chính loa khai báo
**JBL L75ms** (đọc trên TV thật ngày 29/11/2026, `GetProtocolInfo`): AAC/M4A, WMA, MP3, DSD (DSF), AIFF, OGG/Opus (cả `audio/vorbis`), FLAC, WAV/PCM (`audio/L16` 44,1/48 kHz, mono/stereo). **Không khai báo ALAC.** Đây là lời khai của loa — chưa phải nghe thử (chỉ MP3, FLAC, DSD64 DSF, WAV âm thử đã được nghe).

Mục **Xử lý sự cố** và **Chi tiết** của loa đọc `ConnectionManager.GetProtocolInfo` (danh sách "Sink") và nhóm thành FLAC/MP3/WAV/AAC/ALAC/OGG-Opus/DSD/AIFF/WMA; MIME lạ hiển thị nguyên. Đây là **lời khai của loa** (bằng chứng về khả năng), **không** thay cho việc nghe thử, và không nâng mức xác minh "Đã nghe thử".

## DSD — nghiên cứu
- **Đang làm được:** gửi DSF **nguyên bản** (`audio/x-dsf`) tới JBL L75ms; DSD64 đã nghe thật. Đây là đường duy nhất được hỗ trợ.
- **DFF:** đọc được thông số; phát chưa thử (loa phải chấp nhận `audio/x-dff`; nhiều renderer chỉ nhận DSF).
- **DSD128 trở lên:** đọc đúng tên mức (DSD64/128/256/512) nhưng chưa nghe; phụ thuộc loa.
- **DoP (DSD over PCM) và chuyển DSD→PCM:** **không triển khai.** Lý do: (1) phải giải mã/đóng gói trên TV (CPU armv7 chưa đo, trái ràng buộc "gửi byte gốc"); (2) DoP chỉ đúng khi cả chuỗi giữ nguyên từng bit, TV không kiểm soát được đoạn loa→DAC, nên dễ thành tiếng ồn; (3) chuyển PCM làm mất đặc tính DSD và là xử lý âm thanh nằm ngoài phạm vi. Android GRAPE2Play có DoP nhưng ghi là thử nghiệm, mặc định tắt, và chưa có bằng chứng thiết bị.
- **Khuyến nghị:** nếu loa không phát DFF/DSD cao, dùng DSF hoặc FLAC; dựa vào mục "Loa tự khai báo" để biết loa có nhận DSD không.

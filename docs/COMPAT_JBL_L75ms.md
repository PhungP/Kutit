# Hồ sơ tương thích: JBL L75ms (đo trên thiết bị thật)

**Nhận diện (mô tả thiết bị):** Harman Luxury Audio, model JBL L75ms, `MediaRenderer:2` (Rygel/GUPnP), `DMR-1.51`; dịch vụ AVTransport:2, RenderingControl:2, ConnectionManager:2, QPlay:1. LOCATION/cổng điều khiển **động** và đổi sau khi tắt/bật.

| Hạng mục | Kết quả |
|---|---|
| SSDP | Trả lời M-SEARCH **unicast** (tới IP) và **multicast** (khi TV tự quét). Khi quét multicast từ Mac thì không thấy JBL (chưa rõ nguyên nhân). |
| SOAP | SetAVTransportURI, Play, Pause, Stop, Seek (`REL_TIME`), GetTransportInfo, GetPositionInfo, GetMediaInfo, GetVolume/SetVolume, GetMute/SetMute: HTTP 200 và đúng hiệu lực. |
| Metadata | DIDL-Lite với `protocolInfo`; `DLNA.ORG_PN=MP3` chỉ cho MP3; FLAC/DSF không dùng PN — loa vẫn nhận. |
| HTTP | Gửi `HEAD` rồi một `GET` liên tục; **chưa thấy header Range** (tua do loa tự xử lý, đóng/mở kết nối). |
| Định dạng nghe được (người dùng xác nhận) | MP3 128 kbps; FLAC 16/44.1; FLAC 24/44.1; FLAC 24/192; DSD64 (DSF, `audio/x-dsf`). |
| Chưa nghe | FLAC 24/48 (byte đã kiểm); WAV nhạc thật; M4A/ALAC/AAC; DSD128. |
| Nghe được (thêm) | WAV LPCM 16-bit/44.1 kHz 3 s (âm thử 440 Hz, `audio/wav`) |
| Thời lượng báo | Khớp thẻ cho MP3 (177 s), FLAC 16/44.1 (332 s), FLAC 24/192 (232 s), DSD (78 vs 79 s); **lệch** cho FLAC 24/44.1 (320 vs 336 s). |
| Tua | Đạt (đích 20 s → loa báo 21–22 s). |
| Hành vi đặc thù | (1) Sau khi luồng biến mất giữa chừng, loa kẹt `PAUSED_PLAYBACK` ở 0:00 và **bỏ qua `Stop` và URI rỗng**; chỉ phát bài mới gỡ được. (2) **Bấm Home trên TV** làm loa reset kết nối (ECONNRESET) và dừng. (3) Cổng điều khiển đổi sau tắt/bật. (4) Khi mạng TV biến mất loa phát nốt phần đệm ~10 s rồi dừng. |
| Phục hồi đã chứng minh | Home → service gửi lại URI+Play+Seek, nhạc tiếp tục sau ≈4–6 s; tắt/bật loa → tự nối lại ~9 s sau khi báo mất kết nối (bản điều khiển trong giao diện); service tìm lại loa bằng SSDP mới kiểm bằng giả lập. |

# Hồ sơ: Yamaha WXC-50 — **CHƯA THỬ**
Theo quyết định của người dùng, WXC-50 không được kiểm thử. Không có dữ liệu về dịch vụ UPnP, MIME, Range, seek hay RenderingControl của thiết bị này; **không** suy từ JBL. Trạng thái trong registry: không có mức xác minh nào.

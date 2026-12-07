# Hiệu năng đo được (S95B + JBL L75ms, 2026-11-28)

> Số đo ở đây từ 28/11/2026 (bản 1.x/2.0); chưa đo lại cho 2.1.x. Gói hiện khoảng 300 KB.

| Chỉ số | Giá trị | Ghi chú |
|---|---|---|
| Gói cài đặt | 125 KB | 31 tệp; không kèm nhạc |
| Đọc USB bằng `tizen.filesystem` (giao diện) | ≈2,5 MB/s | 20 MB trong 8 s; đọc khối cuối 25 ms |
| Đọc USB bằng Node `fs` (service) | ≈33 MB/s | 32 MB trong ~1 s; 64 KB trong 6 ms |
| Phát tới Mac qua LAN từ service | ≈10,4 MB/s | 4 định dạng; Mac dùng Wi-Fi nên là chặn dưới |
| Băng thông cần cho loa | FLAC 24/44.1 ≈0,2 MB/s; FLAC 24/192 ≈0,6 MB/s; DSD64 ≈0,7 MB/s | dư >10 lần so với đọc bằng Node |
| Quét thư viện (chỉ đọc đầu tệp) | 14 FLAC 0,4 s; 35 tệp 3,1 s (kèm DSF) | quét lại: tệp không đổi bỏ qua |
| Độ trễ Play → loa báo Playing | ≈3–5 s | FLAC 24/192 qua Buffering 2–3 s |
| Gián đoạn khi Home | ≈4–6 s | tự phục hồi; log phiên: recovering → resumed |
| Hồi phục sau tắt/bật loa | ~9 s sau khi báo mất kết nối | tổng thời gian phụ thuộc loa khởi động |
| Heap JS giao diện | 10–26 MB, không tăng sau khi truyền 36 MB | `performance.memory` thô; **không thấy bộ nhớ native** |
| Chỉ mục thư viện (≤1.5.0, localStorage) | ≈280 B/bài; trần ≈4,5 MB ≈16.000 bài | 25.000 bài = 7 MB → báo "quá lớn" |
| Chỉ mục thư viện (1.6.0+, IndexedDB; **đo ở trình duyệt Mac, chưa đo TV**) | trần ≈64 MB | 30.000 bài = 8,5 MB lưu/nạp lại được; đổi tab 50–100 ms |
| Service (bản thử nghiệm `svcpoc`, không phải gói 1.0.0) | sống >2 giờ 16 phút theo đồng hồ treo tường; nhịp tim cho thấy nó bị đóng băng khi standby thật | mức dùng RAM của service chưa đo; bản 1.0.0 mới chạy theo phiên |

**Chưa đo:** RAM native của giao diện/service, CPU, soak dài không can thiệp, thư viện >16.000 bài trên TV, nhiều loa cùng lúc.

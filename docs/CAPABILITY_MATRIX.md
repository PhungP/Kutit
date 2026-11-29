# Ma trận năng lực nền tảng Samsung S95B (đo/tra cứu, 2026-11-28)

Nhãn: **[TL]** tài liệu chính thức · **[S95B]** đã kiểm trên S95B thật · **[KHÁC]** đã kiểm trên model khác · **[LT]** lý thuyết · **[KHÔNG]** không hỗ trợ · **[?]** chưa biết.

| Năng lực | Kết luận |
|---|---|
| Model/đời | QA65S95BAKXXV (QD-OLED 2022), Tizen 6.5, armv7, Chromium 85 trong ứng dụng web [S95B]; Tizen 6.5 = đời 2022 [TL] |
| Loại ứng dụng | Web app `.wgt`; không hỗ trợ native `.tpk` [TL] |
| HTTP client (fetch) tới LAN | Đạt, gồm SOAP tới loa không bị CORS chặn với `<access origin="*">` [S95B] |
| SSDP từ JS thuần | **Không** [TL: Samsung chỉ hỗ trợ SSDP trên TV 2012–2014] — nhưng **đạt qua `tizentvwasm.SocketsManager`** (UDP bind/sendTo/recvFrom, multicast gửi+nhận) trong Worker [S95B]; không cần emscripten |
| TCP listener (máy chủ HTTP) trong giao diện | Đạt (bind/listen/accept4, máy khác truy cập) nhưng **bị đóng băng khi ứng dụng ẩn** [S95B] |
| Service nền (`<tizen:service>`) | Node v12.16.3; `http`, `net`, `fs`, `dgram`, `os`, `crypto` có; sống khi giao diện ẩn/thoát; mở cổng LAN [S95B]; tài liệu Samsung chỉ nêu cho Smart Hub Preview [TL] |
| Đọc USB | `tizen.filesystem` ≈2,5 MB/s; Node `fs` ≈33 MB/s tại `/media/USBDrive*` (tên không ổn định) [S95B] |
| Nhận diện USB | `.device_info_<uuid>` ở gốc ổ [S95B]; `listStorages` báo ổ đã rút còn MOUNTED [S95B] |
| Quyền cần | `internet`, `filesystem.read`, `application.launch`; metadata `use.preview=bg_service` [S95B] (chưa thử bỏ metadata) |
| Vòng đời | Giao diện bị tạm dừng khi Home/hộp thoại USB/standby [S95B][TL]; standby thật: mạng và service đóng băng, không bị giết [S95B] |
| `webapis.network`/`productinfo`/`tizen.application.kill` | Bị chặn với chứng chỉ Public [S95B] |
| IP LAN của TV | Lấy bằng UDP `connect()`+`getSockName()` [S95B]; service dùng `os.networkInterfaces()` |
| Chụp màn hình qua debug | Không [S95B] |
| Ký/cài đặt | Cần chứng chỉ Samsung phân phối gắn DUID; Developer Mode + IP máy dev; khởi động lại TV [S95B][TL] |
| Bộ nhớ/CPU | RAM native, CPU: [?] (chưa đo); Tizen Studio test giới hạn 120 MB/app [TL, chưa kiểm] |

# Tự ký và cài KutitPlay lên TV Samsung của bạn

**Vì sao phải tự ký:** TV Samsung chỉ cài gói `.wgt` được ký bằng chứng chỉ có chứa **mã thiết bị (DUID) của chính TV đó**. Gói của nhà phát triển chỉ cài được lên TV của họ, nên bản phát hành chỉ kèm **gói chưa ký** (`KutitPlay-<phiên bản>-unsigned.zip`, không có chữ ký, mã thiết bị hay email nào). Bạn ký nó bằng chứng chỉ của bạn.

*English summary:* Samsung TVs only install packages signed with a certificate that lists the TV's own DUID (Certificate Manager reads it from the TV while it is connected via sdb). Download the unsigned zip from the release, create your own Samsung certificate for your TV in Tizen Studio, then run `tizen package -t wgt -s <your-profile> -- KutitPlay` and `tizen install`. Steps below.

> Các tên menu trên TV/Tizen Studio có thể khác chút theo phiên bản firmware; đây là quy trình Samsung công bố cho chế độ nhà phát triển, đã dùng với S95B (Tizen 6.5). Ứng dụng chưa được thử trên các mẫu TV khác.

## 1. Chuẩn bị TV (Developer Mode)
1. Vào **Apps**, bấm **1 2 3 4 5** trên remote → hộp thoại Developer mode.
2. Bật **Developer mode: On**, nhập **IP máy tính của bạn** (máy sẽ cài ứng dụng), rồi khởi động lại TV.
3. Ghi lại **địa chỉ IP của TV** (Cài đặt → Mạng). TV và máy tính phải cùng mạng; nếu IP máy tính đổi, TV sẽ từ chối kết nối.

## 2. Công cụ trên máy tính
1. Cài **Tizen Studio** (hoặc bản CLI) từ developer.tizen.org, kèm gói **TV Extensions** và **Certificate Manager**.
2. Thêm `~/tizen-studio/tools` và `~/tizen-studio/tools/ide/bin` vào `PATH` (có `sdb` và `tizen`).
3. Kết nối TV: `sdb connect <IP_TV>:26101` rồi `sdb devices`.
4. Giữ TV **đang kết nối** với `sdb` khi tạo chứng chỉ (mục 3): Certificate Manager sẽ tự đọc **mã thiết bị (DUID)** của TV. (Lệnh `sdb capability` trên S95B không in DUID, nên đừng dựa vào nó.)

## 3. Tạo chứng chỉ của bạn
Trong Tizen Studio → **Certificate Manager** → tạo **Samsung certificate**: đăng nhập tài khoản Samsung, tạo **Author certificate** (tên/email do bạn chọn), rồi **Distributor certificate** (mức Public) và chọn TV đang kết nối trong danh sách thiết bị để **thêm DUID của TV** vào chứng chỉ. Đặt tên profile, ví dụ `MyTV`.

## 4. Ký và cài
```bash
unzip KutitPlay-1.6.1-unsigned.zip            # ra thư mục KutitPlay/
tizen package -t wgt -s MyTV -o ./out -- KutitPlay     # ký bằng profile của bạn -> out/KutitPlay.wgt
tizen install -n KutitPlay.wgt -t <tên_TV_từ_sdb_devices> -- ./out
tizen run -p GrapePlay1.GRAPE2Play -t <tên_TV_từ_sdb_devices>
```
Mã gói là `GrapePlay1` (cố ý giữ nguyên để cài đè không mất dữ liệu). Sau khi cài lần đầu, mở app **KutitPlay** trong Apps. Gỡ: `tizen uninstall -p GrapePlay1 -t <tên_TV>`.

Nếu cài đè từ bản cũ, nên chạy `sdb -s <IP_TV>:26101 shell 0 was_kill GrapePlay1.media` trước `tizen run` để dịch vụ nền mới được nạp.

## Tự dựng từ mã nguồn
`git clone https://github.com/PhungP/Kutit` → `node --test test/` → `scripts/build-release.sh <profile> <thư-mục-ra>` (ký) hoặc `scripts/build-unsigned.sh <thư-mục-ra>` (gói chưa ký).

## Lưu ý
- Chứng chỉ nhà phát triển có hạn dùng; hết hạn thì ký lại và cài lại.
- Ứng dụng cần mạng LAN: TV và loa UPnP/DLNA cùng mạng.
- Không chia sẻ gói **đã ký** của bạn: nó chứa mã thiết bị TV và email trong chứng chỉ của bạn.

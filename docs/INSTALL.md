# Cài đặt KutitPlay lên Samsung S95B

> Gói `release/GRAPE2Play-1.0.0.wgt` là bản **trước khi đổi tên** (vẫn hiện tên cũ trong Apps). Bản dựng từ mã hiện tại do `scripts/build-release.sh` tạo ra tên `KutitPlay-<phiên bản>.wgt`. Mã định danh gói (`GrapePlay1`) được giữ nguyên để cài đè giữ dữ liệu — **chưa kiểm trên TV**.

Gói phát hành: `release/GRAPE2Play-1.0.0.wgt` (125 KB, SHA-256 trong `release/GRAPE2Play-1.0.0.wgt.sha256`). Gói **được ký bằng chứng chỉ phân phối gắn với DUID của TV đã khai báo** (xem mục 2): chỉ cài được lên TV có DUID nằm trong chứng chỉ đó. Cài lên TV khác phải ký lại.

## 1. Yêu cầu
- Samsung TV S95B (Tizen 6.5) hoặc TV cùng dòng Tizen 6.5; TV và Mac **cùng mạng LAN** (đã thử với TV nối Ethernet).
- Tài khoản Samsung (để tạo chứng chỉ). Tizen Studio 6.1 + **TV Extensions 10.0** + Samsung Certificate Extension (cài bằng Package Manager; bản đã dùng: `web-cli_Tizen_Studio_6.1`).
- Loa/bộ khuếch đại hỗ trợ UPnP/DLNA MediaRenderer (đã thử: JBL L75ms). Nhạc trên USB cắm vào TV.

## 2. Chứng chỉ (một lần)
1. Mở Certificate Manager (`~/tizen-studio/tools/certificate-manager/certificate-manager.app`), tạo profile loại **Samsung → TV**, đăng nhập tài khoản Samsung (trình duyệt mặc định phải được đặt trên máy).
2. Ở bước Distributor, **chọn đúng DUID của TV** (tự điền nếu TV đang kết nối `sdb`). Đặt tên profile (ví dụ `SSPlayer`) và mật khẩu riêng.

## 3. Bật Developer Mode trên TV
Apps → bấm `1 2 3 4 5` trên remote → Developer mode **On**, nhập **IP của máy tính** → khởi động lại TV (bước hay bị bỏ sót).

## 4. Build và cài
```bash
export PATH="$HOME/tizen-studio/tools:$HOME/tizen-studio/tools/ide/bin:$PATH"
cd /Users/Shared/Projects/SSPlayer
./scripts/build-release.sh SSPlayer            # chạy toàn bộ test, đóng gói sạch, in SHA-256
sdb connect <IP_TV>
cp release/GRAPE2Play-1.0.0.wgt /tmp/G2P.wgt   # tên tệp không được có dấu cách
tizen install -n G2P.wgt -s <IP_TV>:26101 -- /tmp
```
Mở ứng dụng **KutitPlay** (bản cũ hiện là GRAPE2Play) trong Apps. Gỡ cài đặt: `tizen uninstall -p GrapePlay1 -s <IP_TV>:26101`.

### Bản dựng cũ (KutitPlay 1.6.1). Bản hiện hành là 2.2.3: xem `BUILD_YOURSELF.md` và `release/` (thư mục `release/` không nằm trong git)
`release/1.6.1/KutitPlay-1.6.1.wgt` (SHA-256 trong tệp `.sha256` cùng thư mục). Cài: `tizen install -n KutitPlay-1.6.1.wgt -t <tên_TV> -- release/1.6.1`, rồi `was_kill GrapePlay1.media` và `tizen run -p GrapePlay1.GRAPE2Play` để dịch vụ nền mới (v5) chạy; mã gói vẫn `GrapePlay1` nên cài đè giữ dữ liệu. Các thư mục `release/1.1.x`–`1.4.0` chứa các bản dựng cũ mang tên SamPlayer (tên tệp giữ nguyên).

### Bản thử 1.1.0 (KutitPlay, chưa phát hành)
Đã dựng ngày 28/11/2026 bằng profile `SSPlayer`: `release/1.1.0/SamPlayer-1.1.0.wgt` (166.269 byte, SHA-256 `c5332d5ce0bc433b58f0149f04e3807e445edcfecd86f708ff83152426c6246f`). Bản 1.0.0 trong `release/` được giữ nguyên. Cài thử:
```bash
export PATH="$HOME/tizen-studio/tools:$HOME/tizen-studio/tools/ide/bin:$PATH"
sdb connect <IP_TV>
cp release/1.1.0/SamPlayer-1.1.0.wgt /tmp/SamPlayer.wgt
tizen install -n SamPlayer.wgt -s <IP_TV>:26101 -- /tmp
sdb -s <IP_TV>:26101 shell 0 was_kill GrapePlay1.media
```
Sau đó làm theo `docs/TV_TEST_CHECKLIST.md`.

## 5. Lưu ý khi cập nhật / gỡ lỗi
- **Sau khi cập nhật gói, chạy `sdb -s <IP_TV>:26101 shell 0 was_kill GrapePlay1.media`** (đo: cổng service đóng trong ≤3 s) rồi mở lại app; nếu không, service **mã cũ** vẫn chạy. Gỡ app **không** kết thúc ngay tiến trình service cũ; service cũ có thể giữ cổng vài phút. Service mới tự lấy cổng kế tiếp trong 8890–8899, giao diện luôn chọn service có phiên bản cao nhất.
- Mỗi lần cắm/rút USB hoặc standby, `sdb` có thể mất kết nối: chạy lại `sdb connect <IP_TV>`.
- Phân phối cho người khác: cần chứng chỉ có DUID của TV họ, hoặc đưa lên Samsung Seller Office (chưa làm, ngoài phạm vi).

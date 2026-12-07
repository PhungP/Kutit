# Kiểm trên runtime thật của TV (Node 12.16.3 / Chromium 85)

**Vấn đề:** bộ test (`node --test test/`) chạy trên Node của máy phát triển (hiện 26). Node 26 đạt **không** chứng minh Node 12 đạt. TV S95B chạy dịch vụ nền bằng Node 12.16.3 và giao diện bằng Chromium 85.

**Điều đã có (tự động, trong repo):**
1. `node scripts/check-syntax.js` (cần `acorn`: `npm i -g acorn` hoặc đặt `ACORN=/đường/dẫn`): phân tích AST mã dịch vụ + lõi, **từ chối** `?.`, `??`, dấu phân cách số, `.replaceAll/.allSettled/.hasOwn/.findLast/.at()`; giao diện phải phân tích được dưới ES2020; CSS không được dùng `inset` (Chromium 87); `app/core` phải giống hệt `src/core`. Đây là kiểm cú pháp/AST, **không phải chạy Node 12**. Được gọi trong `test/syntax.test.js` và trong `scripts/build-release.sh`, `scripts/build-unsigned.sh` (build dừng nếu lỗi; đầu ra test lỗi nay được in ra thay vì bị giấu).
2. `scripts/tv-smoke.sh <ip:26101>`: kiểm **chỉ đọc** dịch vụ đang chạy trên TV qua `sdb forward` (phiên bản, `node` thật trong `/api/diag`, phiên phát, `POST` thiếu `X-Kutit` phải bị 403, quét Cast). Dán đầu ra có ngày vào `docs/` làm bằng chứng.

**Điều chưa làm được (cần quyết định/công cụ):**
- Chạy test trên Node 12 thật: `node:test` không có trên Node 12. Hướng đi: (a) cài Node 12.16.3 (nvm/Docker) và chạy một runner tối giản dùng `assert` cho tập con thuần Node (service, session, castplayer, localhub/localplayer, mdns, castv2, queue); hoặc (b) chạy chính các mô-đun trên TV qua `sdb shell` với một tệp smoke. Máy hiện tại không có Node 12 và Docker.
- Chromium 85 cho giao diện: dùng bản Chromium/Chrome 85 cố định hoặc kiểm bằng `read_console_messages` trên TV (Web Inspector `tizen run --debug`).

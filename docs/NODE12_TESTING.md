# Kiểm trên runtime thật của TV (Node 12.16.3 / Chromium 85)

**Vấn đề:** bộ test (`node --test test/`) chạy trên Node của máy phát triển (hiện 26). Node 26 đạt **không** chứng minh Node 12 đạt. TV S95B chạy dịch vụ nền bằng Node 12.16.3 và giao diện bằng Chromium 85.

**Điều đã có (tự động, trong repo):**
1. `node scripts/check-syntax.js` (cần `acorn`: `npm i -g acorn` hoặc đặt `ACORN=/đường/dẫn`): phân tích AST mã dịch vụ + lõi, **từ chối** `?.`, `??`, dấu phân cách số, `.replaceAll/.allSettled/.hasOwn/.findLast/.at()`; giao diện phải phân tích được dưới ES2020; CSS không được dùng `inset` (Chromium 87); `app/core` phải giống hệt `src/core`. Đây là kiểm cú pháp/AST, **không phải chạy Node 12**. Được gọi trong `test/syntax.test.js` và trong `scripts/build-release.sh`, `scripts/build-unsigned.sh` (build dừng nếu lỗi; đầu ra test lỗi nay được in ra thay vì bị giấu).
2. `scripts/tv-smoke.sh <ip:26101>`: kiểm **chỉ đọc** dịch vụ đang chạy trên TV qua `sdb forward` (phiên bản, `node` thật trong `/api/diag`, phiên phát, `POST` thiếu `X-Kutit` phải bị 403, quét Cast). Dán đầu ra có ngày vào `docs/` làm bằng chứng.

**Điều chưa làm được (cần quyết định/công cụ):**
- Chạy test trên Node 12 thật: `node:test` không có trên Node 12. Hướng đi: (a) cài Node 12.16.3 (nvm/Docker) và chạy một runner tối giản dùng `assert` cho tập con thuần Node (service, session, castplayer, localhub/localplayer, mdns, castv2, queue); hoặc (b) chạy chính các mô-đun trên TV qua `sdb shell` với một tệp smoke. Máy hiện tại không có Node 12 và Docker.
- Chromium 85 cho giao diện: dùng bản Chromium/Chrome 85 cố định hoặc kiểm bằng `read_console_messages` trên TV (Web Inspector `tizen run --debug`).

## Cập nhật: chạy test không cần `node:test`
`node scripts/run-tests-node12.js [test/x.test.js ...]` chạy từng tệp test trong một tiến trình riêng với `scripts/node12-shim.js` (ánh xạ `node:xyz` → `xyz`, `assert/strict` → `assert.strict`, `node:test` tối giản). Dùng đúng binary Node 12.16.3 để chạy: `/đường/dẫn/node12 scripts/run-tests-node12.js`. Trên Node 26 qua shim: 366/366. **Đã chạy trên Node v12.16.3 thật** (bản darwin-x64 từ nodejs.org, SHA-256 `0718812b…ea7fed0`, chạy qua Rosetta): **370/370** (09/12/2026). Lần đầu 38 test hỏng, **không có lỗi nào của sản phẩm**: 24 do `fs.rmSync` (Node ≥14.14) và 8 do `.at()` (Node ≥16.6) dùng trong *mã test* (shim nay bù hai hàm này), 2 do `TextDecoder('windows-1252')` không có trong Node 12 small-icu (chỉ `tags.js`/`lyrics.js` dùng, chạy trong giao diện Chromium, dịch vụ không nạp chúng; shim giả lập cho test), còn lại cùng nguyên nhân. Lưu ý: đây là Node 12 của nodejs.org trên Mac, không phải bản dựng riêng trên TV; kiểm chứng trên TV vẫn là `tv-smoke.sh`.

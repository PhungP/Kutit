# Đối chiếu tính năng GRAPE2Play Android → KutitPlay (Phase 0)

**Nguồn Android:** `github.com/PhungP/GRAPE2Play`, clone cục bộ ngày 28/11/2026: 82 commit (07–27/11/2026), HEAD `a9d5d4c` = 3.0.7, 84 tệp `.kt` + 31 `.java` + `device_catalog.tsv`. Một subagent đọc mã nguồn (không chỉ README), CHANGELOG, TEST_REPORT, tài liệu và lịch sử git; bảng thô ~120 dòng. Tôi (phiên chính) chưa tự đọc lại từng tệp Kotlin, chỉ đối chiếu kết quả của subagent với mã Samsung; mục nào "Evidence" ghi `Android: <tệp>` là theo báo cáo đó.
**Chỉ dùng làm tham khảo tính năng/logic/tương thích, không sao chép giao diện.**

## Lưu ý về độ tin cậy của chính nguồn Android
- Bằng chứng phần cứng thật của Android **gần như không có**: chỉ việc tìm thấy JBL L75ms bằng quét unicast /24 từ Xiaomi Mibox 4 (TEST_REPORT 3.0.4/3.0.5). 10.275 assertion là test đơn vị logic thuần; CHANGELOG ghi nhiều phiên bản chưa chạy trên thiết bị. Tức là "Android có" ≠ "đã chứng minh chạy".
- 3.0.7 đã chuẩn bị nhưng chưa phát hành (RELEASE_READINESS).
- Ghi nhận đáng chú ý: JBL L75ms **không trả lời multicast** (0/24 lần) và cổng UPnP đổi mỗi lần bật — trùng với phép đo trên TV Samsung (xem `KNOWN_LIMITATIONS.md`).

## Tính năng đã gỡ / chưa từng có (không đưa vào kế hoạch)
Đã gỡ: hẹn giờ ngủ + fade-out (2.4.0→gỡ 2.8.4), điều khiển TV bằng điện thoại/PIN (0.8.7), quay lại phiên bản cũ (gỡ 2.9.9), tải bìa web tự động (gỡ 3.0.7), chế độ DSD→PCM-24 (gỡ 0.8.3), 10 chủ đề thương hiệu (1.6.0), nhà cung cấp AI Mistral/Cerebras (2.3.0). `TvRemote.kt` là mã chết còn sót. Không tệp nguồn nào bị xóa trong lịch sử git.
Chưa từng có: ReplayGain, điều chỉnh âm lượng trong app, nguồn URL/radio, nhập M3U/CUE, lời bài hát có đồng bộ thời gian.

## Bảng đối chiếu
Trạng thái: **Impl** = đã có và đã test (mã/Node) · **Impr** = có nhưng cần nâng cấp · **Miss** = chưa có · **Compat** = khả thi trên Tizen · **Limited** = nền tảng giới hạn · **Unsup** = không hỗ trợ · **Research** = cần nghiên cứu · **HW** = cần thử trên TV/loa thật · **Defer** = ngoài phạm vi đợt này.

### Phát nhạc & điều khiển loa
| Android feature | Samsung implementation | Required upgrade | Tizen capability | Status | Evidence |
|---|---|---|---|---|---|
| Quy trình nạp UPnP: dừng→SetAVTransportURI→chờ TRANSITIONING→Play | `session.js`, `avtransport.js` | So khớp các quirk còn thiếu (xem dưới) | ✅ SOAP từ Node/`fetch` đã đo với JBL | Impl (JBL) | Android: UpnpAv.kt · Samsung: test/session, avtransport; PHASE5_STATUS |
| Thử lại lỗi 701/705 (bận) với chờ tăng dần | Không có (đã grep: không xử lý mã 701/705/714 trong `core/` và `service/`) | Thêm có giới hạn số lần, chỉ khi cần | ✅ | Miss | Android: UpnpAv.kt `load` |
| Lỗi 714 → thử lại qua proxy của TV + MIME rõ ràng; thử lại với metadata rỗng (Bravia) | Chưa có | Chỉ làm khi có loa gặp lỗi (hồ sơ tương thích theo dữ liệu) | ✅ | Miss / HW | Android: UpnpAv.kt (1.6.2, 0.8.6) |
| Chỉ coi STOPPED là hết bài khi vị trí cách cuối ≤10 s | `session.js` `endOfTrack()`: lastGoodPos ≥ độ dài − **4 s** | Cân nhắc ngưỡng (Android 10 s; ngưỡng cao có thể tự chuyển bài nhầm, ngưỡng thấp có thể coi cuối bài là lỗi) — cần thử trên loa | ✅ | Impl (cần so ngưỡng) | Android: UpnpAv.kt l.349 · Samsung: session.js |
| Phát hiện bộ điều khiển khác chiếm loa (URL lạ 3 lần) | Có logic "adopt" khi loa tự phát; chưa có phát hiện chiếm quyền | Thêm trạng thái "loa đang do thiết bị khác điều khiển" | ✅ | Miss | Android: UpnpAv.kt `foreign` |
| Tìm lại loa theo UDN khi IP/cổng đổi | `ssdpnode.js` `rediscover`, `session.js` | — | ✅ đã đo (39357→36057) | Impl; **HW cho bản 1.0.0** còn nợ | KNOWN_LIMITATIONS, CHECKPOINT §2 |
| Gapless (`SetNextAVTransportURI`) | Không | Thử với JBL; nếu loa không hỗ trợ thì nhận biết và quay về phát tuần tự | 🔎 phụ thuộc loa | Research / HW | Android: UpnpAv.kt `arm` (chưa xác minh thiết bị) |
| Previous/Next/Repeat/Shuffle (Off/One/All, xáo giữ bài hiện tại ở đầu) | `queue.js` + session | — | ✅ | Impl (unit); **HW nợ** | Android: PlayLogic.java · test/queue |
| Hàng đợi lưu lại, khôi phục ở trạng thái tạm dừng | **Mới**: snapshot/restore + `g2p.queue.v1` (không CRC) | Thêm CRC + ghi nguyên tử; lưu cả hàng đợi khi service sống | ✅ | Impr | Android: QueueStore.java · test/queue mới |
| Quản lý hàng đợi: xóa, di chuyển, phát kế, xóa trên/dưới | Chỉ `add`/`remove` ở `queue.js` | Thêm move/playNext/clear, giao diện | ✅ | Miss | Android: QueueOps.java |
| Seek | Có (đã đo 20 s→21–22 s) | — | ✅ | Impl (HW ✅) | TEST_REPORT |
| Đọc âm lượng loa (RenderingControl) + chỉnh/tắt tiếng | Có (HW bản cũ; bản 1.0.0 chỉ unit) | Kiểm HW | ✅ | Impl / **HW nợ** | CHECKPOINT §2 |
| Giám sát đệm/băng thông/độ trễ | `status`, log service | Chỉ đưa vào Chẩn đoán | ✅ | Impr | Android: RemoteHealth |
| Phím media remote | Có (Play/Pause/Stop/Tua) | Thêm Next/Prev nếu remote có | ✅ | Impl | Android: MainActivity.kt |
| Dịch vụ nền, khóa CPU/Wi-Fi | Service Tizen sống khi giao diện ẩn; standby thật vẫn dừng | Không che giấu giới hạn | ⚠ | Limited (platform) | KNOWN_LIMITATIONS §Nền tảng |
| Âm thanh tự phát tiếp khi loa tắt/bật nguồn (lỗi Android 2.9.2) | Có chống "STOPPED giữa bài ≠ hết bài" | — | ✅ | Impl | Android: 2.9.2 · Samsung: session.js |
| Home làm loa reset luồng — Android **chưa tìm ra nguyên nhân** | Có cơ chế phục hồi 4–6 s | Ghi nhật ký chuyển trạng thái khi ẩn app | ✅ | Impl (workaround) | README Android 2.8.8; KNOWN_LIMITATIONS |

### Máy chủ HTTP & khám phá loa
| Android feature | Samsung implementation | Required upgrade | Tizen capability | Status | Evidence |
|---|---|---|---|---|---|
| Máy chủ gửi byte gốc, Range/HEAD, header DLNA | `mediaserver.js` `/m/<token>` | — | ✅ | Impl (SHA-256 đã kiểm) | Android: StreamServer.kt · Samsung: test/service |
| id bài đoán được, không xác thực (lỗ hổng Android) | Token ngẫu nhiên 12 byte, hết hạn 6 giờ, chỉ LAN | Giữ; cân nhắc bổ sung giới hạn kết nối | ✅ | Impl | Android audit · SECURITY.md |
| Cấp ảnh bìa cho loa (`upnp:albumArtURI`) | Không | Thêm URL bìa vào DIDL | ✅ | Miss | Android: StreamServer `/a/` |
| Khám phá SSDP: multicast + **quét unicast /24** (JBL không trả multicast) | `ssdpnode.js`, `workers/net.js` | Đối chiếu việc quét unicast toàn /24 và mức song song | ✅ UDP qua SocketsManager/Node dgram | Impl / Impr | Android: Renderers.kt `sweepOn` (xác minh thiết bị thật) |
| Nhớ loa đã thấy, giữ qua nhiều lần không thấy | `registry.js` (MISS_LIMIT=3) | Android giữ 8; cân nhắc | ✅ | Impl | Android: Renderers.kt |
| Phân tích mô tả thiết bị tách riêng hãng/model | `upnp.js` | Kiểm độ chịu lỗi | ✅ | Impl | Android: Renderers.kt `describe` |
| Dòng chẩn đoán số phản hồi theo multicast/unicast | Một phần | Đưa vào Chẩn đoán loa | ✅ | Impr | Android: `lastNote` |
| Danh mục thiết bị 91 loa/197 cấu hình + bộ khớp (VID/hãng/model) | Không; chỉ `COMPAT_JBL_L75ms.md` | Hồ sơ tương thích dạng **dữ liệu**; nội dung Android chưa được xác minh độc lập — không chép nguyên | ✅ | Miss / Research | Android: device_catalog.tsv, DeviceCatalog.java |
| Hồ sơ thiết bị của người dùng, nguồn xác minh × độ tin cậy | `registry.js` có `verification` 6 mức | Tách "nguồn" khỏi "độ tin cậy" | ✅ | Impl / Impr | Android: DeviceVerification.java |
| Google Cast | Không | — | ⛔ không có API Cast trên Tizen web | Unsup | Android: CastClient.kt |

### Thư viện, siêu dữ liệu, tìm kiếm
| Android feature | Samsung implementation | Required upgrade | Tizen capability | Status | Evidence |
|---|---|---|---|---|---|
| Đọc thẻ FLAC (STREAMINFO, Vorbis, ảnh) | `tags.js` | — | ✅ | Impl | Android: FlacPcm.java `readMeta` · test/tags |
| MP3/ID3, DSF | `tags.js` (ID3v2, DSF) | — | ✅ | Impl | test/tags |
| M4A/AAC/OGG/Opus/DFF: thẻ | Không (Android dùng MediaMetadataRetriever, **không có bộ phân tích để chép**) | Viết bộ phân tích MP4/Ogg/DFF; nghe thử loa | ✅ đọc byte | Miss / HW | Android: Library.kt `readMeta` |
| Các định dạng nhận dạng | Scanner nhận mp3 flac wav dsf m4a aac ogg opus wma (nhưng chỉ đọc thẻ mp3/flac/dsf/wav) | Thêm dff; thông tin cho phần còn lại đến khi có bộ phân tích | ✅ | Impr | Android: Models.kt `AUDIO_EXTS` |
| Thẻ mở rộng (năm, đĩa, album artist, composer) | năm, đĩa, album artist; chưa composer | Thêm composer | ✅ | Impr | Android: Models.kt |
| Quét tăng dần theo size+mtime | Có: `scanner.js` bỏ qua tệp không đổi (size+mtime) | Thêm phiên bản lược đồ thẻ để đọc lại khi bộ phân tích đổi | ✅ | Impl | Android: Library.kt |
| **An toàn quét**: không thu nhỏ thư viện khi ổ vắng/lỗi; khóa theo nguồn; kết quả Complete/Partial/Cancelled/Failed | Có `removeMissing`; cần xem điều kiện ổ rút | Áp dụng logic ScanMerge/ScanPolicy | ✅ | Impr (ưu tiên cao) | Android: ScanMerge/ScanPolicy.java (unit) |
| Tìm lại tệp đã đổi tên/di chuyển, giữ yêu thích/playlist | `renameSource` (đổi ổ), chưa theo tệp | Thêm khóa (size, độ dài, tiêu đề…) | ✅ | Miss | Android: Library.kt `relink` |
| Lưu chỉ mục: tệp JSON theo nguồn, `.bak`, đọc từng bản ghi | `localStorage` một khối ≈4,5 MB | Đổi cơ chế lưu (đo trước) | 🔎 | Impr (rủi ro dung lượng) | Android: Library.kt · KNOWN_LIMITATIONS |
| Lưu an toàn: trạng thái ABSENT/OK/RECOVERED/CORRUPT, không ghi đè bản hỏng | Không (chỉ try/catch) | Áp dụng SafeJsonStore | ✅ | Miss | Android: SafeJsonStore.java (unit) |
| Sắp xếp tự nhiên (đĩa→số bài→tên) | `sort()` trong `library.js` | So hành vi | ✅ | Impr | Android: TrackOrder.java |
| Tìm không dấu, AND theo từ, điểm số | Có, không dấu (`norm`) | Thêm chấm điểm (đầu tiêu đề > đầu từ > chứa), debounce, tối đa 500 | ✅ | Impr | Android: SearchIndex.java · test/library |
| Tab: Thư mục, Album, Nghệ sĩ, Album Artist, Năm, Thể loại, Bài, Gần đây, Lịch sử, Playlist, Yêu thích, Thói quen | Bài, Nghệ sĩ, Album, Thể loại, Yêu thích, Gần đây, Danh sách, Tìm | Thêm Thư mục, Album Artist, Mới thêm, Lịch sử | ✅ | Impr | Android: Library.kt |
| Thư mục dạng ô có bìa | Không | UI Phase 4 | ✅ | Miss | Android: FolderBrowser.kt |
| Ẩn/hiện, sắp xếp nguồn | Không | Phase 7 | ✅ | Miss | Android: BurnIn.kt `SourceVisibility` |
| Yêu thích, Gần đây (giới hạn), Lịch sử 2000 mục | Yêu thích, Gần đây | Thêm lịch sử có số lần/ lần cuối/ thời lượng | ✅ | Impr | Android: HistoryLog.java, Usage.kt |
| Playlist: tạo, đổi tên, thêm/xóa/sắp xếp, nhân bản | Tạo/thêm/xóa; đổi tên bằng bộ tên có sẵn | Đổi tên có dấu, sắp xếp, nhân bản | ✅ | Impr | Android: PlaylistOps.java |
| Sửa thẻ hiển thị (không ghi vào tệp), hoàn tác | Không | Tùy chọn, ưu tiên thấp | ✅ | Miss | Android: TagFix |
| Phát hiện trùng lặp | Không | Ưu tiên thấp | ✅ | Miss | Android: `duplicateGroups` |
| Tra thể loại thư mục qua Deezer (gửi tên thư mục ra Internet, không có công tắc) | Không | **Không làm** (riêng tư) | — | Unsup (cố ý) | Android audit |

### Ảnh bìa & lời bài hát
| Android feature | Samsung implementation | Required upgrade | Tizen capability | Status | Evidence |
|---|---|---|---|---|---|
| Thứ tự bìa: người dùng chọn → DLNA → nhúng → `cover/folder/front.jpg` | **Mới**: bìa nhúng qua `/api/cover`, hiển thị ở Đang phát | Bìa thư mục, bộ nhớ đệm, thu nhỏ, lưới thư viện | ✅ đọc tệp; 🔎 RAM với hàng trăm bìa | Impr | Android: Probe.kt `Covers` (LRU 40 MB, 720 px) · test/service mới |
| Tải bìa web tự động | — | Không (Android cũng đã gỡ; cần người dùng cho phép) | — | Unsup | Android 3.0.7 |
| Chọn bìa có người dùng xác nhận (Deezer/MusicBrainz/iTunes) | Không | Tùy chọn sau, cần đồng ý | 🔎 | Research | Android: AiCover.kt |
| Lời bài hát: `.lrc/.txt`, ID3 USLT, FLAC LYRICS; **chỉ không đồng bộ** | Không | Làm đọc tệp; đồng bộ thời gian là mới so với Android | ✅ | Miss | Android: AiStore.kt `Lyrics` |

### Nguồn nhạc
| Android feature | Samsung implementation | Required upgrade | Tizen capability | Status | Evidence |
|---|---|---|---|---|---|
| USB/bộ nhớ trong | USB ✅ (bộ nhớ trong chưa kiểm) | Kiểm bộ nhớ trong | ✅ Node `fs` | Impl / HW | KNOWN_LIMITATIONS |
| Duyệt DLNA/UPnP MediaServer (ContentDirectory Browse, DIDL, giới hạn thu thập) | Không | Làm trước SMB; dùng lõi SOAP/XML có sẵn | ✅ khả thi (service Node) | Miss / Research | Android: Upnp.kt (WiiM; chưa kiểm thiết bị) |
| WebDAV (PROPFIND + Range, Basic auth) | Không | Làm sau DLNA | ✅ Node `http` | Miss / Research | Android: Remote.kt |
| SMB (smbj) | Không | Node 12 không có thư viện SMB → có thể ⛔ | 🔎 | Research (có thể Unsup) | Android: Remote.kt |
| Google Drive (OAuth qua điện thoại) / OneDrive (device-code) | Không | Device-code là HTTP thuần; kiểm quyền mạng ra Internet; ưu tiên thấp | 🔎 | Research | Android: Cloud.kt |
| Nguồn URL / radio / M3U / CUE | Không (Android cũng chưa có) | Nghiên cứu: loa có hỗ trợ ICY/luồng | 🔎 | Research / HW | — |
| Mật khẩu nguồn mã hóa (Keystore) | Không | Cần kho bí mật riêng Tizen | 🔎 | Research | Android: SecretBox.kt |

### Thông tin âm thanh & giao diện
| Android feature | Samsung implementation | Required upgrade | Tizen capability | Status | Evidence |
|---|---|---|---|---|---|
| Hiển thị thông số tệp (bit, tần số, kênh, kbps) | Lưu trong chỉ mục (`sr`, `bits`, `ch`, `kbps`), chưa có màn Details | Màn Details chỉ gồm thông số có bằng chứng từ tệp | ✅ | Impr | Android: Probe.kt |
| FLAC CRC-16, báo khung hỏng | Không | Có thể làm kiểm toàn vẹn trong Node (tùy chọn; không phải bit-perfect) | ✅ | Research | Android: FlacPcm.java |
| Thói quen nghe (hôm nay, 7 ngày, nghe nhiều/chưa nghe) | Không | Phase 9, dữ liệu cục bộ, xóa được | ✅ | Miss | Android: Usage.kt |
| Chủ đề (6 bảng màu + nhôm + sci-fi + kính), bố cục Đang phát | 1 chủ đề | **Không sao chép**; KutitPlay có hệ thiết kế riêng, 1 chủ đề tốt | — | Defer / riêng | Android: Themes.kt |
| Chống lưu ảnh OLED (dịch, giảm sáng, màn hình chờ) | **Mới** `oled.js` | HW | ✅ | Impl (test Node) / HW | Android: BurnIn.kt · test/oled |
| Tiếng Việt/English | Chỉ Việt, chuỗi nằm trong mã | Tách chuỗi (bảng + khóa) | ✅ | Miss | Android: Lang.kt |
| Quy mô FHD/4K | Cứng 1920×1080 | Đơn vị tương đối; **chưa đo** 4K thực | 🔎 | Impr | Android: DisplayPrefs |
| Bài học điều hướng D-pad (focus trong Dialog, mũi tên cuộn khi không có đích focus) | `Focus` riêng | Đưa vào kiểm thử điều hướng | ✅ | Impr | Android 3.0.1–3.0.3 |
| Kênh trang chủ TV (Yêu thích/Gần đây) | Không | Smart Hub Preview chưa kiểm | 🔎 | Research | Android: TvHome.kt |
| Phổ tần (spectrogram), VU, waveform | Không | Loa nhận byte gốc, TV không có mẫu PCM → **không hiển thị giả** | ⛔ | Unsup (trừ khi có nguồn dữ liệu thật) | Android: Spectrogram.kt |

### Cập nhật, chẩn đoán, tính năng AI/khác
| Android feature | Samsung implementation | Required upgrade | Tizen capability | Status | Evidence |
|---|---|---|---|---|---|
| Kiểm tra bản mới trên GitHub Releases (so sánh số phiên bản chịu lỗi tag) | Không | Kiểm tra + tải + SHA-256 + hướng dẫn cài; **không giả định tự cài được** | ⚠ | Research / Limited | Android: Updater.kt, Versions.java |
| Nhật ký: vòng đệm, tệp xoay vòng, che mật khẩu/URL query, xem qua LAN | Service có `logbuf` + `/api/log` | Giao diện xem/xóa, che thông tin nhạy cảm, nhãn theo phân hệ | ✅ | Impr | Android: AppLog.kt |
| Nhận diện nhạc qua micro (AudD) | Không | Không (TV thường không có micro; cần khóa API) | ⛔ | Unsup | Android: MusicId.kt |
| Nhập khóa từ điện thoại bằng QR | Không | Mâu thuẫn mục tiêu "không phụ thuộc điện thoại" | — | Unsup (cố ý) | Android: AiPhoneLink |
| Lệnh giọng nói | Không | — | 🔎 | Research (thấp) | Android: Voice.kt |
| AI: tìm ngôn ngữ tự nhiên, danh sách gợi ý, DJ tự nối, dọn thư viện, thông tin bài | Không | Tùy chọn, opt-in, tự mang khóa, không tải thư viện lên; Phase 9 sau cùng | ✅ (HTTP) | Research / Defer | Android: AiTasks.kt |
| Thời tiết/âm lịch theo vị trí IP (gửi IP, không có chấp thuận) | Không | **Không làm** bản gửi IP | — | Unsup (cố ý) | Android audit |

### Ngoài phạm vi đợt này (Deferred — Not in current scope)
EQ 10 băng/cân bằng/preamp, ReplayGain, trạng thái/xác minh bit-perfect, DSD→PCM, DoP, FIR, chọn đầu ra âm thanh Android: **không có mã, giao diện hay chỗ giữ chỗ**.

## Việc rút ra cho kế hoạch
1. Ưu tiên trích **logic** đã có test của Android: SafeJsonStore, ScanMerge/ScanPolicy, SearchIndex, TrackOrder, QueueStore (CRC + ghi nguyên tử), Versions — đều thuần tính toán, chuyển sang JS được.
2. Hạng mục độ tin cậy mới cho phase Speakers: phát hiện bộ điều khiển khác chiếm loa, thử lại 701/705, hồ sơ tương thích dạng dữ liệu (714/metadata rỗng) — **chỉ thêm khi có loa thật gặp lỗi**, để không đụng đường phát đã đo.
3. Danh mục thiết bị Android (91 loa) và mọi "đã hỗ trợ" của họ **chưa có bằng chứng thiết bị thật**; không nhập vào KutitPlay như dữ kiện.
4. Những điều Android làm mà KutitPlay cố ý không làm: gửi tên thư mục/IP ra Internet, trust-all TLS, id bài đoán được.

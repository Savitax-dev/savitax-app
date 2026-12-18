# Savitax — Hệ thống nội bộ

Web app quản lý nội bộ cho công ty dịch vụ kế toán/thuế Savitax: quản lý khách hàng, checklist
công việc hàng tháng/quý, công nợ dịch vụ, KPI nhân viên/phòng ban, phân quyền theo vai trò.

- **Production**: https://app.savitax.vn (deploy qua Vercel, region Singapore `sin1`)
- **Repo**: https://github.com/Savitax-dev/savitax-app (nhánh `main`, push là tự deploy)
- **Database**: Supabase (Postgres + Auth + Storage), project ref `ykorxlkgsmzskdybebzg`

## Stack & quy ước code

- Next.js 16 App Router, React 19, JS thuần (không TypeScript), Tailwind.
- **Mọi đọc/ghi dữ liệu nhạy cảm đi qua API route** (`app/api/admin/**/route.js`) dùng
  `SUPABASE_SERVICE_ROLE_KEY` (bỏ qua RLS). Browser chỉ dùng `lib/supabase.js` (anon key) để
  check session đăng nhập — KHÔNG dùng anon key để đọc/ghi nghiệp vụ trực tiếp (dễ vướng RLS
  hỏng/đệ quy đã từng gặp).
- ⛔ **Trình duyệt KHÔNG được `supabase.from(...)` / `.rpc(...)` bất kỳ bảng nào** (báo cáo bảo mật 07/12/2026: policy
  "đã đăng nhập là được" + đăng ký công khai → người lạ tự đăng ký đọc/ghi mọi bảng, tự chèn `staff` role admin). `sql/67`
  thu hồi MỌI quyền của `anon` / `authenticated` trên schema public — gọi thẳng là lỗi ngay. Hồ sơ của mình (`layMe().hoSo`)
  và danh sách phòng (`layDanhSachPhong`) lấy từ `/api/admin/khoi-dong`; dữ liệu khác thêm route API có kiểm quyền. Bảng mới:
  KHÔNG grant cho anon/authenticated, không tạo policy. Không bao giờ đọc vai trò từ `user_metadata`. `proxy.js` chặn mọi
  trang (trừ /login) khi chưa có phiên; header bảo mật + CSP ở `next.config.mjs` (dịch vụ ngoài mới mà trình duyệt gọi
  thẳng phải thêm vào `connect-src`). Bộ kiểm: `node --env-file=.env.local scripts/test-khoa-rls.mjs [--url …]`
  (có mục nhân viên thật đã bật 2 lớp, phiên aal1 + aal2; đăng nhập tài khoản thử bằng liên kết service role, không qua mật khẩu).
  **Route đọc / ghi theo MỘT công ty phải kiểm phạm vi**, đăng nhập thôi là chưa đủ (báo cáo kiểm thử 09/12/2026: nhân viên chưa có
  công ty đọc được danh sách KH, tệp đính kèm, lịch sử thu, hợp đồng… của mọi công ty; xoá được tệp; tích checklist công ty khác).
  Một luật `lib/phamViCongTy.js`: `chanXemCongTy` / `coTheXemCongTy` (một công ty), `locCongTyDuocXem` (danh sách), `chanXemCtyHoacHcns`
  (route nhận cả hồ sơ HCNS), `tapCongTyDuocXem`, `xemToanBoPhong` — quản trị + vai trò chính có `view_all_rooms`/`manage_clients` thấy hết;
  còn lại: công ty mình chính/phụ, TP / quản lý thêm phòng mình LÀM TRƯỞNG (+ phòng đặc thù), nhóm `view_hcns` thêm công ty có HCNS.
  **Đồng nghiệp cùng phòng KHÔNG xem công ty của nhau** (anh chốt 09/12/2026, lần 2) — làm thay thì gán nhân viên phụ; trang Phòng
  (`/api/admin/room`) với nhân viên thường chỉ trả công ty của chính họ, không tiền đồng nghiệp, không khối dòng tiền; `debtScope` bỏ
  nhánh "cùng phòng". **Đối soát NH** (`bank-transactions`): nhân viên thường chỉ thấy / thao tác giao dịch CHƯA GHÉP + của công ty mình,
  chọn tay chỉ công ty mình, hồ sơ HCNS Thời điểm chỉ nhóm HCNS. **Link tệp đính kèm** tạo lúc bấm (`client-files?path=`), sống 5 phút.
  Mật khẩu khách dùng `credentialScope`, ghi công nợ `debtScope`. Không tin trạng thái trình duyệt gửi khi ghi (task-toggle đọc
  trạng thái thật, người tích = người đăng nhập). Bộ kiểm: `test-pham-vi-cong-ty [--url …]` (57 bài, phòng + 2 nhân viên + giao dịch tạm).
  **CAPTCHA đăng nhập** (Cloudflare Turnstile, `components/MaChongMay.js`): mọi `signInWithPassword` trên trình duyệt phải gửi
  `captchaToken` + gọi `lamMoi()` sau mỗi lượt (mã dùng một lần). Site key ở env `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (Vercel; không có
  thì không hiện ô — bản clone không có khoá vẫn chạy), secret key CHỈ ở Supabase Auth → Attack Protection. Thứ tự bật: deploy mã có ô
  CAPTCHA trước, rồi mới bật Captcha trên Supabase — ngược lại là cả công ty không đăng nhập được.
- **Quyền phía trình duyệt lấy từ `lib/khoiDong.js`** (`layMe`, `layQuyenLuong`; `loadPermissionData` dùng chung):
  MỘT yêu cầu `/api/admin/khoi-dong` (me + vai trò + bảng quyền + quyền lương), nhớ 5 phút trong phiên. Trang mới
  đừng tự `fetch('/api/admin/me')` / `/roles` / `/role-permissions` (23/10/2026: mỗi trang 4–5 lần kiểm đăng nhập,
  localhost chậm thấy rõ). Sửa phân quyền / đăng nhập / đăng xuất phải gọi `clearPermissionCache()` (xoá luôn bộ nhớ này).
- Phân quyền: bảng `roles`/`permissions`/`role_permissions`, helper `lib/permissions.js`
  (`hasPermission(role, key)`). Vai trò `admin` có `is_system=true` → luôn full quyền, không cần
  gán permission riêng. Trang admin mới phải gọi `hasPermission` để gate, không hard-code role.
- KPI (xem `/api/admin/kpi-overview`, `/api/admin/room`): **%-công việc** = % của 1 công ty →
  trung bình cộng theo nhân viên (mỗi công ty tính ngang nhau) → trung bình cộng theo phòng.
  **%-công nợ** (đổi 2026-08-24, khác công việc) = TỔNG tiền đã thu / TỔNG phí phải thu **gộp
  tất cả công ty** của 1 nhân viên (không phải trung bình cộng % từng công ty — công ty phí lớn
  ảnh hưởng đúng theo tỉ trọng tiền) → sau đó mới trung bình cộng theo nhân viên lên mức phòng
  (bước phòng→cty vẫn trung bình cộng như %-công việc, không đổi). Không tính điểm KPI gộp (%
  công việc + % công nợ) — đã bỏ theo yêu cầu, chỉ hiển thị 2 chỉ số riêng.
  - **Một hàm duy nhất** `lib/kpiTongQuan.js` (`tinhKpiToanCty`) — Báo cáo KPI, Trang chủ và phân hệ
    Tiền lương đều gọi hàm này; trang Phòng (`/api/admin/room`) tự tính nhưng phải giữ cùng quy tắc.
  - **Tab "Doanh số nhân sự"** (Báo cáo KPI, anh duyệt 06/12/2026, spec `docs/spec/bao-cao-doanh-so-nhan-su.md`): doanh số
    từng người theo tháng (gồm VAT / chưa VAT) so với `doanh_thu_toi_thieu` của hồ sơ lương → thiếu / vượt + gợi ý "≈ N công ty".
    Số = ĐÚNG doanh thu bảng lương: `docDuLieuDoanhThu` (đọc một lần) + `tinhDoanhThuThang` (thuần) ở `lib/luong/bangLuong.js`,
    `doanhThuTheoNhanVien` chỉ là vỏ của hai hàm này. Route `api/admin/doanh-so-nhan-su`: admin / view_payroll mọi phòng nghiệp vụ
    (bỏ remote), TP phòng mình (`roomsWithRole`); KHÔNG trả lương / cấp bậc / thưởng. Bộ kiểm KHOÁ: `test-doanh-so-nhan-su --that`.
  - **Trung bình phòng BỎ QUA người không có gì để chấm** (anh duyệt 17/10/2026): không có công ty
    nào trong tháng (tài khoản dùng chung "TP …", chưa nhận công ty) thì không vào trung bình cả hai
    chỉ số; chỉ ôm công ty "chỉ Dịch vụ khác" thì bỏ khỏi %-công việc nhưng VẪN tính %-công nợ (loại
    này thu phí hằng tháng). Riêng người đó vẫn hiện 0% ở danh sách nhân viên.
  - **Hạn công việc theo GIỜ VIỆT NAM** (`lib/deadline.js`): `effectiveDeadlineDate` trả 0h ngày hạn
    giờ VN bất kể máy chạy ở múi giờ nào — Vercel chạy giờ quốc tế, trước 17/10/2026 việc tích từ 0h
    tới 7h sáng hôm sau vẫn bị tính đúng hạn. Lấy ngày/tháng của kết quả dùng `ngayVN()`, đừng
    `getDate()`. Phòng HCNS dùng đúng luật này (tích trong ngày hạn = đúng hạn).
- **Lật trang PHẢI `.order('id')`** — PostgREST cắt im lặng ở 1000 dòng, và lật trang không sắp thứ tự
  thì trang sau lặp / sót dòng (17/10/2026: %-KPI tháng 8 mỗi lần tính ra một số). Có order theo cột
  khác thì thêm `.order('id')` làm khoá phụ. Soát: chạy cùng hàm 2–3 lần trên tháng nhiều dữ liệu,
  kết quả phải giống hệt.
- **Xuất Excel dùng exceljs qua `lib/excelDep.js`** (`soExcelMoi` → `themSheetMang(wb, ten, mảngHàng,
  {doRong, cotTien, cotPhanTram})` → `taiVeExcel`): tự tô tiêu đề, hàng tên cột, dòng tổng, kẻ khung,
  cố định tiêu đề. KHÔNG dùng SheetJS (`xlsx`) để XUẤT nữa — anh chê xấu; SheetJS còn bỏ mất ô công
  thức nếu không kèm giá trị. Trang mới có nút Excel thì dùng helper này cho đồng bộ.
- Công nợ: `service_fees.type` phân biệt `ketoan` (phí dịch vụ kế toán chính), `khach` (dịch vụ
  khác), `no_ton` (tiền thu hồi nợ tồn cũ), `fee_plan` (lịch sử thay đổi mức phí, không phải
  tiền đã thu).
- **Thu qua "Nợ tồn cũ" KHÔNG quay lại tháng gốc**: tháng quá hạn thì phần chưa thu chuyển thành
  nợ tồn (`debt_rollovers` + `clients.other_debt`), thu ở tab "Nợ tồn cũ" tạo dòng `no_ton` ở
  THÁNG THU chứ không tạo `ketoan` cho tháng gốc. Vì vậy mọi chỗ hiển thị "còn phải thu" của một
  tháng ĐÃ có dòng `debt_rollovers` phải lấy theo `remaining_amount`, KHÔNG lấy "phí trừ đã thu"
  — nếu không sẽ báo nợ oan khoản khách đã trả (đã gây ghi thu trùng thật). Bất biến khi audit:
  `SUM(debt_rollovers.remaining_amount)` của 1 công ty không được lớn hơn `clients.other_debt`.
- **Chuyển nợ tồn từ NGÀY 01, ghi vào kỳ tới hết NGÀY 10** (anh chốt 05/11/2026): hết tháng M là phần chưa thu (kế toán
  + HCNS) chuyển nợ tồn (`isPastRolloverDeadline`), nhưng tới hết ngày 10 tháng M+1 vẫn ghi thu VÀO KỲ M (vẫn tính
  %-công nợ kỳ M); gia hạn N tháng (chỉ phí kế toán) thì cả hai mốc lùi N tháng. Trong khoảng đó một khoản nằm ở HAI nơi,
  nên mọi chỗ ghi thu đi qua `lib/debtRollover.js`: ghi vào ô kỳ → `dieuChinhNoTonKy` (trừ CẢ `rolled_amount` lẫn
  `remaining_amount` — dòng tiền suy điểm xuất phát bằng Σ rolled); thu ở tab Nợ tồn cũ / dòng nợ tồn Đối soát NH →
  `phanBoThuNoTon`: kỳ cũ nhất trước (dòng chốt quá hạn → nợ nhập tay → kỳ còn trong hạn, cùng kỳ kế toán trước HCNS),
  phần rơi vào kỳ còn trong hạn GHI VÀO KỲ (`ghiVaoKyTrongHan`), không ghi `no_ton`. Khách trả kỳ nào ghi kỳ đó: Đối soát
  NH coi kỳ còn trong hạn là CHƯA chuyển (`bankMatch` xét `isPastEditDeadline`). Luật "còn nợ tồn thì…" (trả gộp, gợi ý
  gộp, TỰ GHI ngân hàng) dùng nợ tồn THẬT = `noTonThat` (bỏ phần kỳ còn trong hạn). Bộ kiểm: `test-no-ton-tu-ngay-1`.
- **Trả gộp nhiều kỳ** (`periods` ở `save-debt`): CHỈ cho phép khi công ty `other_debt = 0`. Còn
  nợ tồn thì ghi đúng phí kỳ, phần dư tự trừ vào nợ tồn qua `save-old-debt` (dư hơn nợ tồn thì
  báo cho nhân viên tự quyết, không tự ghi). Khi gộp, `suggestPeriods` ưu tiên các THÁNG SAU
  (gộp ở T9 → T9+T10). Áp cho cả phí kế toán lẫn phí HCNS. Xem `lib/feeCap.js`.
- **Công ty đặc thù về công nợ** (anh chốt 01/11/2026, `sql/45`, MỘT chỗ luật `lib/ctyDacThu.js`, admin đặt ở khung
  "⚙️ Công nợ đặc thù" trong thẻ công ty — route `/api/admin/clients/dac-thu`, ghi `client_change_log`):
  - `clients.khong_vat`: thu phí KHÔNG VAT → doanh thu tính lương, hoa hồng giới thiệu, thưởng DVK KHÔNG chia 1,08; ĐNTT
    không có dòng VAT. %-thu hồi công nợ không đổi (tử và mẫu cùng gốc).
  - `clients.gia_han_thu_thang` (N, + lý do): hạn sửa công nợ + hạn chuyển nợ tồn của kỳ M lùi sang ngày 10 tháng M+1+N
    (`isPastEditDeadline` / `isPastRolloverDeadline` nhận thêm N); kỳ còn gia hạn mà CHƯA THU ĐỦ thì tạm KHÔNG tính
    %-công nợ (bỏ cả tử lẫn mẫu) ở CẢ 4 nơi: `kpiTongQuan`, `room`, `my-room` (cờ `feeCounted`/`tamBoQuaNo`), `debt-overview`.
    Chỉ phí kế toán (HCNS chưa áp). Khối dòng tiền 5 thẻ KHÔNG đổi. Đọc cột bằng truy vấn RIÊNG (`docCtyDacThu`) — thiếu
    cột thì coi như không công ty nào. Bộ kiểm: `node scripts/test-cty-dac-thu.mjs`.
- Nhân viên chính/phụ: `clients.assigned_to` = nhân viên chính (toàn quyền, doanh thu tính cho
  họ + phòng họ). `client_secondary_staff` = nhân viên phụ (chỉ theo dõi, KHÔNG cộng doanh thu).
- Checklist mẫu (`task_definitions`) theo `report_type` (`monthly`/`quarterly`) + `month` cố
  định — đã bỏ logic "chỉ hiện task quý vào tháng cuối quý", mỗi tháng có bộ task riêng. Đổi
  checklist mẫu tự áp dụng cho mọi công ty cùng `report_type`, không cần đụng dữ liệu công ty.
- Soft-delete cho `task_definitions` (`is_active=false`) khi seed lại — KHÔNG hard-delete vì
  `task_records` cũ tham chiếu tới, xóa cứng sẽ vi phạm foreign key.
- **Tick thì ai cũng tick, BỎ TICK thì không**: bỏ tick xoá mất dấu "hoàn thành đúng hạn" gốc mà
  KPI chấm theo. Cần quyền `uncheck_task` (bật/tắt ở Vai trò & phân quyền, `sql/23`, cố ý KHÔNG gán
  sẵn cho vai trò nào) **và** đúng phạm vi công ty — `lib/checklistScope.js`: nhân viên chỉ công ty
  mình phụ trách chính/phụ, trưởng phòng chỉ trong phòng mình, "không đụng lẫn nhau" (anh chốt
  01/10/2026). Nút sửa "trễ hạn → đúng hạn" vẫn CHỈ admin — đó là sửa thẳng số liệu KPI.
- **Việc "Gửi mail bộ báo cáo thuế …" KHOÁ TICK TAY** (anh chốt 14/12/2026, spec `docs/spec/khoa-tick-gui-mail.md`, luật thuần
  `lib/khoaTickMail.js`, công tắc `KHOA_TICK_MAIL`): app tự tick theo mail thật (`app/api/mail/incoming`); nhân viên bấm tick bị từ
  chối ở `task-toggle`. Quản trị / người làm TRƯỞNG đúng phòng của công ty (`canTickHoTroMail`) tick hỗ trợ, bắt buộc `lyDo` — lưu
  `task_records.note` = "Tick hỗ trợ: …" (cột có sẵn, không SQL), giờ hoàn thành = giờ bấm. 17 việc nhận theo TÊN (tháng + quý);
  CHƯA khoá "Gửi mail bộ báo cáo tài chính năm" (chưa có mail thật để kiểm) và "Gửi mail sổ sách". Không có `MAIL_WEBHOOK_SECRET`
  (bản clone, máy dev) thì không khoá. Đường ống mail hỏng → TP / quản trị tick hỗ trợ (anh chọn không tự mở khoá). Bộ kiểm:
  `test-khoa-tick-mail` (bảng ví dụ spec) + phần cuối `test-pham-vi-cong-ty --url …` (máy thử phải đặt `MAIL_WEBHOOK_SECRET` —
  cấu hình `thu-khoa-mail` trong `.claude/launch.json`).
- ⚠ Xét phòng của một công ty thì **suy từ nhân viên phụ trách** (`lib/clientRoom.js`), đừng đọc
  `clients.room_id` — cột đó 0/294 công ty có giá trị, tin vào nó là trưởng phòng mất quyền trên
  chính công ty phòng mình. `lib/debtScope.js` còn đọc thẳng cột này, là chỗ nên soát lại.
- File đính kèm công ty: Supabase Storage bucket `client-files`, key phải encode bằng
  base64url (không dùng `encodeURIComponent` thường — SDK tự decode lại trước khi validate nên
  ký tự tiếng Việt/khoảng trắng vẫn bị từ chối).
- Ngày hạn công việc (`deadline_day`) phải clamp về số ngày thực của tháng (VD ngày 30 ở tháng
  2 → ngày 28/29) và task chỉ "Quá hạn" sau khi qua HẾT ngày hạn (0h ngày kế), không phải ngay
  khi vừa tới ngày hạn.

## Khối dòng tiền công nợ (5 thẻ) — Phòng, Quản lý công nợ, Công nợ toàn công ty, Báo cáo KPI

Tồn đầu kỳ + phí phát sinh − đã thu (− đã xoá nợ) = còn phải thu chuyển kỳ sau, tách 3 loại thu: kế
toán · HCNS · dịch vụ khác. Dựng 2026-10-05/06. Lõi `lib/dongTienPhong.js`, hiển thị
`components/KhoiDongTien.js` — **một hàm tính, một component cho cả 4 trang**; trang KHÔNG tự cộng lại.

- ⚠ **Hai bất biến người dùng tự cộng trên màn hình và hỏi ngay khi lệch**: (1) cộng trừ trên thẻ phải
  khớp; (2) chuyển kỳ sau của T(n) = tồn đầu kỳ của T(n+1). Sửa gì ở đây cũng phải chạy đủ 4 bộ kiểm
  (chỉ đọc, dữ liệu thật): `test-dong-tien-phong` · `-nhan-vien` (cộng nhân viên = phòng) · `-toan-cty`
  · `-quy-nam` (quý nối đúng sang tháng kế).
- **Tồn đầu kỳ là SỐ DƯ CHẠY DẦN từng kỳ**, không đọc từ `debt_rollovers`: sổ chỉ chốt sau ngày 10 nên
  đọc sổ là hụt phần chưa thu của kỳ vừa qua. Điểm xuất phát suy ngược từ nợ đang có
  (`other_debt − Σ đã chốt + Σ đã thu nợ tồn`) vì nợ cũ nhập tay không có dòng chốt nào; chặn sàn 0
  cho TỪNG công ty.
- **Mốc bắt đầu chạy số dư = kỳ chốt sổ sớm nhất của CẢ PHÒNG**, ở mọi trang (kể cả khi tính cho một
  nhân viên / một công ty — truyền `lichSuTu`). Toàn công ty = `gopDongTien` CỘNG từng phòng, không tính
  gộp một lần. Sai mốc là cùng một công ty mà hai trang ra hai số.
- `clients.status` là trạng thái HÔM NAY — đừng dùng nó để quyết định phí của kỳ cũ. Bộ kiểm phải nạp
  dữ liệu GIỐNG route (lịch sử phí chỉ của công ty đang dùng dịch vụ), nạp rộng hơn là che mất lỗi.
- **HCNS** tính từ T9/2026 (`HCNS_TU`, kỳ tách phí HCNS khỏi phí kế toán). **Dịch vụ khác**
  (`other_services`, sql/24) đi theo từng tháng tới khi thu đủ, KHÔNG bao giờ chuyển vào nợ tồn.
- **Quý / Năm**: tham số `months`; số dư cuối kỳ chạy lần lượt từng tháng; tháng chưa tới không tính.
- **Ngưng dịch vụ** (sql/25): phải chọn THÁNG NGƯNG → `clients.service_end` (ngày 01 của tháng). Từ
  tháng đó không phí, không KPI; phí các tháng trước chưa thu vẫn là nợ, hiện ở khối "Đã ngưng dịch vụ
  — còn phải thu" (trang Phòng + Quản lý công nợ) để ghi thu. Công ty ngưng vẫn mở được hồ sơ Dịch vụ
  khác ở Danh sách công ty. Đặt tháng ngưng muộn hơn thực tế là đẻ nợ ảo cho các tháng giữa.
- **Xoá nợ** (`/api/admin/debt-writeoff`, bảng `debt_writeoffs`): chỉ role admin thật, chỉ công ty đã
  ngưng, bắt buộc lý do, chỉ phí kế toán. Xoá là giảm số dư nhưng KHÔNG phải tiền thu. Phải ghi luôn
  dòng chốt `remaining_amount = 0` cho kỳ chưa chốt sổ, không thì sau ngày 10 khoản vừa xoá mọc lại.
- **Báo cáo "Phí đã thu"** (`/api/admin/fee-collected`): chọn theo NGÀY ghi vào app; dòng tiền lấy các
  tháng mà khoảng ngày chạm tới, nên có HAI cột đã thu cố ý để riêng ("của kỳ" và "ghi trong khoảng
  ngày"). `service_fees` mỗi (công ty, kỳ, loại) chỉ một dòng luỹ kế và `created_at` bị đặt lại mỗi lần
  ghi — không có sổ từng lần thu.
- ⏳ Chưa xử lý: nợ HCNS đã chốt mà trả qua "Nợ tồn cũ" thì ghi `no_ton` chung túi với kế toán, nên
  phần trả đó đang trừ vào dòng KẾ TOÁN của thẻ (tổng đúng, chia dòng lệch).

## Module Đối soát ngân hàng (`/bank`)

- ⚠ **TẠM KHÓA GHI CÔNG NỢ TAY** (anh chốt 03/12/2026, công tắc `KHOA_GHI_TAY_CONG_NO` ở `lib/khoaGhiTay.js`): nhân viên / trưởng phòng
  KHÔNG ghi thu tay (phí kế toán + thu khác, nợ tồn cũ, HCNS, khoản thu Dịch vụ khác) — chỉ ghi qua /bank; quản trị vẫn ghi tay (tiền
  mặt, ngân hàng app chưa đọc). Máy chủ chặn ở `save-debt`, `save-old-debt`, `hcns/save-debt`, `other-services` (pay/delPay); giao
  diện ẩn ô nhập (ClientChecklist, DichVuKhac). Hồ sơ HCNS Thời điểm (`hcns/case-payments`) KHÔNG khóa. "Đã xử lý tay" ở /bank bắt
  buộc đã có công ty (ca Ngân Châu: đóng không gắn công ty → hoa hồng không biết tháng tiền về).

Tiền vào ngân hàng → tự nhận ra công ty + kỳ phí → người dùng bấm mới ghi công nợ. Dựng 2026-09-22,
SQL `sql/21_bank_transactions.sql`. **KHÔNG đưa vào bản clone** (ABS, NYD, Linh Phong): module rời như
HCNS/Kinh doanh — bỏ `sql/21`, `app/bank`, `app/api/bank`, `app/api/admin/bank-transactions`,
`lib/bank*.js`, `vps/`, mục menu trong `components/Sidebar.js` và `'bank_transactions'` trong danh sách
backup. Quyền không tồn tại thì mục menu tự ẩn, backup tự bỏ qua bảng thiếu.

- **TỰ GHI có điều kiện** (anh duyệt 01/11/2026, `lib/bankAuto.js`, công tắc `TU_GHI_CONG_NO`): chạy khi VPS đẩy giao
  dịch mới và khi mở trang /bank. CHỈ tự ghi lệnh "Sẵn sàng" nhận bằng MÃ KH / MST của công ty NỢ TỒN = 0đ, đề xuất không có
  dòng nợ tồn (dùng đúng `executePlan`, `posted_by` trống, `post_detail.tuDong`). Khoản "Đã khớp sổ" (nhân viên đã ghi tay —
  kể cả ghi tay vào Nợ tồn cũ đúng số tiền, −1..+7 ngày quanh lúc tiền về) thì TỰ KHOÁ (state `ignored`, ghi chú "Tự khớp
  sổ"). Còn lại (nợ tồn > 0, nhận theo tên, thiếu / thừa…) vẫn chờ người bấm.
- Trước 01/11/2026: không có gì tự ghi công nợ. VPS chỉ đẩy giao dịch vào bảng `bank_transactions` qua
  `/api/bank/incoming` (header `Authorization: Bearer $BANK_WEBHOOK_SECRET`, chống trùng bằng `ext_id`).
  Phân loại tính LẠI mỗi lần mở trang (không lưu) nên luôn khớp công nợ hiện tại; server tính lại đề
  xuất + so `planSignature` ngay trước khi ghi, lệch là từ chối, và `update ... eq('state','open')` làm
  chốt chống 2 người bấm cùng lúc.
- **Ghi tiền theo đúng luật đang có**: `lib/bankPost.js` CỘNG THÊM vào số đã thu của kỳ (khác nút ghi
  tay — nhập tổng mới), kỳ đã có `debt_rollovers`/quá hạn 10 ngày thì tiền vào nợ tồn (không ghi lại
  tháng gốc), trả gộp nhiều kỳ chỉ khi `other_debt = 0`.
- **Đọc nội dung chuyển khoản** (`lib/bankMatch.js`): mốc `TTPHIDICHVU`/`THANHTOANPHIDICHVU`… → mã KH
  hoặc MST đứng NGAY TRƯỚC mốc, kỳ đứng ngay sau (`T09`, `T9.2026`, `Q3`). Chỉ `ready` khi nhận bằng mã
  KH/MST + có kỳ + phí đáng tin + khớp đúng phần còn phải thu; nhận theo TÊN luôn là "Cần xem".
  Kiểm bằng `node --env-file=.env.local scripts/test-bank-match.mjs <mau.json>` (file mẫu để ngoài repo).
- **Quyền `bank_reconcile`** nằm nhóm "Công nợ", mặc định KHÔNG gán vai trò nào (Quản trị luôn có). Mục
  menu ở phân hệ Kế toán để tích thêm cho kế toán / trưởng phòng kế toán; người có quyền xem TOÀN BỘ
  giao dịch (không giới hạn theo phòng) — từ 09/12/2026 CHỈ người xem mọi công ty; nhân viên thường: chưa ghép + công ty mình để ghép lệnh chuyển khoản vào đúng công ty.
- **VPS** `vps/app_sync.py` chạy độc lập với `acb_zalo.py`/`tcb_zalo.py` (import hàm của chúng, file
  chống trùng riêng `app_posted.json`): lần chạy đầu của MỖI nguồn tự seed — đánh dấu giao dịch cũ,
  không gửi lên app. `--dry` xem trước, `--tcb` cho sao kê Techcombank.

## Module HCNS (`/hcns`)

Khách HCNS/BHXH: **Thời kỳ** (thu phí đều hằng tháng, gắn 1 công ty kế toán), **Thời kỳ – Phát
sinh** (việc thời điểm của chính công ty Thời kỳ, KHÔNG thu phí riêng), **Thời điểm** (hồ sơ theo
vụ việc, có phí). Vãng lai đã ẩn (2026-09-21), code server vẫn giữ. SQL `sql/06,07,10,11,12,17-21`.

- **`clients.uses_hcns` là NGUỒN ĐÚNG**: công ty bỏ tick bên kế toán thì Phòng HCNS coi như đã
  ngưng, kể cả khi `hcns_clients.is_active` còn true (từng lệch 9 công ty phí 0đ). Phí HCNS 0đ =
  "Miễn phí", vẫn ở tag Thời kỳ và vẫn làm checklist.
- **Hạn hoàn thành dịch vụ** (`lib/hcnsDue.js`) = ngày nhận + `hcns_service_templates.sla_days`,
  **bỏ chủ nhật**, ngày nhận tính là ngày 1; chốt vào `hcns_case_services.due_at` LÚC THÊM dịch vụ —
  đổi `sla_days` không kéo hạn hồ sơ cũ. Đổi `received_at` (chỉ admin) thì tính lại hạn.
  %-công việc Thời điểm chỉ tính việc tích trong hạn; thẻ "Hoàn thành đúng hạn" lấy mẫu số = đã
  xong + đang trễ (bỏ dịch vụ chưa tới hạn).
- **Công nợ hồ sơ Thời điểm**: `hcns_case_payments.paid_at` = ngày khách trả THẬT (ghi muộn khoản
  của tháng trước mà lấy ngày ghi sẽ thổi phồng "Tồn đầu kỳ" — ca DT. GROUP). Tiền "thu chung cho
  cả hồ sơ" được chia lần lượt vào từng dịch vụ, dịch vụ nhận trước trừ trước (`allocatePayments`).
- **Phân quyền**: `manage_hcns` sửa phí/ngưng/dùng lại DV HCNS ngay trong Phòng HCNS và ghi chú;
  `edit_hcns_case_info` sửa thông tin hồ sơ; `view_hcns_all_staff` (TP HCNS) + admin xoá dịch vụ;
  **chỉ admin** xoá hồ sơ, xoá ghi chú, sửa hạn/ngày nhận. Kế toán phụ trách công ty được đổi phí
  HCNS của công ty mình (PATCH `hcns/clients` chỉ gửi `hcns_fee`).
- Việc "Cập nhật số lượng nhân sự" (`requires_headcount`) bắt buộc nhập số người hoặc tick "Không
  thay đổi" → lưu `hcns_headcount`, dùng cho sheet Excel "Biến động nhân sự" (phí đề xuất = số
  người × `HCNS_PER_HEAD`).

## Module Phòng Kinh doanh (`/sales`)

Khách tiềm năng + báo giá SVT.MB03 + báo cáo, dựng 2026-09-11 (commit `78c529d`), tách rời như HCNS: SQL
`sql/13_sales_module.sql` + `sql/14_sales_room.sql` (đã chạy), route `app/api/admin/sales/**`, quyền nhóm
"Phòng Kinh doanh" (`view_sales`, `manage_sales_all`, `approve_sales_quote`). Đặc tả gốc: gói bàn giao
`app.baogia/` (gitignore — chứa dữ liệu khách thật, KHÔNG commit).

- **Engine phí** `lib/salesPricing.js` chép nguyên bản chạy thử Giám đốc đã chốt — đổi gì cũng phải chạy
  `node scripts/test-sales-pricing.mjs` (5 báo giá thật phải khớp từng dòng). Server luôn tính lại phí lúc lưu,
  không tin số trình duyệt gửi. `fees` lưu ảnh chụp lúc lập để in lại vẫn đúng khi biểu phí đổi.
- **Số báo giá DDMMNN không có năm** → khoá duy nhất là `(quote_date, seq)`, sinh ở server theo **giờ VN**
  (`todayVN`; Vercel chạy UTC, 6h sáng VN vẫn là hôm qua). Xoá mềm để số đã phát không dùng lại.
- **File Word** `lib/salesDocx.js`: mỗi ô bảng phải có ≥1 `<w:p>`, thứ tự thẻ trong `<w:pPr>` cố định (sai là
  Word báo file hỏng). Bản gửi khách KHÔNG in dòng BCTC năm và "Căn cứ" (mẫu Giám đốc sửa 11/09); có đề xuất
  mức khác thì phần chênh dồn vào dòng kế toán trọn gói để cộng ra đúng tổng (`printedMonthlyLines`).
- **Duyệt báo giá**: công tắc `APPROVE_ALL_QUOTES` (lib/salesPricing.js) — **đang TẮT** (người dùng tạm tắt
  2026-09-21, "sẽ bật lại sau"): đúng biểu phí (`ok`) xuất ngay, chỉ giá đề xuất khác biểu phí (`pending`) chờ
  quản trị (`approve_sales_quote`) duyệt. Bật = mọi báo giá phải duyệt mới xuất Word / gửi, chốt HĐ / nộp file
  báo giá vào Drive — nhớ chạy `scripts/approve-existing-sales-quotes.mjs --apply` TRƯỚC khi deploy. Lưu lại báo
  giá đã duyệt: phí + số liệu không đổi thì giữ duyệt (`nextPriceStatus` / `pricingChanged`).
- **Phí HCNS 300.000 đ/người/tháng** (`HCNS_PER_HEAD`, đổi từ 200.000 ngày 2026-09-21). Báo giá cũ giữ số trong
  ảnh chụp `fees` tới khi Lưu lại.
- **Google Drive**: service account `savitax-app-drive@savitax-app.iam.gserviceaccount.com` (thành viên Shared
  drive Phòng PTKH), env `GOOGLE_SA_EMAIL` / `GOOGLE_SA_PRIVATE_KEY` / `SALES_DRIVE_FOLDER_ID`. Bấm Lưu tự nộp
  phiếu khảo sát + file báo giá (`lib/salesFiling.js fileOnSave`, TUẦN TỰ — song song sinh 2 thư mục trùng tên).
  Service account không có dung lượng riêng: chỉ ghi được vào Shared drive. Kiểm:
  `node --env-file=.env.local scripts/test-drive-connection.mjs`.
- **Tình trạng khách 7 bước** (2026-09-21, `sql/15_sales_stage_7.sql`): Đang chăm sóc → Gửi khảo sát → Gửi báo
  giá → Chốt báo giá → Gửi hợp đồng → Chốt hợp đồng | Thất bại, lưu ở `sales_leads.stage` (mã `tu_van`,
  `gui_khao_sat`, `bao_gia`, `chot_bao_gia`, `gui_hd`, `chot`, `that_bai`; `moi` cũ = Đang chăm sóc). Đổi ở cột
  "Tình trạng" của danh sách báo giá (action `stage`) → trạng thái HĐ của báo giá đi theo (`contractForStage`).
  Tự đẩy chỉ đi TIẾN. Báo cáo: phễu 6 bước lũy kế + bảng tình trạng hiện tại (`lib/salesReport.js`).
- **Bảng khoản phí** (2026-11-07, `sql/53_sales_quote_items.sql` — đã chạy): mỗi khoản thu MỘT dòng trong
  `sales_quote_items` (dịch vụ · cách thu `monthly`/`once`/`yearly`/`multi` · số tiền · tháng bắt đầu thu ·
  `to_savitax`), hàm thuần ở `lib/salesItems.js`, kiểm `node scripts/test-sales-items.mjs`. Lý do: trước đây
  mỗi báo giá chỉ có MỘT ô `monthly_final` nên khoản thu một lần bị cộng vào MỌI tháng (ca RESINVA, Minh
  Trang, Gau Gau) — doanh số và thưởng sai. Ba con số `fee_monthly` / `fee_once` / `fee_year1` tính lại ở
  server lúc lưu (`saveItems`), `monthly_final` vẫn đồng bộ để số cũ không nhảy. Báo giá CHƯA tách dòng thì
  mọi nơi (danh sách, Word, Drive) tự rơi về đường cũ. Khoản `to_savitax = false` (MISA) VẪN in cho khách
  nhưng KHÔNG vào doanh số. 38 báo giá cũ đã nạp bằng `scripts/migrate-sales-quote-items.mjs --apply`
  (07/11/2026) — script này KHÔNG lấy "Dịch vụ tùy chọn" (khoản chào thêm, khách chưa đồng ý) và luôn ép tổng
  phí tháng khớp `monthly_final`.
- **Theo dõi hợp đồng** (2026-11-08, `sql/54_sales_contract_payments.sql`): tab cạnh "Thất bại" ở trang Báo giá
  (`app/sales/_theoDoiHopDong.js`), hợp đồng `contract_status='signed'` hiện ở đây. HAI THÁNG KHÁC NHAU, đừng
  lẫn: `due_month` = KỲ PHÍ (khoản này trả cho tháng nào), `paid_month` = THÁNG TIỀN VỀ → **doanh số tính cho
  paid_month**. Số CẦN THU không lưu, tính thẳng từ bảng khoản phí (`trackContract` trong `lib/salesContract.js`)
  nên hợp đồng có phí tháng tự sinh kỳ mới mỗi tháng. Người lập nhập tiền VỀ TÀI KHOẢN (đã gồm VAT), server
  chia ra `net` chưa VAT — **không tin số trình duyệt gửi**.
- **Hai cờ KHÁC NHAU trên dòng phí** (anh chốt 25/11/2026, `sql/56_sales_item_hoa_hong.sql`): `to_savitax` =
  tiền có về tài khoản Savitax không (MISA khách trả thẳng → false) → ảnh hưởng **CẦN THU / công nợ** và ghi
  chú trên file Word; `tinh_hoa_hong` = khoản này có tính hoa hồng Phòng Kinh doanh không → **chỉ** ảnh hưởng
  doanh số / thưởng, khoản đó **vẫn thu tiền và vẫn nằm trong công nợ**. Đừng gộp làm một: gộp thì bỏ tick sẽ
  mất khoản đó khỏi cần thu — sai tiền thật. Không `to_savitax` thì `normalizeItems` tự tắt `tinh_hoa_hong`.
  Giao diện Bước 5: một cột "Ghi nhận" chứa 2 ô tick có nhãn (thêm cột riêng là bảng tràn ngang).
- **Theo dõi hợp đồng = PHẦN VIỆC CỦA PHÒNG KINH DOANH** (anh chốt 25/11/2026: "phòng kd đâu có nhiệm vụ
  thu"): tab gọi `trackContract({ chiKyKinhDoanh: true })` nên kỳ phí hằng tháng từ kỳ 2 trở đi **không** vào
  cần thu / còn thiếu ở đây (kỳ đã ghi lần thu thì vẫn hiện, không giấu tiền đã nhập); mỗi hợp đồng có dòng
  nhắc "còn N kỳ do phòng nghiệp vụ thu". Muốn xem công nợ ĐẦY ĐỦ thì gọi không có cờ đó.
- **Doanh số NVKD chỉ ăn THÁNG ĐẦU** (anh chốt 21/11/2026): phí **hằng tháng** chỉ tính doanh số ở **kỳ đầu
  tiên** của hợp đồng (tháng = `start_month`), từ kỳ 2 trở đi vẫn theo dõi công nợ nhưng KHÔNG cộng cho nhân
  viên kinh doanh nữa; khoản **một lần / thu dồn / mỗi năm** tính HẾT dù rơi vào kỳ nào (BCTC năm, ghi tăng
  BHXH thu trễ). Khách trả chậm vẫn tính, vào THÁNG TIỀN VỀ. Kỳ vừa có phí tháng vừa có khoản một lần (Gau Gau
  tháng 3: 35tr + 254tr BCTC) thì chia **theo tỷ lệ** cơ cấu kỳ — `salesDueInMonth` / `salesShare` / `salesNet`
  trong `lib/salesContract.js`. **Đừng dùng `collectedInMonth` để tính thưởng** (đó là tiền thu cho công nợ,
  không cắt gì) và route thưởng **BẮT BUỘC** nạp bảng khoản phí (`loadItemsOf`) — thiếu là cộng thừa tiền thưởng.
- **Doanh số & thưởng** (2026-11-08, `sql/55_sales_bonus.sql`): tab thứ hai ở trang Báo cáo
  (`app/sales/_doanhSoThuong.js`), hàm thuần `lib/salesBonus.js`. Doanh số = tiền thực thu trong tháng, CHƯA
  VAT, chỉ khoản `to_savitax`. Thưởng = (doanh số − mốc) × tỷ lệ; mốc 30tr thử việc / 35tr chính thức, tỷ lệ
  10% — sửa trong "Cài đặt thưởng" (`sales_bonus_settings`), KHÔNG sửa mã nguồn. "Làm báo cáo tháng" chụp số
  vào `sales_bonus_reports` để sếp duyệt; ghi thêm lần thu sau đó thì app báo **lệch** chứ không tự đổi số đã
  duyệt. Kiểm cả hai: `node scripts/test-sales-contract.mjs` (47 ca, lấy đúng ví dụ tờ trình 04/11).
- **Báo giá tổng quát + hợp đồng mẫu mới** (03/12/2026): nút "📄 Báo giá tổng quát" ở trang Báo giá (`api/admin/sales/quotes/tong-quat`,
  `buildGeneralQuoteDocx`) — biểu phí mọi loại hình, không lưu / không số / không nộp Drive. Hợp đồng ở thẻ công ty (Tải Word + Xuất PDF,
  `api/admin/contract`) cùng giao diện MB03: MỘT nội dung `noiDungHopDong` (lib/hopDongDocx.js) với hai bộ vẽ Word / HTML
  (lib/hopDongHtml.js) → Word và PDF không lệch. Phụ lục 01 + báo giá tổng quát dùng chung `phanBieuPhi` (đọc thẳng salesPricing) —
  đổi biểu phí là cả hai đổi. Bên B một chỗ `BEN_B`. Trang Báo giá có nút "Hợp đồng Word / PDF" (route `sales/quotes/hop-dong`,
  `lib/salesHopDong.js`): chỉ khi báo giá xuất được + khách từ bước "Chốt báo giá" (không phải Thất bại); Bên A, phí tháng, khoản phí lấy
  từ báo giá đã lưu; cả hai nút đều nộp file Word vào thư mục Drive của báo giá (PDF không dựng được ở máy chủ — trang in). Kiểm `node scripts/test-hop-dong-docx.mjs`; sửa salesDocx thì so lại báo giá cụ thể
  không đổi một byte. **Nội dung hợp đồng = mẫu SVT.MB05 anh sửa 03/12/2026** (Luật QLT 108/2025, tên tài khoản +
  PGD Bạch Đằng, Điều 4 trỏ "Báo giá số … ngày …"). Phụ lục 01 của HỢP ĐỒNG khác báo giá vài dòng (chưa phát sinh doanh thu 1tr, tăng/giảm
  lao động 1tr, mục 14 xin cấp hóa đơn, FDI 3tr…) qua cờ `phanBieuPhi(…, hopDong=true)` — CHỈ đổi chữ in, bảng phí tính báo giá KHÔNG đổi.
- **Dò trùng**: `phone_norm` / `tax_norm` (MST bỏ số 0 đầu), so cả với `clients` đang phục vụ.
- Phòng `rooms.type='kinhdoanh'` (và `phaply` — Phòng Pháp lý, sql/43, 31/10/2026, tạm để gán nhân viên) bị loại khỏi KPI/công
  nợ phòng nghiệp vụ như `hcns` — danh sách DUY NHẤT ở `lib/loaiPhong.js` (`PHONG_NGOAI_NGHIEP_VU`); người chỉ thuộc phòng
  KD/HCNS ẩn phân khu Kế toán (`/api/admin/me` → `noAccounting`).
- Giao diện riêng (phương án B "Xanh báo giá"): `app/sales/sales.css` (mọi selector dưới `.sales-ui`),
  `app/sales/layout.js` chỉ khai biến font Be Vietnam Pro / IBM Plex Mono — menu trái dùng chung không đổi.
- Script: `verify-sales-schema`, `seed-sales-channels` (thứ tự kênh), `refile-sales-quote <số>`,
  `cleanup-sales-test --quote <số> | --all` (xem trước trước khi `--apply`), `probe-sales-quotes`.

## Module Tờ khai (`/tokhai`)

Tự lấy tờ khai + thông báo từ cổng Dịch vụ công thuế (`dichvucong.gdt.gov.vn`), đối chiếu với lịch
hạn nộp app tự sinh, rồi tải file về đúng thư mục từng công ty trên ổ chung. Lên production
30/09/2026 (`b93d320`), **mở cho mọi nhân viên**. SQL `sql/15_tokhai_module.sql` + `sql/22_tokhai_hkd.sql`
(đã chạy). 6 màn hình con gom trong `components/TabToKhai.js`. Tài liệu người dùng:
`docs/huong-dan-phan-he-to-khai.md` (+ `.docx` + ảnh ở `docs/img/`).

- ⚠ **BẤT BIẾN: MÁY CHỦ KHÔNG BAO GIỜ GỌI CỔNG THUẾ.** Vercel ở Singapore bị cổng chặn theo vùng
  (đo thật 21/09: TCP 443 hết giờ chờ, gói tin bị nuốt im lặng). Mọi lượt gọi đi qua **tiện ích
  Chrome** trên máy nhân viên; máy chủ chỉ dựng sẵn yêu cầu HTTP rồi đọc phản hồi nguyên văn.
  Đã xoá 666 dòng đường máy chủ tự gọi — **đừng nối lại**. Kiểm: `grep -rn "fetch(" app/api | grep
  gdt.gov.vn` phải ra rỗng. Luồng 11 bước của cổng ghi ở **đầu `lib/dvcPortal.js`** (nguồn tra cứu chính).
- **Mã tiện ích cố định `affcgkipcpdjoiednghajbahjanhlnnn`** nhờ trường `key` trong
  `chrome-extension/manifest.json`. Không có nó thì Chrome băm ĐƯỜNG DẪN thư mục → mỗi máy một mã,
  mà `NEXT_PUBLIC_TOKHAI_EXT_ID` chỉ giữ được một giá trị (nướng lúc build) → mọi máy trừ một máy
  mất kết nối. Khóa riêng ở `C:\Users\win\.savitax-keys\`, ngoài git, CỐ Ý. Giữ bất biến:
  `node scripts/test-tokhai-tienich.mjs`. Cách cài: `chrome-extension/CAI-DAT.md`.
- **Nhịp gọi cổng**: tiện ích có MỘT hàng đợi chung, sàn 2.200 ms/lượt (`chrome-extension/phien.js`).
  Từ bản 1.1 có **phiên ảo** — tráo cookie trước mỗi lượt nên nhiều công ty sống song song, nhân
  viên gõ captcha liên tục. **Song song là để NGƯỜI khỏi chờ, không phải để nhanh hơn**: bị cổng
  chặn thì cả phòng đứng việc.
- **Bẫy của cổng** (đã trả giá): token `_csrf` đổi sau đăng nhập, phải đọc lại; đăng xuất là POST
  (GET trả 500, để lại phiên treo); tra theo cửa sổ **30 ngày**, và **chỉ tải được file của lần tra
  GẦN NHẤT** (tra cửa sổ mới là mất quyền tải cửa sổ cũ); tải tờ khai phải `validateIdTkhai` trước;
  cổng kiểm captcha TRƯỚC mật khẩu nên **sai captcha vô hại, sai mật khẩu phải DỪNG HẲN** (thử lại
  là khoá tài khoản thuế của khách); gọi dồn quá nhanh → 429. Hồ sơ nộp trước 01/07/2025 nằm ở cổng
  Thuế điện tử cũ, cổng này không có.
- **Cây thư mục** (`lib/tokhaiThuMuc.js`): mỗi kỳ là MỘT thư mục NGANG HÀNG trong
  `<cty>\2. HỒ SƠ KẾ TOÁN\Năm <năm>\7. BỘ BÁO CÁO\`, bên trong luôn `TỜ KHAI THUẾ` /
  `THÔNG BÁO CHẤP NHẬN` / `BẢNG KÊ`. Bổ sung lần n = thư mục kỳ riêng đuôi `_BSLn`, **cùng cấp**
  với kỳ chính thức. Tên file `TK_` / `TBCN_` (chấp nhận; thông báo TIẾP NHẬN không tải từ 31/10/2026 — Savitax không lưu,
  `canTaiThongBao` ở route tai-file; ngày tiếp nhận vẫn lấy từ trang chi tiết) + sắc thuế + kỳ +
  mã KH + `_BSLn`. Nhân viên **tự trỏ thư mục từng công ty** (File System Access API, tay lưu trong
  IndexedDB) — không dò tự động; app cảnh báo khi hai công ty trỏ trùng nhưng **không chặn**. Thư mục năm nhận
  mọi kiểu `namCuaTen` (`lib/tokhaiLuuDia.js`): `Năm 2026`, `NĂM 2026`, `2026` (144 thư mục trên ổ G:), `1. NĂM 2026`,
  `NĂM_2026`; chưa có mới tạo `Năm <năm>`. Quy ước lưu file cho nhân viên: `docs/quy-uoc-luu-ho-so.md` — **chuẩn duy nhất
  là cây ISO SVT.MB09** (anh chốt 08/11/2026, bản gốc ở ổ G: `…\5.7.2.2 MẪU BIỄU ISO v2\SVT.MB09. CAY THU MUC\`): 11 thư mục
  trong năm (không có `12. HÌNH ẢNH` — kiểm kê bỏ dòng này khi thiếu), kỳ báo cáo `7. BỘ BÁO CÁO\1. BỘ BCT QUÝ_THÁNG\BCT-Q1`
  (Tờ khai vẫn tải về `BAOCAOTHUE_…`, app đọc cả hai), hóa đơn `QUÝ n\HĐ MUA VÀO|HĐ BÁN RA` (khai tháng: `THÁNG 01…12`, để
  `QUÝ n` thì hóa đơn bị gán cả 3 tháng). Thư mục năm trong cây mẫu tên giữ chỗ `NĂM TÀI CHÍNH` — app KHÔNG nhận, phải đổi.
- **Cổng trả TỜ KHAI dạng .zip** chứa XML tên máy (mở nén bằng `pizzip` rồi đổi tên), **thông báo
  dạng .xml**. ✅ **PDF tờ khai ĐÚNG MẪU cổng** (31/10/2026, cờ `DUNG_PDF_MAU`, `lib/tokhaiPdfMau.js`): chép
  theo bản PDF cổng in từ XML (PD4ML) anh gửi — **01/GTGT + 05/KK-TNCN (TT80)**, đã so từng cụm
  chữ với bản gốc (`node scripts/test-tokhai-pdf-mau.mjs <xml> <pdf gốc>`, file thật để ngoài repo). Mẫu mới / phụ lục
  (vd giảm thuế NQ 142) phải có bản PDF cổng in để đo, chưa có thì CHỈ lưu XML.
  **HAI MẪU, chọn theo phiên bản XML** (anh chốt 31/10: "QUANG là mới nhất, PLATINUM cũ rồi"): XML 01/GTGT ≤ 2.7.4 /
  05/KK ≤ 2.5.1 in mẫu cũ (PLATINUM); bản sau in mẫu mới (QUANG 2.8.3 / 2.9.3): ô Mẫu số dời phải, [11a]/[07]
  "Xã/phường/đặc khu", cột khác, hàng 3 dòng 42,25, 05/KK thêm hàng 4.1 [25.1], khối chữ ký mới + dòng xanh "Ký điện tử
  bởi" (phông Arimo, SIL OFL, ở public/fonts) khi XML có chữ ký số. Mẫu mới dựng được **phụ lục giảm thuế GTGT NQ
  204/2025** (PL_NQ142_GTGT đủ mua vào + bán ra, kỳ từ 07/2025) — trang riêng, đánh số riêng. Phụ lục NQ 142/174 (kỳ trước
  07/2025) và mẫu cũ có phụ lục: chưa có bản gốc → chỉ XML. Khác bản cổng duy nhất: cổng cắt đôi một hàng bảng qua 2 trang,
  app chuyển nguyên hàng sang trang sau. Thêm **thông báo CHẤP NHẬN 01-2/TB-TĐT**
  (maTBao 844, trạng thái Y) chép theo trang cổng anh in. **Tờ khai bổ sung** (16/11/2026, bản cổng in UMAMI 01/GTGT Q1/2026 BSL1): dựng thêm
  phụ lục **01/KHBS + 01-1/KHBS khổ ngang** (`lib/tokhaiKhbs.js`, chỉ mẫu mới), cổng in chữ cỡ 10,17; bảng tự co cột như bảng
  HTML (`dongCot`: rộng theo nội dung dài nhất, "từ dài nhất" ngắt được sau dấu '-', ô gộp nhiều cột nới các cột bên dưới) —
  6 bảng khớp bản cổng ≤ 0,7pt. Dòng xanh "Ký điện tử bởi" theo bản này: dấu tích, 2 dòng, KHÔNG còn câu "Không thể kiểm tra
  tình trạng thu hồi…". **Thông báo TIẾP NHẬN (843) KHÔNG tải nữa** (route tai-file bỏ
  qua, anh chốt 31/10). ⚠ Phông: `subset: true` của pdf-lib 1.17 + fontkit 1.1.1 làm HỎNG Tinos (mất chữ có dấu, đọc lại
  báo lỗi — bộ dựng cũ `lib/tokhaiPdf.js` dính lỗi này) → tự cắt bằng `lib/catPhong.js` (giữ nguyên số hiệu nét chữ,
  dựng 2 lượt), nhúng `subset: false`: ~60–80 KB/file, ảnh in giống hệt bản nhúng nguyên. ⛔ Bộ dựng cũ (cờ `DUNG_PDF`) vẫn TẮT.
- **01/GTGT theo TT89/2026** (maTKhai **2032**, XML 3.0.x; bản cổng in CHARGEPOINT T10/2026, 21/11/2026): mẫu thứ ba `GTGT3` trong `lib/tokhaiPdfMau.js`, chọn theo maTKhai (không theo phiên bản). Khác bản QUANG: ô Mẫu số ghi TT89, [06]/[03 phụ lục] "tổ chức, cá nhân cung cấp dịch vụ làm thủ tục về thuế", bỏ [11b], thêm hàng e [32b] + 3 [34a], khối chữ ký 2 cột ("NGƯỜI TRỰC TIẾP THỰC HIỆN DỊCH VỤ…") + 7 mục Ghi chú sau dòng chữ ký số, phụ lục NQ 204 cột khác. Đáy vùng nội dung 812 (mẫu cũ 822); bảng phụ lục ngắt dòng như trình duyệt cổng (`ngat` `html`: sau "-", trước "–", cắt giữa chữ quá dài, gộp khoảng trắng). So với bản gốc: 13/13 trang, nội dung từng dòng khớp — chỉ khác chỗ cổng cắt đôi hàng qua trang. 05/KK-TNCN theo TT89 CHƯA có bản gốc → chỉ lưu XML.
- **Tờ khai bổ sung TT89 + bảng tự co cột** (25/11/2026, bản cổng in BS T10/2026: ÁNH DƯƠNG 2032, KIM HOÀN NTO 842 — anh gửi bản IN LẠI qua
  "Microsoft Print To PDF" lên giấy Letter: tọa độ × 1,065 là về A4, sai số ~0,7pt). **01/KHBS + 01-1/KHBS theo TT89 in khổ DỌC** (TT80 ngang):
  cùng bảng HTML, cổng thu cả trang 0,977 → `lib/tokhaiKhbs.js` `KHO.doc` vẽ trên trang ẢO rồi `embedPage` vào A4; [07]/[09] "tổ chức, cá
  nhân cung cấp dịch vụ làm thủ tục về thuế"; phần B là BẢNG (`DsThuHoiHoan`); cổng in "sản suất" (sai chính tả của cổng — chép y); 01-1 chỉ
  "Đơn vị tiền:", cam đoan "về số liệu đã khai", dòng chi tiết rỗng = hàng trống cao 7,1 (TT80 in "-", KHÔNG in "0"). Khớp: 01-1 66/66 dòng,
  01/KHBS trừ hàng cổng cắt đôi qua trang. **Bảng phụ lục giảm thuế TT80 TỰ CO CỘT theo nội dung** (`tuCoCot`, lề ô 3,25 — trước dùng cột
  cố định của QUANG nên KIM HOÀN ra 12 trang thay vì 8); phụ lục TT89 cột CỐ ĐỊNH (CHARGEPOINT = ÁNH DƯƠNG). ⏳ Bảng TỜ KHAI chính TT89 cũng
  co cột theo số dài nhất (ÁNH DƯƠNG số 10 chữ số → cột giữa lệch 5–7pt so với cột đo từ CHARGEPOINT 11 chữ số) — 2 mẫu chưa đủ suy ra
  quy tắc (thuật toán dongCot KHÔNG khớp bảng này); cần thêm bản cổng in có số dài/ngắn khác nhau.
- **03/TNDN (maTKhai 892) + phụ lục 03-1A, 03-3A + 01/KHBS** và **BCTC TT200 (maTKhai 402: B01 hoạt động liên tục + B02 + B03
  trực tiếp)** — bản cổng in ca TEN NOODLES năm 2025 BSL1 (21/11/2026). Tờ khai 03/TNDN khai báo ở `lib/tokhaiPdfTndn.js` (dùng khung
  tờ khai chung + `apDung`/`caoDau`/`camDoan`/`ghiChu` hàm); phụ lục + BCTC vẽ bằng **bộ biểu chung `lib/tokhaiPdfBieu.js`** (trang,
  bảng tự sang trang, ô ngắt dòng như trình duyệt). BCTC ở `lib/tokhaiPdfBctc.js`: tên chỉ tiêu + kiểu chữ từng ô TRÍCH TỰ ĐỘNG từ
  bản cổng (`scripts/trich-bang-pdf-cong.mjs` — gom theo đường kẻ, đoán đậm/thường bằng bề rộng phông + bỏ phiếu theo phông vì
  tên phông chỉ là "CIDFont+Fn"). 03-3A (bảng 25 cột) cổng thu nhỏ cả trang 0,449 → app dựng trên trang ẢO 1250,6 × 1850,5 rồi
  `embedPage` vào A4. KHBS khác theo tờ khai gốc (`RIENG` trong `lib/tokhaiKhbs.js`): 03/TNDN in số thô ở cột (4)(5) của 01-1/KHBS,
  tên người ký B+118,9. Bảng HTML của cổng có lề đáy 6,48 sau hàng cuối. Kết quả so bản gốc: 03/TNDN 10/10 trang (tờ khai tr.1,
  03-1A, 03-3A, 01/KHBS khớp 100%), BCTC 8/8 (B02, B03 100%); còn khác duy nhất chỗ cổng cắt đôi hàng qua trang. Đo mẫu mới:
  `scripts/do-pdf-cong.mjs`, `do-net-pdf-cong.mjs`, `so-hai-pdf.mjs` (bản cổng in có dấu cách là ký tự `\u0003` — phải lọc).
- **01/CNKD hộ kinh doanh** (maTKhai **1240** TT18/2026 Q1/2026 · **1266** TT50/2026 từ Q2/2026, 28/11/2026): PDF đúng mẫu cổng khổ NGANG
  `lib/tokhaiPdfCnkd.js` (+ phụ lục 01/BK-STK thông báo số tài khoản, đánh số riêng). Đo từ bản cổng in Q1 (PD4ML, ca HKD PHẠM DUY
  PHƯƠNG); Q2/Q3 anh gửi là bản in lại qua Microsoft Print (chữ thành nét vẽ) — chỉ lấy nội dung mẫu TT50 + mép cột. Mọi bảng dùng
  `dongCot` (lib/tokhaiKhbs.js) — khớp cột cổng ≤ 1,1pt ở cả 4 bảng. Mẫu 1240 in đủ 6 nhóm ngành + "khung trống" mục III/B/C,
  1266 chỉ in dòng có trong XML (theo đúng hai bản cổng). Có dòng chi tiết TTĐB / tài nguyên / mục III LPS hay phụ lục khác → chỉ XML.
- **Hộ kinh doanh**: `clients.is_hkd` (ô tick ở hồ sơ công ty). Từ 28/10/2026 (anh chốt, `sql/41`):
  nộp **01/CNKD** (TT40/2021, gộp GTGT + TNCN chủ hộ, kỳ/hạn như 01/GTGT); **05/KK-TNCN và 01/GTGT CHỈ
  sinh lịch khi hộ đã TỪNG nộp loại đó** trên cổng (có người lao động…), không quyết toán năm; doanh
  nghiệp KHÔNG BAO GIỜ có 01/CNKD. Một luật duy nhất `loaiApDung` (`lib/tokhaiLich.js`) — script năm,
  nút Lưu kỳ khai, tự đổi kỳ, đồng bộ đều đi qua nó; chỗ nào nạp `clients` để sinh lịch PHẢI chọn cột
  `is_hkd` (thiếu cột thì luật không lọc). Cổng không kèm mã tờ khai cho 01/CNKD → nhận theo mã thủ tục
  `1.011022`. Hộ lần đầu nộp 05/KK thì đồng bộ tự sinh lịch (`boSungLichHkdTheoHoSo`). Nạp một lần:
  `scripts/hkd-01cnkd.mjs` (xem trước, `--ghi` mới ghi).
- **Phạm vi xem**: 8 route đều có `requireLogin` **và** lọc theo vai trò. Nhân viên chỉ thấy công ty
  mình phụ trách chính/phụ; trưởng phòng thấy cả phòng; admin thấy hết. Route đụng mật khẩu kiểm
  từng công ty qua `lib/credentialScope.js`, kiểm cả trong vòng lặp nên chọn hàng loạt không lọt.
- Mọi câu truy vấn không giới hạn phải lật trang (`docHet`) — **PostgREST cắt im lặng ở 1000 dòng**.
- Bộ kiểm: `test-tokhai-xml | -thumuc | -ghidia | -thongke | -tienich | -pdf`.
- **Nợ thuế** (tab 💰, `/tokhai/no-thue`, anh duyệt 17/12/2026, spec `docs/spec/no-thue.md`, nguồn gói Linh Phong 09/12; `sql/71`): tra trang "Thông tin
  nghĩa vụ" của cổng thuế điện tử cũ ở CUỐI lượt Đồng bộ khi tới lượt (`canTraNo`, `lib/noThueLich.js`: quá hạn mỗi ngày · chờ hạch toán 3 ngày ·
  không nợ sau mỗi hạn nộp, chậm nhất 30 ngày · lỗi 4 giờ) hoặc nút "Tra nợ" (lượt `chiTraNo`, 1 mã, không mở `tax_sync_jobs`). 7 bước `no_…`
  ở `lib/noThueBuoc.js`, đi nhờ phiên dichvucong (cờ `theoChuyenHuong`, tiện ích 1.3 đủ). Hỏng bước nào cũng CHỈ bỏ phần nợ — khối `no_` ở
  `sync-ext` / `tai-file` xét TRƯỚC kiểm `ph.ok`. Còn nợ thật = số tiền − đã nộp NHTM − nộp thừa CÙNG tiểu mục − dấu "báo đã nộp" (10 ngày);
  dấu "gia hạn" lùi hạn. Tình trạng luôn tính lại theo hôm nay (`tinhTrangNo`) — trang không tự cộng. **Tra nợ mỗi lúc MỘT công ty** (`xepHangNo`,
  `lib/tokhaiSyncClient.js`): cổng cũ từng trả số công ty khác khi tra song song; kết quả khác MST thì không lưu; hộ lưu CCCD 12 số không so
  được → vẫn lưu, ghi chú (`soDuocMst`). Phạm vi xem = `locCongTyDuocXem`; đánh dấu / tra = `canAccessCredentials`. Bộ kiểm (bảng ví dụ spec,
  tên giả + số tròn — bản gốc dùng số khách thật): `test-no-thue-lich`, `test-no-thue` (bộ đọc trang, HTML giả). ⏳ Chưa có mẫu thật khoản cổng tự
  ghi "gia hạn" (đang dò chữ trên cả dòng).
- **Tự đồng bộ theo lịch** (tab ⏰, `/tokhai/tu-dong`, anh duyệt 17/12/2026, spec `docs/spec/tu-dong-bo.md`): tiện ích **1.5** nhắc giờ
  (`chrome.alarms` + thông báo; lịch một dòng `tax_auto_sync_settings`, quyền sửa `manage_tax_auto_sync` không gán sẵn) — CHỈ NHẮC, không tự
  gọi cổng. Giờ tính ở `chrome-extension/lich.js`, app nhập lại qua `lib/tuDongBoLich.js` (KHÔNG phải `tokhaiLich.js` — file đó là luật sinh lịch
  hạn nộp). "Cần quét" = hàm thuần `chamCongTy`. Chế độ `dongBo` của `tai-file`: một lượt đồng bộ + tải tờ khai + thông báo chấp nhận (2 mã thay
  4), lật trang, ghi `tax_sync_jobs` (`trigger_kind='batch'`), đánh dấu RIÊNG từng thông báo (`tax_notices.file_path`), không tải GNT; chưa trỏ
  thư mục thì `khongTai`. Danh sách tự chọn chỉ công ty phụ trách CHÍNH; TP / quản trị có bảng theo dõi; người không phụ trách chính công ty
  nào có tài khoản cổng thì không nhắc (`khongNhac`). Dải nhắc `components/NhacTuDongBo.js` ở AppShell (nhớ 10 phút, xoá khi đăng xuất).
  Bộ kiểm: `test-tu-dong-bo` (bảng A, B + danh sách thao tác), phần Nợ thuế / Tự đồng bộ trong `test-pham-vi-cong-ty --url …` (bảng C).
- **Tiện ích 1.5 — danh sách thao tác** (`chrome-extension/duocGoi.js`, mục II.5 báo cáo rà soát 15/12/2026): không còn "thuộc miền thuế là
  gọi" — dichvucong khớp ĐÚNG đường dẫn + phương thức, thuedientu chỉ `/etaxnnt/`, tracuunnt chỉ `/tcnnt/`. ⚠ App thêm lượt gọi cổng MỚI thì
  phải thêm vào `duocGoi.js` VÀ phát hành lại tiện ích (`test-tu-dong-bo` dò địa chỉ dichvucong trong mã và báo cái thiếu). Trang được ra lệnh
  lấy từ manifest; **bản phát cho nhân viên dựng bằng `node scripts/dong-goi-tien-ich.mjs`** (`dist-tien-ich/`, gỡ localhost) — đừng chép thẳng
  thư mục `chrome-extension`. Không có bản 1.4 phát hành (số đó là bản thử Hóa đơn điện tử trên demo).
- ⏸ **Đang chờ người dùng, đừng tự làm**: GĐ 5 Checklist + KPI (hoãn tới sau khi chạy demo), và bản
  PDF thật do cổng xuất.

## Phân hệ Soát xét báo cáo (`/soatbaocao`) + Rủi ro thuế (`/ruirothue`)

Soát hồ sơ khách ngay trên thư mục Drive của công ty, dựng 25–28/10/2026. Kế hoạch + mockup:
`docs/phan-he-phan-tich-ke-hoach.md`, `docs/mockup-phan-tich/`. Hướng dẫn nhân viên xếp hồ sơ: `docs/huong-dan-ho-so-soat-ky.md`.
SQL `sql/40_phantich_xem_phi.sql` (đã chạy). **KHÔNG đưa vào bản clone**: bỏ `app/soatbaocao`, `app/ruirothue`,
`app/api/admin/phantich`, `lib/phanTich`, `lib/ruiro`, `lib/soatbaocao`, `components/phanTich`, 2 mục menu trong
`components/Sidebar.js`, `sql/40`; hai thư viện `jszip`, `pdfjs-dist` chỉ phân hệ này dùng.

- ⚠ **BẤT BIẾN: CHỈ ĐỌC.** Thư mục mở bằng File System Access API chế độ `read`; không ghi file nào vào Drive, không lưu
  gì lên Supabase (anh chốt 25/10). Máy chủ chỉ có 3 route `api/admin/phantich/*` (danh sách công ty, phí, hạn nộp) —
  không nhận file của khách. Bộ nhớ đệm đọc file nằm ở IndexedDB trên máy (`lib/phanTich/khoMay.js`). Kiểm nhanh:
  `grep -rnE "createWritable|removeEntry|\.insert\(|\.update\(" lib/phanTich lib/ruiro lib/soatbaocao components/phanTich` phải rỗng.
- **Chưa chấm điểm / xếp loại** — chỉ số liệu, chênh lệch, tỷ lệ (ngưỡng giữ trong mã nhưng tắt). Chỉ soát từ 2026; năm cũ
  nhân viên trỏ thư mục năm riêng ("＋ Năm cũ"), thư mục năm trỏ riêng THẮNG thư mục chính khi trùng năm.
- **Thư mục chính dùng chung tay cầm với Tờ khai** (`layThuMucCongTy(…, { cheDo: 'read' })`) — trỏ lại ở đây là đổi luôn chỗ
  Tờ khai tải file về. Trỏ nhầm tầng "7. BỘ BÁO CÁO" thì nhắc trỏ lại thư mục công ty; thư mục con hỏng / bị đổi tên giữa
  chừng chỉ cảnh báo (`conAnToan`), thư mục gốc hỏng thì báo đỏ.
- **Phạm vi** như Tờ khai: nhân viên công ty mình chính/phụ, trưởng phòng phòng mình làm trưởng, admin hết. Phí (Tăng trưởng &
  phí, bản gửi khách) cần quyền `xem_phi_de_xuat`: leader (phải làm trưởng đúng phòng của công ty) và, từ 30/11/2026 (anh mở, sql/65), staff — chỉ
  công ty mình phụ trách chính/phụ. Chỉ xem + in, không đổi phí đang thu. Phí luôn GỒM VAT.
- **Chuyển tab KHÔNG đọc lại thư mục** (anh yêu cầu 29/10): `useHoSoCty` giữ lượt quét + bản đọc từng công ty trong phiên
  (Map cấp module, 6 công ty gần nhất); Soát xét năm / Rủi ro thuế / Rủi ro lũy kế giữ kết quả theo đúng đối tượng `quet`
  (WeakMap). Chỉ "↻ Tải lại thư mục", Trỏ lại, Năm cũ, F5 mới đọc lại. Màn mới đọc thư mục cũng phải giữ theo `quet` như vậy.
- **Kỳ khai cố định cả năm**, lấy theo tờ khai XML; hồ sơ công ty khác kỳ = nhân viên tick nhầm, chỉ báo không sửa.
- **Cây "7. BỘ BÁO CÁO" có hai kiểu, đều có thật**: nhân viên tự xếp qua nhóm `BỘ BÁO CÁO THUẾ QUÝ_THÁNG\BAOCAOTHUE_…`, và phân
  hệ Tờ khai tải về đặt `BAOCAOTHUE_<kỳ>_<năm>_<mã KH>[_BSLn]` + `BAOCAOTHUE_PS<mmdd>_…` THẲNG trong bộ báo cáo. Thư mục nhóm
  tên giống kỳ ("QUÝ 1-2-3-4") có kỳ con thì vẫn là nhóm; thư mục phát sinh xét trước kỳ.
- **Vai trò bảng kê theo THƯ MỤC, không theo bố cục file** (anh chốt 30/10/2026, `vaiTroBangKe` ở `docHoSo.js`): Excel ở
  `2. HÓA ĐƠN MUA VÀO_BÁN RA` = **bảng kê cổng** (bảng kê chi tiết tải từ hoadondientu theo kỳ); Excel ở `7. BỘ BÁO CÁO` = **bảng kê
  kèm tờ khai** — xuất từ phần mềm, hoặc "BẢNG KÊ MV-BR" cùng bố cục cổng (đổi `mau` thành `pm_kem_tk`, bỏ HĐ hủy / thay thế).
  Soát kỳ đối chiếu từng hóa đơn mục 2 ↔ mục 7. Trước đó MV-BR bị tính là bảng kê cổng → ô "Bảng kê cổng HĐĐT" HONGDUC Q1, Q2
  xanh dù mục 2 không có file. Trên màn hình gọi là "bảng kê kèm tờ khai" (trước đây "bảng kê phần mềm").
- **Đối chiếu bảng kê cổng HĐĐT ↔ kèm tờ khai ↔ tờ khai** (`lib/phanTich/soatKy.js`): khoá MST đối tác + ký hiệu + số. Bảng kê cổng
  MUA VÀO có thể không có cột MST người bán → khi MỘT bên thiếu MST ghép theo ký hiệu + số (bán ra) / + ngày (mua vào), khoá
  trùng thì không đoán. Bỏ trùng giữa sheet bằng MST + số + ngày CHỈ khi một bên thiếu ký hiệu (từng nuốt hóa đơn thật).
  Sheet "BẢNG KÊ HÓA ĐƠN GIẢM THUẾ GTGT THEO NGHỊ QUYẾT…" trong file HTKK là PHỤ LỤC (liệt kê lại hóa đơn bán ra) → bỏ. Sheet
  "TỜ KHAI THUẾ GTGT" trong file phần mềm → `mau: 'tk_pm'` (không có tiền tố `pm_`, không lẫn vào đếm hóa đơn), so từng chỉ
  tiêu với XML đã nộp. Cả năm chỉ cộng kỳ có ĐỦ bảng kê cổng + phần mềm (`gopBangKeKy` kyDu/kyBo). Đổi cách đọc bảng kê thì
  đổi khoá đệm (`'bangke10|'` ở `docHoSo.js`) — không thì máy nhân viên dùng kết quả đọc cũ. Tiêu đề tắt "Số HĐ" / "mẫu HĐ" (bảng
  kê mua vào tự lập, 04/12/2026) cũng nhận; cột "Trạng thái ĐKT tổ chức" (trạng thái người nộp thuế) KHÔNG phải trạng thái hóa đơn.
- **Kiểm tra hàng loạt** (`/soatbaocao/hang-loat`, anh yêu cầu 29/11/2026, lõi `lib/phanTich/hangLoat.js`): trỏ MỘT lần thư mục một
  nhân sự / một phòng (tay cầm lưu kho RIÊNG `hang-loat` trong khoMay — KHÔNG ghi chỗ thư mục từng công ty dùng chung với Tờ khai) →
  `timThuMucCongTy` (con có "2. HỒ SƠ KẾ TOÁN" / thư mục năm; xuống tối đa 2 tầng) → `ghepCongTy` (MST tờ khai → mã KH trong tên
  BAOCAOTHUE_…/TK_… → tên thư mục; mơ hồ thì KHÔNG ghép) → kiểm kê y như Hồ sơ dữ liệu, 4 công ty song song, chỉ đọc tờ khai XML +
  bảng kê Excel (không PDF). Bảng tổng hợp + Excel. Bộ kiểm `test-phantich-hangloat`, thư mục thật `soat-hang-loat-that.mjs`.
  Luật lưới kiểm kê (anh duyệt 11/12/2026, `kiemKeNam`): tờ khai MST công ty KHÁC không tính + cảnh báo tên file (`opt.mstCty`); 05/KK
  đổi tháng → quý giữa năm (tháng có tờ khai quý là đủ); công ty không có TK HĐĐT: bảng kê PHẦN MỀM ở mục 2 thay bảng kê cổng,
  hóa đơn PDF/HTML thay XML → ô VÀNG `thay: true` (`co_thay`); hộ chỉ nộp 01/CNKD không đòi bảng kê / hóa đơn mua vào. Hộ lưu CCCD
  12 số làm MST → bỏ mọi bộ lọc MST (file cổng mang MST 10 số cũ).
- **Bảng kê MISA chỉ "Số hóa đơn | Ngày lập"** (không Mẫu số / Ký hiệu, JVG Q3 29/11/2026) nhận là `pm_quantri` (ghép MST + số +
  ngày) — trước rơi vào `'khac'` nên ô "Bảng kê kèm tờ khai" báo Thiếu dù có file; khoá đệm `'bangke9'`. **Đường dẫn > 260 ký tự**
  (giới hạn Windows): Chrome ném `NotFoundError` dù file còn đó (GIA THÀNH TÀI: tên file MISA `Bang_ke_hoa_don_chung_tu_…_mau_quan_tri.xlsx`
  sâu trong cây) — mọi chỗ đọc file dùng `chuLoiDoc` (`lib/phanTich/loiDoc.js`) để báo "đổi tên ngắn lại", app không lách được.
- **05/KK-TNCN mã chỉ tiêu theo MẪU**: TT80/2021 (HTKK 2.9.x, maTKhai 864) [16] số lao động, [21] thu nhập chịu thuế, [29]
  thuế đã khấu trừ ([32] chỉ là thuế trên phí bảo hiểm); TT156/2013 lùi 5 ([26], [32], có [33][34]).
- **Bảng lương / C12** (HOANGTIENSG 28/10): file `.xls` có liên kết ngoài tên trống làm SheetJS ném "Unexpected SupBook type: 0"
  và bỏ cả file → mọi chỗ đọc Excel đi qua `docWorkbook` (`lib/phanTich/doc/excel.js`, tự vá rồi đọc lại). Một năm có thể
  có 2 file lương mỗi file để trống nửa năm → tháng nào lấy sheet CÓ NGƯỜI. Một công ty có thể có NHIỀU mã đơn vị BHXH
  (người lao động + giám đốc), mỗi mã một C12 → cộng theo mã, cùng mã chỉ tính một lần.
- **Soát kỳ hộ kinh doanh (01/CNKD)** (28/11/2026): `docHkd` (`lib/phanTich/doc/toKhai.js`) đọc 1240/1266 → `chiTieu` = ô TỔNG theo mã cột
  mẫu (TT50 lùi 2) + `hkd` (từng địa điểm / nhóm ngành). `soatKy` có nhánh `soatHkd`: tổng = Σ dòng, thuế GTGT / TNCN = doanh thu ×
  tỷ lệ nhóm (a)–(f) (`TY_LE_HKD`), **doanh thu được trừ nối kỳ** (trừ kỳ này + còn trừ = phần còn của kỳ trước; đầu năm = mức
  `MUC_TRU_HKD` TT18 500 triệu / TT50 01 tỷ; đổi mẫu giữa năm cộng phần chênh mức), còn phải nộp, mục D; bán ra so [11] với bảng kê;
  KHÔNG đòi mua vào / sổ quỹ (hộ khai theo doanh thu không khấu trừ). Chạy trên thư mục thật DUY PHƯƠNG Q1–Q3: khớp hết.
- **Hạn nộp + trạng thái nộp** ở Soát kỳ lấy từ phân hệ Tờ khai (`api/admin/phantich/han-nop`, chỉ đọc), GỘP lịch nghĩa vụ +
  hồ sơ đồng bộ theo (kỳ, loại) — lịch có thể chỉ sinh từ giữa năm trong khi hồ sơ kỳ trước vẫn có. Hạn theo lịch (đã đẩy
  ngày nghỉ) ưu tiên hơn hạn app tự tính.
- **Soát xét năm** — `lib/soatbaocao/boMay.js` là bộ máy bản offline SINH TỰ ĐỘNG (script sinh để ngoài repo), mọi chỗ sửa nằm
  sau công tắc `__SUA.B1…B19`, danh sách + lý do ở `lib/soatbaocao/suaLoi.js`; sửa tay boMay thì sửa cả script sinh.
  **B19** (30/11/2026, bảng kê hóa đơn): bỏ dòng "Nhóm HHDV…", có cột "Mặt hàng" thì gộp về hóa đơn, hàng có ngày / số ≥ 1000 không được
  nuốt vào tiêu đề (trước đó mất hóa đơn đầu của file cổng "Chi tiết"). B19 sửa tay, CHƯA có trong script sinh.
  **B20–B23** (09/12/2026, thư mục thật ĐẠI KHANG PHÁT 2025, cũng sửa tay): dòng "Tổng cộng" CĐPS thành tài khoản; sổ CHI TIẾT công nợ ghi đè bảng
  tổng hợp 131/331; tờ khai GTGT Excel "Kỳ ?" cộng đôi; BH khấu trừ mẫu lương Savitax ("Khấu trừ vào lương → Tổng BH") đọc ra 0. Bảng kê tên
  "…BÁN RA" / "…MUA VÀO" mà chỉ có cột MST bên kia nay nhận chiều theo tên file (`chieuTheoChu` ở hoaDonNam.js). Quy tắc từng phép kiểm cho
  người dò tay: `docs/soat-xet-nam-quy-tac-kiem-tra.md`.
  **Bảng kê hóa đơn cả năm** (30/11/2026, `lib/soatbaocao/hoaDonNam.js`, nối ở `docThuMuc.js`): bộ máy gốc nhận MỌI bảng kê cổng là bán ra và file
  sau GHI ĐÈ file trước (JVG 21 file chỉ còn Q3) → tách bảng kê ra đọc bằng `docBangKe` của Soát kỳ (chiều theo MST công ty), gom cả năm, bỏ trùng,
  mỗi tháng + chiều lấy MỘT nguồn (cổng, không có mới phần mềm), rồi đưa vào bộ máy thành một bảng chuẩn. Đối chứng tờ khai [24]/[35] 4 công ty:
  đa số kỳ lệch 0đ. MST công ty khác ở đầu tên file CHỈ xét khi đúng là bảng kê (sao kê hay đặt tên bằng số tài khoản 10 số). `test-soatbaocao-hoadon`.
  **Rủi ro thuế** — `lib/ruiro` giữ nguyên logic bản 3.2.0; chỗ sửa ghi "Savitax sửa" tại chỗ hoặc trong `quyTac.js` SUA_LOI.
- **Thương hiệu**: không ghi tên đơn vị nguồn cũ ở đâu cả — `node scripts/test-phantich-thuong-hieu.mjs` (từ khóa ở
  `~/.savitax-keys/`, ngoài repo).
- Bộ kiểm (đều chạy offline, dữ liệu giả): `test-phantich-{thumuc,doc,kiemke,soatky,sotien,tangtruong,luong,pdf,thuong-hieu}`,
  `test-ruiro-{mau,thumuc}`, `test-soatbaocao-{mau,thumuc,hoadon}`. Thử trên thư mục thật (CHỈ ĐỌC, anh cho phép từng công ty):
  `scripts/soat-thu-muc-that.mjs`, `soat-ruiro-thu-muc-that.mjs`, `soat-soatbaocao-thu-muc-that.mjs`.
- **Tra cứu tình trạng MST** (tab 🔎 của Rủi ro thuế, tên cũ "Tra cứu NCC", `app/ruirothue/tra-cuu-ncc`, lõi `lib/phanTich/traNcc.js`, anh duyệt 19/11/2026): hóa đơn
  mua vào (bảng kê mục 2 của thư mục, không có thì mục 7; hoặc file tải lên) → gom MST người bán → trạng thái MST + CQT quản lý,
  xuất Excel. HAI nguồn: **VietQR** tra hàng loạt (trình duyệt gọi thẳng, không mã xác nhận, dữ liệu Cục Thuế trễ 1–2 tuần, KHÔNG
  có CQT; chạy cả bản rời; ⚠ tra liền ~20 MST là bị khoá ~10 phút — 429 không có header CORS nên trình duyệt thấy như mất mạng →
  trang tự chờ rồi tra tiếp, nhịp 3,5 giây/MST) và **tracuunnt.gdt.gov.vn** "Tra chính xác" qua tiện ích **1.3** — NHÂN VIÊN TỰ GÕ mã xác nhận, app
  không đọc mã. ⛔ Đã loại, đừng thử lại: masothue.com (Cloudflare chặn mọi lượt không phải người — tra tự động = vượt lớp chặn),
  `hoadondientu…:30000/category/public/dsdkts` của file Excel cũ (cổng 30000 đã đóng, VPS cũng "Connection refused" 19/11).
  Kết quả nhớ trên máy (khoMay, khoá `ncc1|vietqr|` / `ncc1|gdt|`), KHÔNG lên Supabase. Bộ đọc trang kết quả tracuunnt (`docKetQuaTcnnt`, nhận
  theo hàng tiêu đề) đã chạy đúng trên trang thật 21/11/2026. Tick nhiều MST → gõ mã lần lượt; link masothue đã bỏ (anh 21/11). Bộ kiểm: `node scripts/test-tra-ncc.mjs`.
- ⏳ Chưa làm: màn Hóa đơn (danh sách từng hóa đơn từ file XML/PDF/HTML), đọc BCTC PDF ở Soát xét năm, đọc ảnh scan, bảng
  lương DOEL quý 2 chỉ đọc ra 1/2 người (anh để sau), mẫu 05/KK theo TT89/2026.

## Bản HTML chạy riêng trên máy (`banRoi/`) — Soát xét + Rủi ro thuế + Hồ sơ chứng từ

Một file `dist-ban-roi/Savitax-HoSo.html` (~5,4 MB, gitignore) mở thẳng bằng Chrome / Edge, không máy chủ, không đăng nhập, để
giao riêng cho đơn vị khác (bản quyền Savitax, khách đổi được logo). Dựng: `node scripts/dung-ban-roi.mjs`. Kế hoạch + tiến độ:
`docs/ban-html-roi-ke-hoach.md`. GĐ 0–5 xong 17/11/2026.

- **Bộ giao khách**: `node scripts/dong-goi-ban-roi.mjs` → `dist-ban-roi/Savitax-HoSo-v<bản>/` (HTML + `Mau-danh-sach-cong-ty.xlsx` +
  `HUONG-DAN.pdf`) + `.zip`. Kiêm bài thử máy sạch (Chrome headless hồ sơ trắng, chặn mạng, file://; lỗi là DỪNG) — chạy lại TRƯỚC mỗi lần
  giao. Chữ hướng dẫn sửa ở `banRoi/huongDan/HUONG-DAN.html` (ảnh tự chụp, `{{ANH:tên}}`); file mẫu Excel ở `banRoi/mauCongTy.js`.

- **Dùng NGUYÊN mã màn hình của app** (app/soatbaocao, app/ruirothue, components/phanTich, lib/…) — sửa app là bản rời sửa theo
  khi dựng lại. Lúc gói, esbuild thay: `next/navigation`, `next/link` → `banRoi/shim` (đường dẫn sau `#`); `@/lib/supabase` →
  không đăng nhập; `@/components/AppShell` → `banRoi/khung/AppShell.jsx`; `@/components/ThanhTab` → `banRoi/shim/ThanhTab.jsx`
  (lọc bỏ tab **Tăng trưởng & phí** — anh bỏ khỏi bản rời 15/11/2026, phí là chuyện nội bộ Savitax);
  `@/components/phanTich/HanNopKy` → `banRoi/shim/HanNopKy.jsx` (chỉ hạn nộp, không có trạng thái nộp từ cổng).
- Hạn nộp bản rời sinh TẠI MÁY trong `apiMay.js` bằng `lib/tokhaiLich.js` + ngày nghỉ ở Cài đặt (mặc định chép từ `tax_holidays`)
  — sửa luật sinh lịch ở tokhaiLich là bản rời theo; thêm loại tờ khai vào `tax_filing_types` thì thêm vào `LOAI_TO_KHAI` ở đó.
- ⚠ `banRoi/apiMay.js` trả lời `fetch('/api/admin/phantich/{cong-ty,han-nop}')` từ kho trên máy theo ĐÚNG khuôn JSON của route
  — đổi khuôn route thì sửa cả file này. Màn Soát xét / Rủi ro gọi thêm route máy chủ mới thì bản rời không có, phải thêm vào đây.
- Kho bản rời: IndexedDB `savitax-hoso-ban-roi` (công ty, cài đặt); tay cầm thư mục + đệm đọc file dùng kho của app (`khoMay`).
  pdf.js chạy bằng worker nhúng (Blob) gắn sẵn ở `banRoi/vao.jsx` — `pdfChu.js` thấy có `workerPort` thì không nạp file worker.
- Chỉ hai chỗ cần mạng, đều chỉ gửi MST tới api.vietqr.io: tra MST khi thêm công ty (`banRoi/khung/traMst.js`) và tra hàng loạt ở
  Rủi ro thuế → Tra cứu tình trạng MST. `@/lib/portalBridge` thay bằng `banRoi/shim/portalBridge.js` (không có tiện ích → nút "Tra chính xác" ẩn;
  bản gốc đọc `process.env` lúc nạp, để nguyên là hỏng cả trang).
- ⚠ `banRoi/vaChu.mjs` thay 11 câu chỉ-đúng-trong-app (phạm vi phòng / nhân viên, "dùng chung với Tờ khai") trong
  `CongTyCuaToi` / `ThanhCongTy` / `useHoSoCty` lúc gói — mỗi câu phải khớp ĐÚNG 1 lần, sửa chữ ở 3 file đó là `dung-ban-roi`
  dừng báo lỗi → sửa danh sách cho khớp. Script dựng cũng dừng nếu file ra còn tên đơn vị nguồn cũ.
- Tab 🧭 Hướng dẫn (Soát xét + Rủi ro) ở `banRoi/khung/HuongDan.jsx`; cây thư mục mẫu SVT.MB09 ở `banRoi/cayMau.json` (chỉ tên
  thư mục) — đổi cây ISO thì chép lại file này.
- **Hồ sơ chứng từ** (GĐ 4, 17/11/2026): mã JS thuần chép từ app Hồ sơ chứng từ V2.0.0 ở `banRoi/hoSoChungTu/` (`0-duLieuMau` …
  `6-giaoDien.js` + `kieu.css` + `trang.html`) — KHÔNG phải mã app Savitax, không viết lại React. `banRoi/khung/HoSoChungTu.jsx`
  dựng khối DOM MỘT lần, gắn / tháo theo trang, chạy mã bằng `new Function` SAU khi gắn (mã tìm phần tử theo id). Cầu nối
  `window.__hsct`: kho IndexedDB khoá `hoSoChungTu`, đơn vị + logo ở Cài đặt, ngày nghỉ chung, công ty bản rời = khách hàng
  (`dongBoKhach`, `chonKhach`). CSS bọc dưới `.hsct` lúc dựng (`bocCssHsct` trong script dựng); `#printArea` (con của body) và
  `#pdfInner` (html2pdf chép ra ngoài) tự mang class `hsct`. ⚠ Dữ liệu mẫu phải GIẢ (MST 9999…) — bản V2.0.0 gốc dùng hóa đơn
  của doanh nghiệp thật. Khôi phục sao lưu chung tăng "thế hệ" → khung bỏ bản đang chạy, dựng lại (bản cũ không được ghi đè).

## Phân hệ Tiền lương (`/luong`)

Chấm công + thưởng + khoản trừ + chốt bảng lương + Excel + phiếu lương, dựng 17–19/10/2026 (production
`c4ebe81`, `a1f1f71`), SQL `sql/31` → `sql/34` (đã chạy). Hướng dẫn nhân viên: `docs/huong-dan-cham-cong-luong.md` (+ .docx).
**Mã tách theo 3 bước — đọc `lib/luong/README.md` trước khi sửa** (bảng "bước nào ở file nào" + toàn
bộ quy tắc). Anh yêu cầu tách cho dễ sửa: đổi quy tắc bước nào chỉ đụng file của bước đó.

- Bước 1 `lib/luong/ngayCong.js` + `api/admin/luong`: cấp bậc (`luong_cap_bac`), lương từng người
  có LỊCH SỬ theo tháng (`luong_nhan_vien`, đổi lương = dòng mới), ngày lễ (`luong_ngay_le`, lễ rơi
  chủ nhật anh muốn BỎ khỏi danh sách), chấm công tự khai → xác nhận là khoá, TP sửa phải ghi lý do.
- Bước 2 `thuong.js`, `bangLuong.js` + `api/admin/luong/thuong`: lương tháng N lấy %-việc **N**,
  %-nợ **N−1**, doanh thu **N** (anh đổi 19/10/2026). Doanh thu = `monthly_fee ÷ 1,08` (phí lưu GỒM VAT) của công ty phụ trách
  chính, công ty quý ÷ 3 — đã khớp file lương mẫu của anh từng đồng (4/4 người). Thưởng KPI mỗi chỉ
  số 0 / 300k / 500k; vượt doanh số × 20% (TP: 20% doanh thu tự làm, không cần tối thiểu). Thưởng
  dịch vụ khác: nhân viên tự khai (tiền × %), TP duyệt; dịch vụ ngoài app bắt buộc ghi chú.
- Bước 3 `khauTru.js`, `chot.js`, `excel.js` + `api/admin/luong/chot`: BHXH 10,5% + KPCĐ 0,5% ×
  lương đóng BHXH + Đoàn phí 40.000 (chỉ người tick tham gia BHXH). **Thuế TNCN** (`thueTncn.js`, từ 20/10/2026): có BHXH → lũy tiến 5 bậc sau
  giảm trừ 15,5tr + 6,2tr/người phụ thuộc + BHXH; thử việc/học việc → 10% tổng thu nhập (cố ý không áp mốc
  2 triệu). Công ty đóng BHXH 17,5% + BHYT 3% + BHTN 1% + KPCĐ 2% (`congTyDong`, không trừ lương) → Excel có
  sheet "Tong hop BHXH" (tổng nộp 32%). Nút 🏦 File chuyển khoản (`fileChuyenKhoan.js`, chỉ khi đã chốt) xuất đúng 12 cột mẫu ngân hàng,
  không thêm dòng lạ; mã ngân hàng nhập ở ô Lương trang nhân viên (sql/36). Chốt = chụp
  nguyên bảng lương vào `luong_bang_chot`; mở chốt bắt buộc lý do. Excel có công thức: KPI tác
  phong tự tính theo phòng; phụ cấp / điều chỉnh ngoại lệ prefill từ app, sửa trên file thì file tự tính.
- **Thưởng doanh số Phòng Kinh doanh** (anh chốt 03/12/2026, `lib/luong/thuongKinhDoanh.js`): bảng lương tháng N tự tính
  (doanh số hợp đồng tiền về tháng N − mốc theo cấp) × tỷ lệ — ĐÚNG số tab "Doanh số & thưởng" (revenueByStaff + mốc 30tr thử việc
  / 35tr chính thức + 10% ở Cài đặt thưởng KD, KHÔNG dùng `doanh_thu_toi_thieu` của hồ sơ lương). Không chờ báo cáo KD duyệt (chỉ
  hiện trạng thái). Nhân viên phòng KD KHÔNG khai được DVK "Ngoài app" nữa (trước đó khai từng hợp đồng × 10% mà quên trừ mốc).
- **Lương CTV — phòng remote** (Danxia, Dakshin, CTV Savitax; anh chốt 06/11/2026, sql/51, `lib/luong/luongCtv.js`, tab
  "Lương CTV", API `api/admin/luong/ctv`): TÁCH RIÊNG bảng lương nhân viên (không đụng `luong_bang_chot` / phiếu NV). Không
  chấm công. Hoa hồng = tỷ lệ phòng × doanh thu phí kế toán PHẢI THU theo kỳ, chưa VAT (cùng `doanhThuTheoNhanVien`) —
  Danxia DN 30% / HKD 20% (`clients.is_hkd`), Dakshin 30%, CTV 20% (tỷ lệ nhận theo TÊN phòng, `TY_LE_PHONG`); SVT giữ
  lại 20% hoa hồng (sổ `luong_ctv_giu_lai`: 'giu' ghi khi chốt, xoá khi mở chốt; 'tra' quản trị bấm trả tay ở tháng
  chưa chốt, cộng vào thu nhập) → thuế TNCN 10% thu nhập → thực nhận. Chốt / phiếu xác nhận / Excel / file chuyển khoản
  riêng (`luong_ctv_chot`, `luong_ctv_phieu`). Người phòng remote chỉ thấy tab Phiếu lương (CTV) — `quyenLuong.laCtv`.
  Bộ kiểm: `node --env-file=.env.local scripts/test-luong-ctv.mjs --that 2026 10`.
  **Ô tick "Không giữ 20%"** từng người (anh chốt 10/12/2026, `staff.khong_giu_lai_ctv`, sql/69, spec `docs/spec/luong-ctv-khong-giu-lai.md`):
  CTV cũ từ đầu không bị giữ → giữ lại = 0 cho CẢ hoa hồng LẪN thưởng DVK (`tinhDongCtv({ khongGiu })`). Đổi chỉ khi tháng chưa chốt.
  sql/69 tick sẵn 6 CTV cũ Dakshin; Bùi Thị Thu Hằng, Hoàng Minh Huyền, Nguyễn Thị Lan vẫn giữ.
- **Phòng remote không tính lương NHÂN VIÊN (xem Lương CTV ở trên).** Nhập file máy chấm công (`mayChamCong.js`, sql/38) → bảng công nháp từ máy, NV chỉ
  Xác nhận / Báo sai; mã NV ở `staff.ma_nhan_vien` (mã trên file sẽ đổi), `staff.cham_cong_may = false` cho NV online /
  ban giám đốc. File hồ sơ lương (`fileHoSoLuong.js`) nhận người theo email. Quy đổi cột: xem lib/luong/README.md.
  Báo cáo thâm niên (`thamNien.js`, tab Báo cáo KPI, chỉ view_payroll): mốc lên cấp đọc từ MÔ TẢ cấp bậc.
- **Hoa hồng giới thiệu** (sql/39, `lib/luong/hoaHong.js`): `clients.gioi_thieu_boi/_tu` (cột "Giới thiệu" trang khách
  hàng, chỉ manage_payroll); % bậc theo số công ty đang dùng DV × tiền khách trả THÊM từ lần chốt trước (÷1,08);
  sổ `luong_hoa_hong_so` ghi khi chốt, xoá khi mở chốt; "Đã chuyển lương" = đã chi. Tab báo cáo ở Báo cáo KPI. Bậc theo chính sách "Lợi ích hợp tác" (sql/46, 01/11/2026): số khách HOẶC doanh số (tổng phí hằng tháng chưa VAT, KT + HCNS, quý ÷ 3, chỉ công ty đang dùng DV) — điều kiện nào đến trước, lấy % cao hơn (`tyLeTheoBac`); trên bậc cao nhất giữ 20%.
- Tác phong (sql/34): nhân viên TỰ KHAI số lần vi phạm cùng ngày công; người = 100 − 20 × số lần, phòng =
  trung bình; điểm KPI phòng = TB(việc, nợ, tác phong) → thưởng phòng app tự tính. Phụ cấp / điều chỉnh nhập
  trên tab Bảng lương (`luong_dieu_chinh`) trước khi chốt.
- Bước 4 `api/admin/luong/phieu` + `PhieuLuongCuaToi`: chốt → "Gửi nhân viên xác nhận"; mỗi người CHỈ thấy
  phiếu mình (máy chủ lọc theo người đăng nhập), Xác nhận / Báo sai kèm ghi chú. Mở chốt = thu hồi phiếu.
- Quyền: `cham_cong` (mọi vai trò), `view_payroll` / `manage_payroll` (chỉ Nhân viên NB, anh tự cấp
  thêm). Trưởng phòng thấy CÔNG của phòng mình nhưng KHÔNG thấy lương. **`cham_cong_toan_cty`** (sql/42, 31/10/2026,
  không gán sẵn): xem + nhập file máy + sửa công MỌI nhân viên, KHÔNG thấy lương — cho HCNS phụ trách chấm công. Luật quyền
  một chỗ: `quyenTuKhoa` (`lib/luong/api.js`), `/api/admin/khoi-dong` dùng chung. Quản trị không chấm công trừ khi đã đặt lương.
- Bộ kiểm: `node scripts/test-luong-ngay-cong.mjs`, `node --env-file=.env.local
  scripts/test-luong-thuong.mjs --that`. Dọn dữ liệu thử 1 tài khoản: `scripts/don-luong-tai-khoan-test.mjs`.
- ⏳ Chưa làm (chờ anh thử): nạp cấp bậc + lương cho toàn bộ nhân viên (anh gửi file Excel nhân sự
  gốc hoặc kế toán nội bộ tự đặt), chưa chốt tháng nào.

## Mẫu nhắc khách gửi chứng từ (`/nhac-chung-tu`) + Zalo Bot (đang gác)

Anh chốt 26/11/2026. Trang KHÔNG ở menu trái — mở từ Checklist: nút "📣 Mẫu nhắc chứng từ" đầu trang và nút "📣 Mẫu" cạnh việc
"Gửi thông báo cung cấp chứng từ tháng M" (truyền `?nam=&thang=` = tháng chứng từ = tháng trước của checklist). App dựng ẢNH
thông báo 1080×1350 (`components/AnhThongBaoChungTu.js`, bản khai quý / khai tháng, chụp bằng `html2canvas` trên trình duyệt) +
LỜI NHẮN (`lib/nhacChungTu.js`, sửa được, nhớ ở localStorage) → nhân viên Chép ảnh (Ctrl+V vào Zalo PC) / Tải ảnh / Chép lời
nhắn rồi TỰ TICK Checklist. Không gọi máy chủ, không lưu gì. Kiểm: `node scripts/test-nhac-chung-tu.mjs`.

- ⚠ Zalo hiện MỖI lần xuống dòng thành một khoảng cách lớn → lời nhắn tự bỏ dòng trống (`dienLoiNhan`).
- ⚠ **Chụp ảnh PHẢI qua `chupAnhPng` (`lib/chupAnh.js`)**, đừng gọi html2canvas thẳng: html2canvas đo đường chân chữ bằng một
  `<img>` mẫu, Tailwind v4 đặt `img{display:block}` → đo sai cả dòng → mọi chữ trên ảnh vẽ thấp xuống (anh báo 05/12/2026 "ảnh
  trên app chuẩn, chép gửi Zalo lệch dòng"). Helper trả ảnh mẫu về `inline` trong lúc chụp.
- ⚠ html2canvas vẽ khác trình duyệt: `inline-flex` mất nội dung, `boxShadow` thành lớp phủ xám, chữ trong ô flex lệch xuống →
  khung ảnh dùng `flex` có kích thước cố định, viền thay bóng, số trong vòng tròn căn bằng `lineHeight`.
- **Zalo Bot ĐANG GÁC** (gỡ khỏi main 26/11, chờ Zalo ra gói Pro): bot chính thức (bot.zapps.me) trong nhóm CHỈ nhận tin có
  nhắc tên bot; gói miễn phí 3 bot × **3 nhóm**, 50 người dùng, 3.000 tin/tháng; Pro 129.000 đ/tháng "sắp ra mắt"; nhóm OA
  25–50k/nhóm/tháng — anh chê đắt. Code bot tự đăng ảnh vào nhóm khách + gắn nhóm ↔ công ty nằm ở nhánh local
  `thu/zalo-bot-gui-nhom` (20e48c1). Trên Supabase còn bảng `zalo_tin_nhan` (sql/62) và `zalo_nhom` / `zalo_mau_anh` /
  `zalo_gui` + bucket `zalo-mau` (sql/63, chỉ ở nhánh đó) — để nguyên, không mã nào dùng. Bot "Bot Kế Toán Savitax" khác
  "Bot Savitax" của phòng KD (chỉ gửi form website, đừng đụng).

## Báo cáo khách hàng (tab "📊 Báo cáo KH" trên thẻ công ty)

Anh chốt 28/11/2026: sheet "5. BC Tháng_Quý" của SVT.MB07 (báo cáo tình hình kinh doanh gửi khách, ngày 25 / 15–20) nhập
TRÊN APP. Tab trong `ClientChecklist` + nút "📊 Lập BC" cạnh việc "Gửi BCT… / Gửi báo cáo thuế…" (kỳ suy từ tên việc,
`kyTuTenViec`). Nhân viên TỰ TICK Checklist. Kế hoạch các đợt sau (tự điền từ thư mục, sheet 6 so sánh, sheet 7 thực trạng):
`docs/bao-cao-khach-hang-ke-hoach.md`.

- Bảng `bao_cao_khach` (sql/64, RLS bật không policy): một dòng mỗi (công ty, kỳ `T11.2026` / `Q4.2026` / `NAM.2025`),
  `so_lieu` jsonb — máy chủ `chuanHoa` lại, không tin số trình duyệt gửi. Phạm vi = `canAccessCredentials` (NV chính/phụ, TP
  phòng đó, quản trị). Route `app/api/admin/bao-cao-kh`.
- Hàm thuần `lib/baoCaoKh.js`: dòng 7 = bán ra − mua vào − đầu kỳ, in bằng CHỮ "phải nộp" / "còn được khấu trừ" (không dấu
  âm); hạn nộp lấy `tax_obligations` (01/GTGT, 01/CNKD; năm: 03/TNDN) rồi mới tự tính; đầu kỳ gợi ý = phần còn khấu trừ kỳ
  trước. Dòng tùy chọn (1.2, 1.3, 8.x, 9–14) để trống HOẶC bằng 0 không in lên ảnh (anh chốt 28/11). Kiểm: `node scripts/test-bao-cao-kh.mjs`.
- Ảnh `components/AnhBaoCaoKH.js` (1080px, Times New Roman, màu thương hiệu, chụp html2canvas — cùng lưu ý với mẫu nhắc chứng từ). ⚠ Ô bo tròn có chữ (Thời gian) PHẢI là `<img>` SVG data-URL: html2canvas làm lệch chữ Times trong inline-block và BỎ QUA thẻ `<svg>` đặt tuyệt đối. "Lưu + ảnh
  vào Tài liệu" (gắn luôn vào nút Chép ảnh / Tải ảnh — anh yêu cầu 28/11, khỏi bấm 2 lần; số liệu không đổi thì không tải ảnh trùng) tải PNG vào bucket `client-files` (key base64url) tên `BCKD_<kỳ>_<MÃ KH>_<YYYYMMDD-HHmm>.png`; mỗi lần lưu
  một file mới, `file_path` giữ ảnh mới nhất. Lời nhắn Zalo bỏ dòng trống.

## Kiểm tra dữ liệu cuối năm — 20 mục QT.09 (tab "🧾 Kiểm tra cuối năm" + `/kiem-tra-cuoi-nam`)

Anh chốt 14/12/2026 (spec `docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md`): bảng 20 mục trước BCTC năm làm TRÊN APP, bỏ sheet MB14.
Một dòng mỗi (công ty, năm tài chính) ở `kiem_tra_cuoi_nam` (sql/70, RLS bật không policy). Luật thuần `lib/kiemTraCuoiNam.js` (20 mục,
5 trạng thái, "Không đạt" / "Không áp dụng" bắt buộc ghi chú, nghiệm thu khi đủ 20 mục Đạt / Không áp dụng), route
`app/api/admin/kiem-tra-cuoi-nam`, tab `components/KiemTraCuoiNam.js`, trang tiến độ + Excel `app/kiem-tra-cuoi-nam`. Bộ kiểm:
`node scripts/test-kiem-tra-cuoi-nam.mjs` (bảng ví dụ A–D của spec — KHÔNG tự sửa cho xanh). **KHÔNG đưa vào bản clone.**

- Phạm vi = `canAccessCredentials`; nghiệm thu / mở lại (bắt buộc lý do) = trưởng phòng ĐÚNG phòng của công ty hoặc quản trị. Nghiệm thu
  xong là khoá. Ghi TỪNG mục qua `ghiCoKhoa` (cột `phien_ban`) — đừng ghi đè cả cột `muc`.
- Ngoài đợt (`lyDoNgoaiDot`): hộ kinh doanh, công ty chỉ Dịch vụ khác, công ty đã ngưng dịch vụ.
- Chưa nghiệm thu thì CHỈ CẢNH BÁO ở việc "Gửi / Nộp BCTC năm" (nhãn + hỏi lại khi tick), không chặn. Checklist tháng 3 năm N → BCTC năm N−1.
- Mục 1 (môn bài bãi bỏ từ 01/01/2026) và mục 18 (mốc 5 triệu) đã sửa trong danh mục; ghi chú ⚠ ở QT.09 (`lib/iso/cauHinh.js`).
- **GĐ 2 — APP TỰ CHẤM trước, làm tay chỉ phần app không đọc được** (anh chỉ đạo + duyệt 18/12/2026, spec mục 9): nút "📂 Đọc thư mục & tự
  kiểm" ở tab → `lib/kiemTraDocThuMuc.js` (trình duyệt, CHỈ ĐỌC, bộ đọc Soát xét năm + sổ phụ `soPhuNam.js`, so MST tờ khai XML — khác công ty thì
  không chấm) → `chamTuDong` (`lib/kiemTraTuDong.js`, thuần: nối từng mục với mã phép kiểm của bộ máy + phép mới cho mục 1, 2, 5, 8, 11, 17) → POST
  `viec: 'app'` → `apKetQuaApp`: đạt → Đạt (người chấm "App"), cảnh báo → Không đạt, thiếu báo cáo → Chưa kiểm, còn phần tay → Đang xử lý, không
  có tài khoản → Không áp dụng. KHÔNG ghi đè mục người đã chốt tay trừ khi lượt đọc mới ra cảnh báo. Mục app còn cảnh báo: nhân viên không tự chuyển
  Đạt — chỉ trưởng phòng đúng phòng / quản trị, bắt buộc lý do ("TP chấp nhận dù app còn N cảnh báo: …", `chapNhan`; số cảnh báo tăng thì mất dấu).
  **Ban ISO** = quyền `kiem_tra_iso` (sql/72, không gán sẵn): xem bảng + tiến độ MỌI công ty, trỏ thư mục RIÊNG (`khoMay` khoá `iso:<cty>`) đọc đối
  chứng → `viec: 'iso-doi-chung'` chỉ thêm dòng khớp / lệch (`goi_y.iso`); không sửa gì. Lên máy chủ CHỈ có kết quả từng mục + số đếm + tên phép
  kiểm. ⚠ Kết quả do trình duyệt tính (máy chủ không đọc được thư mục) — đối trọng là TP nghiệm thu + Ban ISO. Thêm / đổi mã phép kiểm ở bộ máy
  thì soát lại bảng nối trong `MUC_TU_DONG`. Bộ kiểm: `test-kiem-tra-tu-dong` (bảng 9.7) + phần cuối `test-pham-vi-cong-ty --url …`.
- ⏳ Chưa làm: 2 việc Checklist (chờ anh chốt hạn); chạy tự chấm trên thư mục THẬT để chỉnh cảnh báo oan / sót; đối chiếu người nhận tạm ứng với
  bảng lương; C12 cả năm; danh sách người phụ thuộc.

## Quy trình ISO (`/quy-trinh`, menu "📘 Quy trình ISO")

Anh chốt 06/12/2026: 11 quy trình Savitax V3 (hiệu lực 01/01/2027) đưa lên app cho MỌI nhân viên tự đọc — sơ đồ vòng đời →
bấm quy trình mở ngăn đọc (Tóm tắt · Các bước · Biểu mẫu · Bản PDF), tìm không dấu trong cả 11 bộ, link thẳng
`/quy-trinh?qt=QT.06#m-3-4`. **KHÔNG đưa vào bản clone** (bỏ `app/quy-trinh`, `components/iso`, `lib/iso`, `app/api/admin/iso`,
2 script `iso-*`, mục menu trong Sidebar).

- ⚠ Bộ Savitax là **11 QT** ở `D:\Savitax ISO 9001-2015\Quy Trinh v3`; bộ **8 QT** ("Quy Trinh v3 - Anpha - Savitax") là bản CHUYỂN
  GIAO cho khách — đừng nạp nhầm (script dừng nếu thư mục không đúng 11 file).
- **Nội dung = file Word gốc**: `node scripts/iso-nap-noi-dung.mjs` → `lib/iso/noiDung.json` + ảnh sơ đồ `lib/iso/anh/`. Anh sửa
  Word thì chạy lại, KHÔNG sửa tay JSON. Sơ đồ vòng đời, link "Làm ở đâu" (tên công cụ → trang app), ghi chú "⚠ Đang áp dụng"
  (luật app đổi mà Word chưa sửa — vd QT.06 khoá ghi tay 03/12) ở `lib/iso/cauHinh.js`.
- **PDF ban hành** "chỉ xem, không tải" (anh chốt): `scripts/iso-ky-tai-len.mjs <ảnh chữ ký+dấu.png> --tai-len` đóng chữ ký Giám
  đốc + dấu vào ô PHÊ DUYỆT (dò vị trí bằng pdfjs), cắt phông bằng PyMuPDF (Word nhúng nguyên Segoe UI Emoji 4 MB → quá giới hạn
  4,5 MB của Vercel), tải lên bucket RIÊNG `iso`. ⛔ Ảnh chữ ký + dấu KHÔNG vào git. Route `/api/admin/iso/pdf` đóng dấu chìm tên
  người xem + giờ xem lên từng trang (`lib/iso/dauChim.js`) rồi trả `no-store`; trình duyệt vẽ ra canvas, không nút tải / in.
  Ô Soạn thảo / Kiểm tra để trống (anh chốt). Tên "Đinh Thị Huyền" đã điền trong Word.

## Phân hệ Hóa đơn điện tử — ĐANG GÁC (13/10/2026)

Cổng hoadondientu.gdt.gov.vn **chặn** cả đăng nhập gửi từ tiện ích lẫn lượt đọc chạy trong tab đã
đăng nhập ("Hệ thống phát hiện hành vi không hợp lệ"). Muốn qua phải giả dấu nhận diện = lách lớp
chống tự động của cơ quan thuế → **không làm**. Mã thử nằm ở nhánh local `gac/hoa-don-dien-tu`
(worktree D:\savitax-bank). Hướng còn lại nếu anh mở lại: app chỉ XẾP FILE nhân viên đã tải về
(đọc XML, kiểm MST người mua, đổi tên, xếp thư mục tháng), hoặc hỏi kênh kết nối chính thức.

## Xác thực 2 lớp (đăng nhập nhân viên)

Mã 6 số trên Google / Microsoft Authenticator (TOTP — Supabase Auth MFA), anh duyệt 02/11/2026. Mail `@savitax.vn` ở PA Vietnam
(chạy song song Google) nên KHÔNG dùng đăng nhập Google; SMS về số điện thoại làm sau khi có nhà mạng gửi tin + tên thương hiệu.

- **Chốt ở máy chủ** (`lib/serverAuth.js` qua `lib/haiLop.js`): tài khoản đã bật mà phiên chỉ qua mật khẩu (`aal1` trong access
  token) → mọi `/api/admin` coi như chưa đăng nhập. Trang đăng nhập hỏi mã / hiện QR (`components/HaiLop.js`), AppShell đưa
  phiên thiếu bước về `/login`. Tự bật / tắt ở trang 🔐 Bảo mật (`/change-password`) — đổi mật khẩu phải nhập lại mã (đăng nhập
  lại làm phiên tụt `aal1`).
- `BAT_BUOC_HAI_LOP` (lib/haiLop.js) đang **TẮT** = tự nguyện; bật khi anh bảo. Bản demo tắt hẳn (`TAT_HAI_LOP`, tài khoản dùng chung).
- Quản trị **đặt lại 2 lớp** (mất điện thoại) ở Quản lý nhân viên → `/api/admin/hai-lop`. ⚠ `auth.admin.listUsers` KHÔNG kèm
  yếu tố 2 lớp — phải `auth.admin.mfa.listFactors` từng tài khoản.

## Mật khẩu khách & khóa mã hóa

- Mật khẩu khách (thuế, hóa đơn, CKS, ngân hàng, BHXH) nằm ở `client_credentials.password_enc` và
  `tax_accounts.password_enc`, mã hóa AES-256-GCM (`lib/taxCrypto.js`), khóa ở `TAX_ENC_KEY`.
- **Đừng in lệnh sinh khóa vào mã nguồn làm mẫu.** Chỗ đó từng ghi sẵn câu `node -e "...randomBytes
  (32)..."` và ngày 29/09/2026 soát ra `TAX_ENC_KEY` thật CHÍNH LÀ câu lệnh đó — 66 mật khẩu khách
  khóa bằng một chuỗi công khai trên GitHub. Guard "ít nhất 32 ký tự" không bắt được vì nó dài 70.
- Xoay khóa: `scripts/xoay-tax-enc-key.mjs` (mặc định chỉ soát, `--apply` mới ghi). `TAX_ENC_KEY_OLD`
  là khóa giải mã dự phòng → đặt cả hai lên Vercel **trước** khi deploy, mã hóa lại, rồi mới bỏ khóa
  cũ; làm đúng thứ tự thì production không gãy giây nào. Đã xoay 66/66 dòng ngày 30/09.
- Cột `client_credentials.password` chữ rõ đã xoá sạch (`scripts/xoa-mat-khau-chu-ro.mjs`).
  **Còn một việc tay**: `alter table client_credentials drop column password;` — giữ cột rỗng thì có
  ngày mã nào đó lại ghi chữ rõ vào đấy mà không ai biết.

## Sao lưu + khôi phục

Anh chốt 30/11/2026: 2h sáng mỗi đêm backup lên Google Drive (`BACKUP_DRIVE_FOLDER_ID`, thư mục riêng chia sẻ cho tài khoản dịch
vụ) + Supabase `db-backups`; thứ Bảy thêm email kèm file; đêm khác chỉ gửi mail khi CÓ LỖI. `app/api/cron/backup` + `lib/saoLuu.js`
(giữ bao lâu, thứ tự nạp, so ô) + `uploadTep`/`lietKeTep` (`lib/googleDrive.js`). Hướng dẫn: `docs/khoi-phuc-du-lieu.md`.

- **Bảng mới = file trong `sql/` VÀ tên trong `TABLES`** của route (quên thì app vẫn tự backup + nhắc trong mail thứ Bảy).
- Khôi phục: `scripts/khoi-phuc-tu-backup.mjs` (`--xuat-sql`, xem trước, `--ghi`, `--bu-thieu bảng`). Cấm khôi phục toàn bộ vào
  project đang dùng. Cuối `sql/00_bootstrap` có 5 ràng buộc không trùng production tạo tay — thiếu là ghi phí / tích checklist lỗi 42P10.
- Dò ràng buộc production không cần Postgres: POST `?on_conflict=<cột>` dòng `{id:null}` — 42P10 = không có, 23502 = có (không ghi gì).
- Bộ kiểm: `node scripts/test-sao-luu.mjs`.

## Quy trình làm việc

- Sửa code tại đây → `git push` lên `main` → Vercel tự build & deploy `app.savitax.vn` (~1-2
  phút). Không cần thao tác tay phía hosting.
- SQL migration mới (cột/bảng/policy thêm) phải đưa file vào `sql/` **và** nhờ người dùng tự
  chạy trong Supabase SQL Editor — không có kết nối Postgres trực tiếp từ máy này (project
  dùng IPv6, sandbox không hỗ trợ), chỉ dùng được REST API qua `@supabase/supabase-js`.
- Đây là **dữ liệu production thật** — khi cần test (tạo nhân viên, đổi mật khẩu, ghi công
  nợ...), luôn dùng tài khoản/bản ghi tạm rồi xóa sạch ngay sau khi xác nhận, không để lại dữ
  liệu rác, không sửa trực tiếp tài khoản/dữ liệu thật của nhân viên đang dùng.
- Toàn bộ giao diện/giao tiếp bằng tiếng Việt.

### Hai cỡ việc (anh chốt 06/12/2026)

- **Sửa lỗi nhỏ**: làm như cũ (kế hoạch → thử trên máy → anh bảo "đẩy" mới đẩy), nhưng TRƯỚC KHI BÁO anh phải tự rà
  danh sách ca hiếm bên dưới, ca nào dính thì nói rõ đã kiểm hay chưa.
- **Tính năng lớn / quy tắc dính tiền** (công nợ, lương, KPI, hoa hồng, thưởng): TRƯỚC KHI CODE viết một trang ngắn
  `docs/spec/<tên>.md`: làm gì · quy tắc · câu hỏi còn mơ hồ (anh trả lời thì ghi vào đây) · ca hiếm · **bảng ví dụ bằng số
  thật** (bảng này chính là bộ kiểm). Anh duyệt **2 lần**: (1) duyệt trang spec, (2) duyệt kết quả. Bộ kiểm anh đã duyệt
  thì **KHÔNG tự sửa cho xanh** — code sai thì sửa code, muốn đổi ví dụ phải hỏi anh. Làm xong so lại spec từng dòng; việc dính
  tiền có thêm một lượt soát độc lập (trợ lý khác đọc code, không biết kết luận của mình).

### Danh sách ca hiếm của app (rà trước khi báo xong)

1. **Quá 1000 dòng** — truy vấn không giới hạn phải lật trang + `.order('id')` (PostgREST cắt im lặng).
2. **Giờ Việt Nam** — Vercel chạy giờ quốc tế; ngày hạn / số báo giá / kỳ phí phải tính theo giờ VN.
3. **Mốc ngày 10 + nợ tồn** — kỳ còn trong hạn vs đã chuyển nợ tồn, gia hạn N tháng, bất biến Σ remaining ≤ other_debt,
   công ty thêm muộn mà phí ghi lùi trước `created_at` (ca The Wall).
4. **Quyền theo phòng** — nhân viên / trưởng phòng / quản trị / kiêm nhiệm; phòng suy từ nhân viên phụ trách, không đọc `clients.room_id`.
5. **Nhiều trang cùng một số** — KPI, dòng tiền 5 thẻ, %-công nợ phải ra giống nhau ở mọi trang (một hàm tính chung).
6. **Tab bị ẩn / chuyển trang** — Chrome làm chậm bộ hẹn giờ của tab ẩn: chờ phải theo giờ thật, không đếm vòng.
7. **Ảnh / file xuất ra so với màn hình** — ảnh chụp (`lib/chupAnh.js`), Excel, Word, PDF phải đúng như trên app.
8. **Bản clone + bản HTML riêng** — thay đổi có làm gãy ABS / NYD / Linh Phong hay `banRoi/` (route mới, chữ bị `vaChu` thay) không.
9. **Dữ liệu production thật** — sao lưu trước khi ghi, dùng bản ghi tạm rồi xoá sạch, không để rác.
10. **Bấm 2 lần / 2 người cùng lúc** — ghi tiền, chốt lương, ghi đối soát không được ghi trùng.

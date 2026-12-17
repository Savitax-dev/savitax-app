// Kiểm tra dữ liệu cuối năm trước BCTC — 20 mục của QT.09 mục 3.2 (thay sheet "Check các báo cáo trên phần mềm" của SVT.MB14).
// Hàm THUẦN, dùng chung cho route app/api/admin/kiem-tra-cuoi-nam, tab "🧾 Kiểm tra cuối năm" trên thẻ công ty và trang tổng hợp.
// Kế hoạch + quy tắc: docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md (anh trả lời 14/12/2026). Bộ kiểm: scripts/test-kiem-tra-cuoi-nam.mjs.
//
// Một bảng cho một (công ty, năm tài chính). Mỗi mục một trạng thái; "Không đạt" / "Không áp dụng" bắt buộc ghi chú. TP nghiệm thu
// khi cả 20 mục ở "Đạt" hoặc "Không áp dụng"; nghiệm thu xong là KHOÁ, mở lại phải ghi lý do.

export const SO_MUC = 20

export const TRANG_THAI = {
  chua: 'Chưa kiểm',
  dang_xl: 'Đang xử lý',
  dat: 'Đạt',
  khong_dat: 'Không đạt',
  kad: 'Không áp dụng',
}
export const THU_TU_TT = ['chua', 'dang_xl', 'dat', 'khong_dat', 'kad']
const CAN_GHI_CHU = new Set(['khong_dat', 'kad'])
const XONG = new Set(['dat', 'kad'])
export const GHI_CHU_TOI_DA = 500

// 20 mục. `kiem` = việc phải làm (ghi cả số tài khoản TT200 / TT133); `nguon` = báo cáo xuất từ phần mềm để đối chiếu
// (docs/huong-dan-xuat-so-sach-cuoi-nam-2026.md). Mục 1 và 18 đã sửa theo luật áp dụng cho năm tài chính 2026.
export const MUC = [
  { so: 1, ten: 'Lệ phí môn bài',
    kiem: 'Lệ phí môn bài bãi bỏ từ 01/01/2026: năm 2026 KHÔNG còn hạch toán môn bài (6425 TT200 / 6422 TT133). Số môn bài năm 2025 còn treo ở 3338 / 3339 phải tất toán, cuối năm dư bằng 0. Lỡ nộp năm 2026 thì đề nghị hoàn hoặc bù trừ.',
    nguon: 'Bảng cân đối tài khoản, sổ nhật ký chung' },
  { so: 2, ten: 'Kết chuyển lãi / lỗ năm trước',
    kiem: 'Dư đầu năm 4211 / 4212 bằng dư cuối năm trước. Bút toán ngày 01/01 đúng chiều: năm trước lãi Nợ 4212 / Có 4211, lỗ Nợ 4211 / Có 4212. Sau kết chuyển 4212 bằng 0.',
    nguon: 'Bảng cân đối tài khoản năm nay và năm trước, sổ nhật ký chung' },
  { so: 3, ten: 'Quỹ tiền mặt không âm',
    kiem: 'Sổ quỹ không âm ở bất kỳ ngày nào trong năm (không chỉ cuối năm), không chi trước thu trong ngày. Dư cuối năm khớp bảng cân đối TK 111 và biên bản kiểm kê quỹ.',
    nguon: 'Sổ quỹ tiền mặt, bảng cân đối tài khoản' },
  { so: 4, ten: 'Số dư ngân hàng khớp sao kê',
    kiem: 'Từng tài khoản ngân hàng (kể cả tài khoản ít dùng, ngoại tệ): số dư đầu kỳ, phát sinh, cuối kỳ từng tháng khớp sao kê; cuối năm khớp xác nhận số dư 31/12.',
    nguon: 'Sổ tiền gửi ngân hàng từng tài khoản, sao kê Excel' },
  { so: 5, ten: 'Tạm ứng 141 đã tất toán',
    kiem: 'Tạm ứng còn dư cuối năm phải có danh sách theo từng người và lý do. Người nhận tạm ứng là nhân viên có tên trên bảng lương; người ngoài công ty chuyển sang 1388 / 331.',
    nguon: 'Tổng hợp công nợ nhân viên hoặc sổ chi tiết TK 141, bảng lương' },
  { so: 6, ten: 'Phải thu khách hàng 131, phải thu khác 1388',
    kiem: 'TK 131 tách dư Nợ và dư Có; khách ứng trước (dư Có) phải có hợp đồng, việc đã xong thì đã xuất hóa đơn. 1388 tất toán cuối năm, còn dư phải giải trình. Tổng hợp công nợ khớp bảng cân đối.',
    nguon: 'Tổng hợp và chi tiết công nợ phải thu, sổ chi tiết TK 1388, bảng cân đối tài khoản' },
  { so: 7, ten: 'Phải trả người bán 331',
    kiem: 'Đối chiếu số dư từng nhà cung cấp; không để một nhà cung cấp hai bên dư hoặc nhiều mã. Không còn treo khoản thực tế đã trả bằng tiền mặt mà chưa trừ công nợ.',
    nguon: 'Tổng hợp và chi tiết công nợ phải trả, sổ quỹ tiền mặt' },
  { so: 8, ten: 'Ký quỹ, ký cược',
    kiem: 'Số dư ký quỹ (244 / 344 TT200; 1386 / 3386 TT133) theo từng đối tượng khớp hợp đồng ký quỹ, không dư sai bên, đặc biệt khoản khách hàng ký quỹ.',
    nguon: 'Sổ chi tiết các tài khoản (có cột đối tượng), bảng cân đối tài khoản' },
  { so: 9, ten: 'Hàng tồn kho khớp sổ cái',
    kiem: 'Tổng hợp nhập – xuất – tồn khớp bảng cân đối từng tài khoản 152 – 156. Không âm kho, không mã hàng số lượng 0 còn giá trị hoặc còn số lượng mà giá trị âm.',
    nguon: 'Tổng hợp tồn kho, sổ chi tiết vật tư hàng hóa, bảng cân đối tài khoản' },
  { so: 10, ten: 'Giá xuất kho, giá vốn',
    kiem: 'Đã tính giá xuất kho lần cuối. Mọi dòng bán hàng hóa có giá vốn; doanh số khớp phát sinh Có 511, giá vốn khớp phát sinh Nợ 632; xem lại mặt hàng bán dưới giá vốn.',
    nguon: 'Sổ chi tiết bán hàng, tổng hợp tồn kho, bảng cân đối tài khoản' },
  { so: 11, ten: 'Giá thành thành phẩm / công trình',
    kiem: '621 / 622 / 627 (hoặc 154 chi tiết TT133) cuối năm đã kết chuyển hết. Dở dang cuối kỳ trên bảng giá thành / lãi lỗ công trình khớp dư 154. Bảng tính giá thành đủ các kỳ; công trình đã có doanh thu không còn treo dở dang.',
    nguon: 'Bảng tính giá thành từng kỳ, lãi lỗ theo công trình, bảng cân đối tài khoản' },
  { so: 12, ten: 'CCDC, chi phí trả trước 242',
    kiem: 'Giá trị còn lại trên sổ CCDC cộng bảng chi phí trả trước khớp dư Nợ 242; phân bổ trong năm khớp phát sinh Có 242. Không tháng nào quên phân bổ; CCDC phân bổ không quá 36 tháng; tài sản từ 30 triệu là TSCĐ.',
    nguon: 'Sổ theo dõi CCDC, bảng tính phân bổ CCDC, bảng phân bổ chi phí trả trước, bảng cân đối tài khoản' },
  { so: 13, ten: 'TSCĐ 211 / 214',
    kiem: 'Nguyên giá khớp dư 211 (213); hao mòn lũy kế khớp dư Có 214; khấu hao trong năm khớp phát sinh Có 214; giá trị còn lại khớp 211 trừ 214. Không tháng nào quên trích; ô tô con trên 1,6 tỷ loại phần khấu hao vượt.',
    nguon: 'Sổ tài sản cố định, bảng tính khấu hao, bảng cân đối tài khoản' },
  { so: 14, ten: 'Khấu trừ thuế GTGT khớp tờ khai',
    kiem: 'Các kỳ đã có bút toán khấu trừ Nợ 33311 / Có 1331. Cuối năm dư 1331 khớp chỉ tiêu [43], 33311 khớp [40] của tờ khai tháng 12 / quý 4. Tổng bảng kê hóa đơn khớp 511 / 133 / 33311.',
    nguon: 'Bảng cân đối tài khoản, sổ nhật ký chung, tờ khai GTGT, bảng kê hóa đơn mua vào – bán ra' },
  { so: 15, ten: 'Lương, BHXH, quyết toán TNCN',
    kiem: 'Phát sinh Có 334 khớp bảng lương 12 tháng và chỉ tiêu thu nhập của quyết toán 05/QTT. 3383 / 3384 / 3386 khớp thông báo C12 tháng 12. Đủ bảng lương, bảng chấm công, hợp đồng lao động.',
    nguon: 'Sổ chi tiết TK 334 / 338, bảng lương 12 tháng, C12 tháng 12, tờ khai 05/QTT' },
  { so: 16, ten: 'Phân loại chi phí 641 / 642 / 632',
    kiem: 'Chi phí bán hàng, quản lý, giá vốn hạch toán đúng tài khoản. Khoản phạt, chi cá nhân, chi không hóa đơn chứng từ đã loại khỏi chi phí được trừ khi tính thuế TNDN.',
    nguon: 'Sổ nhật ký chung, sổ chi tiết các tài khoản' },
  { so: 17, ten: 'Vay, lãi vay 635, chênh lệch tỷ giá',
    kiem: 'Dư vay 341 theo từng đối tượng khớp hợp đồng / khế ước, tách ngắn hạn – dài hạn. Lãi vay có hợp đồng; vốn điều lệ góp thiếu thì loại lãi vay tương ứng; vay bên liên kết xét trần chi phí lãi vay. Đã đánh giá lại ngoại tệ cuối năm (413).',
    nguon: 'Sổ chi tiết TK 341 / 635, bảng cân đối tài khoản, hồ sơ góp vốn' },
  { so: 18, ten: 'Hóa đơn từ 5 triệu thanh toán không dùng tiền mặt',
    kiem: 'Hóa đơn mua vào từ 5 triệu đồng (đã gồm VAT; cộng cả nhiều hóa đơn cùng ngày của một nhà cung cấp) phải có chứng từ thanh toán không dùng tiền mặt — mốc 5 triệu áp dụng từ 01/07/2025, năm 2026 áp cả năm. Trả chậm qua năm sau phải có hợp đồng ghi thời hạn thanh toán.',
    nguon: 'Bảng kê hóa đơn mua vào, sổ chi tiết TK 331, sổ quỹ, sao kê' },
  { so: 19, ten: 'MST thu nhập cá nhân, người phụ thuộc',
    kiem: 'Mọi nhân viên có thu nhập đã có mã số thuế. Số người phụ thuộc tính giảm trừ trên bảng lương khớp danh sách đã đăng ký với cơ quan thuế.',
    nguon: 'Bảng lương, danh sách người phụ thuộc đã đăng ký' },
  { so: 20, ten: 'Kiểm tra dữ liệu trên phần mềm kế toán',
    kiem: 'Đã chạy chức năng kiểm tra, đối chiếu chứng từ – sổ sách của phần mềm và xử lý hết lỗi. Bảng cân đối tài khoản cân Nợ – Có, khớp sổ nhật ký chung, không còn chứng từ lệch.',
    nguon: 'Phần mềm kế toán, bảng cân đối tài khoản, sổ nhật ký chung' },
]

export const namHopLe = n => Number.isInteger(n) && n >= 2024 && n <= 2100

// Năm tài chính mở sẵn: từ tháng 10 là chuẩn bị cho năm đang chạy, trước đó là BCTC năm vừa qua. `homNay` = 'YYYY-MM-DD' giờ VN.
export function namMacDinh(homNay) {
  const [y, m] = String(homNay).split('-').map(Number)
  return m >= 10 ? y : y - 1
}

// Kiểm một lần đánh trạng thái (máy chủ gọi lại, không tin trình duyệt). Trả { ok, loi } hoặc { ok, tt, ghiChu }.
export function chuanHoaMuc(so, tt, ghiChu) {
  if (!Number.isInteger(so) || so < 1 || so > SO_MUC) return { ok: false, loi: 'Số mục không hợp lệ' }
  if (!Object.hasOwn(TRANG_THAI, tt)) return { ok: false, loi: 'Trạng thái không hợp lệ' }
  const g = String(ghiChu ?? '').replace(/\s+/g, ' ').trim().slice(0, GHI_CHU_TOI_DA)
  if (CAN_GHI_CHU.has(tt) && !g) return { ok: false, loi: `"${TRANG_THAI[tt]}" phải ghi chú lý do` }
  return { ok: true, tt, ghiChu: g }
}

const ttCua = (muc, so) => {
  const t = muc?.[so]?.tt
  return Object.hasOwn(TRANG_THAI, t || '') ? t : 'chua'
}

// Đếm 20 mục theo trạng thái. `xong` = Đạt + Không áp dụng.
export function demTrangThai(muc) {
  const d = { chua: 0, dang_xl: 0, dat: 0, khong_dat: 0, kad: 0 }
  for (let so = 1; so <= SO_MUC; so++) d[ttCua(muc, so)]++
  return { ...d, xong: d.dat + d.kad }
}

// Được nghiệm thu khi cả 20 mục ở Đạt / Không áp dụng. `con` = các mục chưa xong.
export function coTheNghiemThu(muc) {
  const con = []
  for (let so = 1; so <= SO_MUC; so++) if (!XONG.has(ttCua(muc, so))) con.push(so)
  return { duoc: con.length === 0, con }
}

// Tình trạng cả bảng để tô màu / lọc: chưa làm · đang làm · đủ 20 mục chờ TP · đã nghiệm thu.
export function tinhTrangBang(bang) {
  if (bang?.nghiem_thu_luc) return 'da_nt'
  const d = demTrangThai(bang?.muc)
  if (d.xong === SO_MUC) return 'cho_nt'
  return d.chua === SO_MUC ? 'chua' : 'dang'
}
export const TEN_TINH_TRANG = { chua: 'Chưa làm', dang: 'Đang kiểm', cho_nt: 'Chờ nghiệm thu', da_nt: 'Đã nghiệm thu' }

// Tổng hợp một nhóm công ty (một nhân viên / một phòng / toàn công ty). ds = [{ muc, nghiem_thu_luc }] — công ty chưa mở bảng
// truyền {} (tính đủ 20 mục "Chưa kiểm").
export function tongHop(ds) {
  const r = { soCty: 0, daNghiemThu: 0, choNghiemThu: 0, dangKiem: 0, chuaLam: 0, mucXong: 0, tongMuc: 0, khongDat: 0 }
  for (const b of ds || []) {
    const d = demTrangThai(b?.muc)
    const t = tinhTrangBang(b)
    r.soCty++; r.tongMuc += SO_MUC; r.mucXong += d.xong; r.khongDat += d.khong_dat
    if (t === 'da_nt') r.daNghiemThu++
    else if (t === 'cho_nt') r.choNghiemThu++
    else if (t === 'dang') r.dangKiem++
    else r.chuaLam++
  }
  r.pctNghiemThu = r.soCty ? Math.round(r.daNghiemThu / r.soCty * 100) : 0
  r.pctMuc = r.tongMuc ? Math.round(r.mucXong / r.tongMuc * 100) : 0
  return r
}

// Công ty có thuộc đợt kiểm tra không (anh chốt 14/12/2026): hộ kinh doanh không lập BCTC, công ty chỉ dùng Dịch vụ khác không làm
// sổ sách, công ty đã ngưng dịch vụ → loại. Trả null khi thuộc đợt, hoặc chuỗi lý do.
export function lyDoNgoaiDot(cty, { dvkOnly = false, ngung = false } = {}) {
  if (!cty) return 'Không tìm thấy công ty'
  if (cty.is_hkd === true) return 'Hộ kinh doanh không lập BCTC năm'
  if (dvkOnly || cty.report_type === 'khac') return 'Công ty chỉ dùng Dịch vụ khác'
  if (ngung || cty.is_active === false || cty.status === 'inactive') return 'Công ty đã ngưng dịch vụ'
  return null
}

// Việc trên Checklist cần nhắc "chưa nghiệm thu 20 mục" (chỉ cảnh báo, không chặn — anh chốt 14/12/2026).
export const laViecBctcNam = ten => /bctc\s*năm|báo cáo tài chính\s*năm/i.test(String(ten || ''))
// Việc BCTC năm nằm ở checklist tháng 1–6 của năm sau → năm tài chính = năm checklist − 1.
export const namBctcCuaChecklist = namChecklist => namChecklist - 1

// Thêm một dòng nhật ký, giữ 200 dòng mới nhất.
export function themNhatKy(nhatKy, dong) {
  return [...(Array.isArray(nhatKy) ? nhatKy : []), dong].slice(-200)
}

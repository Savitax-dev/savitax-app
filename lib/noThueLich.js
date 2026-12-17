// KHI NÀO CẦN TRA NỢ THUẾ một công ty — quy tắc duy nhất (chốt 30/10/2026), dùng chung cho:
//   lib/noThueBuoc.js (tra kèm cuối lượt đồng bộ tờ khai) · /api/admin/tokhai/tu-dong (danh sách
//   cần quét) · /api/admin/tokhai/no-thue (màn Nợ thuế, nút "Tra nợ ngay").
// Hàm THUẦN — kiểm bằng scripts/test-no-thue-lich.mjs.
//
//   Chưa tra lần nào                     → tra một lần để biết có nợ không
//   Có khoản ĐÃ QUÁ HẠN                  → mỗi ngày một lần, tới khi hết khoản quá hạn
//   Chỉ còn khoản CHƯA TỚI HẠN           → chờ tới qua hạn khoản đó (lúc ấy nó thành "quá hạn" ở trên)
//   Không nợ                             → sau mỗi HẠN NỘP TỜ KHAI của công ty (nợ mới chỉ phát sinh
//                                          khi tới hạn mà chưa nộp tiền), chậm nhất 30 ngày
//   Lần tra gần nhất bị LỖI              → thử lại sau 4 giờ
//   Nợ đều đã NỘP ĐƠN GIA HẠN (đánh dấu) → không nhắc, không tra tới hết hạn gia hạn; quá thì như trên
//   Chỉ còn khoản ĐÃ NỘP qua ngân hàng, cơ quan thuế CHƯA HẠCH TOÁN → không nhắc; tra lại sau 3 ngày
//                                          xem khoản đã rời cổng chưa
//   Chỉ còn khoản ĐỦ TIỀN NỘP THỪA để bù, hoặc CHUYÊN VIÊN BÁO ĐÃ NỘP → như trên (không nhắc, 3 ngày tra lại)
//
// ⚠ ĐÃ NỘP TẠI NHTM (sửa 04/11/2026): cổng vẫn để khoản khách đã nộp qua ngân hàng trong mục "còn phải
// nộp" (thường nhóm IV. chờ xử lý) tới khi cơ quan thuế hạch toán, cột "Đã nộp tại NHTM" = số tiền. Số
// CÒN NỢ của một khoản = số tiền − đã nộp NHTM (`conNoKhoan`) — đừng lấy thẳng `soTien`.
//
// ⚠ NỘP THỪA / TẠM NỘP (quy tắc gốc 06/11/2026): tiền khách đã nộp mà cổng chưa bù vào khoản phải nộp nằm ở
// Mục II phần B ("Tạm nộp/nộp thừa") — mẫu thật Mẫu A (nộp đúng số tiền 29/10), Mẫu B (thừa kỳ
// trước). Phần B CÙNG TIỂU MỤC bù cho khoản phần A, khoản hạn sớm trước (`apCanTru`). Khác tiểu mục
// không tự bù (thường phải làm thủ tục riêng). Phần B có thể CHÍNH LÀ tiền đã ghi ở cột "Đã nộp tại NHTM"
// (mẫu thật Mẫu C, Mẫu D) — nên phải TRỪ phần NHTM khỏi phần B trước, không cộng hai lần.
//
// BÁO ĐÃ NỘP (sql/71 tax_debt_paid_marks): cổng chưa hiện gì thì Nhân viên đánh dấu kèm ngày nộp. Dấu có
// hiệu lực `NGAY_HIEU_LUC_BAO_NOP` ngày kể từ ngày nộp; quá mà khoản vẫn còn trên cổng thì nợ trở lại.
//
// MST: kết quả tra phải đúng MST công ty (`cungMst`). Đã gặp 4 lần cổng trả dữ liệu công ty khác khi tra
// song song — lib/noThueBuoc.js không lưu, lib/noThueDuLieu.js bỏ qua các lần đã lưu nhầm.
//
// "Quá hạn" = hạn nộp < hôm nay (giờ VN): ngày hạn vẫn còn nộp được. Khoản gia hạn tính theo hạn mới.

export const GIO_THU_LAI_KHI_LOI = 4
export const NGAY_TOI_DA_KHONG_NO = 30
export const NGAY_TRA_LAI_CHO_HACH_TOAN = 3
export const NGAY_HIEU_LUC_BAO_NOP = 10

// Hai MST cùng một đơn vị? Bỏ khoảng trắng và đuôi chi nhánh. Chỉ SO khi cả hai bên đều là MST 10 số:
// thiếu một bên (cổng không ghi), hoặc hộ kinh doanh lưu CCCD 12 số trong khi cổng trả MST 10 số → không
// kết luận được, coi như khớp (Savitax sửa 17/12/2026 — bản gốc so thẳng nên hộ lưu CCCD luôn bị loại).
const gocMst = s => String(s || '').replace(/\s/g, '').split('-')[0]
const laMst10 = s => /^\d{10}$/.test(gocMst(s))
export const soDuocMst = (a, b) => laMst10(a) && laMst10(b)
export const cungMst = (a, b) => !soDuocMst(a, b) || gocMst(a) === gocMst(b)

// Số còn nợ thật của một khoản Mục II = số tiền − phần đã nộp tại ngân hàng (chưa hạch toán).
export const conNoKhoan = k => Math.max(0, (Number(k.soTien) || 0) - (Number(k.daNopNHTM) || 0))
// Khoản đã nộp đủ qua ngân hàng, chỉ chờ cơ quan thuế hạch toán.
export const choHachToan = k => (Number(k.soTien) || 0) > 0 && conNoKhoan(k) === 0

// Số còn nợ sau khi trừ cả phần nộp thừa bù được và dấu báo đã nộp (trường do `apCanTru` gắn).
export const conNoThat = k => (k.daBaoNop ? 0 : Math.max(0, conNoKhoan(k) - (Number(k.canTru) || 0)))

const congNgay = (s, n) => new Date(new Date(s + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10)
export const hanBaoNop = ngayNop => congNgay(ngayNop, NGAY_HIEU_LUC_BAO_NOP)

export const ngayVNCua = iso => new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString().slice(0, 10)
const dd_mm = s => `${s.slice(8, 10)}/${s.slice(5, 7)}`
const cachNgay = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5)

// ── Gia hạn do nhân viên đánh dấu (bảng tax_debt_extensions, sql/71) ──────────
// Một dấu khớp khoản nợ theo ĐÚNG "ID khoản phải nộp" của cổng, hoặc — với khoản chưa hiện trên
// cổng lúc đánh dấu — theo kỳ ('Q4/2026', '10/2026') + nhóm thuế (trống = mọi loại của kỳ đó).
// Khoản được gia hạn coi như có HẠN MỚI = han_moi: chưa tới hạn mới thì không nhắc, không tra hằng
// ngày; qua hạn mới mà khoản vẫn còn trên cổng thì thành quá hạn như thường — tự nhắc lại.
export function nhomThue(maTieuMuc) {
  const n = +maTieuMuc
  if (n >= 1701 && n <= 1705) return 'GTGT'
  if (n >= 1051 && n <= 1059) return 'TNDN'
  if (n >= 1001 && n <= 1049) return 'TNCN'
  return null
}

export function khopGiaHan(k, e) {
  if (e.id_khoan) return e.id_khoan === k.idKhoan
  // Cổng ghi kỳ dạng '00/Q2/2026' — so phần đuôi với 'Q2/2026' / '09/2026'.
  return !!e.ky_thue && String(k.kyThue || '').endsWith(e.ky_thue)
    && (!e.nhom_thue || nhomThue(k.maTieuMuc) === e.nhom_thue)
}

// Gắn dấu gia hạn (nếu có) vào từng khoản: giaHanDen, giaHanId và HẠN HIỆU LỰC = max(hạn cổng, hạn mới).
export function apDungGiaHan(khoan, giaHan = []) {
  return khoan.map(k => {
    const e = giaHan.filter(x => khopGiaHan(k, x)).sort((a, b) => b.han_moi.localeCompare(a.han_moi))[0]
    const hanHieuLuc = e && (!k.hanNop || e.han_moi > k.hanNop) ? e.han_moi : k.hanNop
    return { ...k, giaHanDen: e?.han_moi || null, giaHanId: e?.id || null, hanHieuLuc }
  })
}

// Các khoản phần A, gắn thêm: daBaoNop (ngày nộp, dấu còn hiệu lực) / baoNopHetHieuLuc (dấu đã quá hạn) /
// baoNopId, canTru (phần nộp thừa cùng tiểu mục bù được). Giữ nguyên thứ tự khoản của cổng.
// daNop: các dấu báo đã nộp chưa gỡ của công ty { id, id_khoan, ngay_nop }.
export function apCanTru(muc2, homNay, daNop = []) {
  const ds = muc2 || []
  const khoan = ds.filter(k => k.phan === 'A').map(k => {
    const d = k.idKhoan ? daNop.find(x => x.id_khoan === k.idKhoan && x.ngay_nop <= homNay) : null
    const conHieuLuc = !!d && homNay <= hanBaoNop(d.ngay_nop)
    return { ...k, canTru: 0, daBaoNop: conHieuLuc ? d.ngay_nop : null, baoNopHetHieuLuc: d && !conHieuLuc ? d.ngay_nop : null, baoNopId: d?.id || null }
  })
  // Phần B dùng bù được của từng tiểu mục = phần B − phần đã ghi ở cột NHTM (có thể là cùng một khoản tiền).
  const con = new Map()
  for (const k of ds) if (k.phan === 'B') con.set(k.maTieuMuc, (con.get(k.maTieuMuc) || 0) + (Number(k.soTien) || 0))
  for (const k of khoan) {
    if (con.has(k.maTieuMuc)) con.set(k.maTieuMuc, con.get(k.maTieuMuc) - Math.min(Number(k.soTien) || 0, Number(k.daNopNHTM) || 0))
  }
  // Khoản đã báo nộp không cần bù; còn lại hạn sớm trước.
  const canBu = khoan.filter(k => !k.daBaoNop && conNoKhoan(k) > 0)
    .sort((a, b) => String(a.hanNop || '9').localeCompare(String(b.hanNop || '9')))
  for (const k of canBu) {
    const bu = Math.min(conNoKhoan(k), Math.max(0, con.get(k.maTieuMuc) || 0))
    if (!bu) continue
    k.canTru = bu
    con.set(k.maTieuMuc, con.get(k.maTieuMuc) - bu)
  }
  return khoan
}

// Mục I theo tiểu mục, trừ phần không còn là nợ của các khoản cùng tiểu mục: đã nộp NH, bù nộp thừa, báo
// đã nộp. Cổng có thể trả nhiều dòng cùng tiểu mục, và Mục I có khi đã tự bù (Mẫu B: còn phải nộp 0) —
// nên trừ dần, không quá số Mục I đang ghi. → { theoLoai, tong (còn phải nộp thật) }
export function truMucI(muc1, khoan) {
  const dem = new Map()
  const cong = (tm, f, v) => { const o = dem.get(tm) || { nh: 0, bu: 0, bao: 0 }; o[f] += v; dem.set(tm, o) }
  for (const k of khoan) {
    cong(k.maTieuMuc, 'nh', Math.min(Number(k.soTien) || 0, Number(k.daNopNHTM) || 0))
    if (k.daBaoNop) cong(k.maTieuMuc, 'bao', conNoKhoan(k))
    else cong(k.maTieuMuc, 'bu', Number(k.canTru) || 0)
  }
  const theoLoai = (muc1 || []).map(r => {
    const o = dem.get(r.maTieuMuc) || { nh: 0, bu: 0, bao: 0 }
    let con = Math.max(0, r.conPhaiNop)
    const lay = f => { const v = Math.min(con, o[f]); o[f] -= v; con -= v; return v }
    const choHachToan = lay('nh'), choBuTru = lay('bu'), baoNop = lay('bao')
    return { ...r, conPhaiNop: r.conPhaiNop - choHachToan - choBuTru - baoNop, choHachToan, choBuTru, baoNop }
  })
  return { theoLoai, tong: theoLoai.reduce((t, r) => t + Math.max(0, r.conPhaiNop), 0) }
}

// Tình trạng nợ TÍNH LẠI theo hôm nay từ các khoản Mục II phần A của lần tra thành công gần nhất —
// khoản "chưa tới hạn" lúc tra có thể đã thành "quá hạn" từ hôm đó tới giờ.
// giaHan: các dấu gia hạn CÒN HIỆU LỰC (chưa gỡ) của công ty. daNop: các dấu báo đã nộp chưa gỡ.
export function tinhTrangNo(lanOk, homNay, giaHan = [], daNop = []) {
  if (!lanOk) return { loai: 'chua_tra', tongQuaHan: 0, tongChoHachToan: 0, tongChoBuTru: 0, tongBaoNop: 0, hanGanNhat: null }
  const tatCa = apCanTru(lanOk.muc2, homNay, daNop)
  // Khoản không còn là nợ: đã nộp đủ tại ngân hàng / đủ tiền nộp thừa bù / Nhân viên báo đã nộp.
  const daNopNH = tatCa.filter(choHachToan)
  const tongChoHachToan = tatCa.reduce((t, k) => t + Math.min(Number(k.soTien) || 0, Number(k.daNopNHTM) || 0), 0)
  const tongChoBuTru = tatCa.reduce((t, k) => t + k.canTru, 0)
  const baoNop = tatCa.filter(k => k.daBaoNop)
  const tongBaoNop = baoNop.reduce((t, k) => t + conNoKhoan(k), 0)
  const conNo = tatCa.filter(k => conNoThat(k) > 0)
  // Cổng tự ghi "gia hạn" (chưa có mẫu thật — dò chữ) → không có ngày, bỏ khỏi phần tính nợ.
  const congGhiGiaHan = conNo.filter(k => k.giaHan)
  const khoan = apDungGiaHan(conNo.filter(k => !k.giaHan), giaHan)
  const quaHan = khoan.filter(k => k.hanHieuLuc && k.hanHieuLuc < homNay)
  const chuaToi = khoan.filter(k => !k.hanHieuLuc || k.hanHieuLuc >= homNay)
  // Chỉ tính "đang gia hạn" khi hạn mới THẬT SỰ lùi hạn của cổng (nhập sớm hơn hạn cổng là vô nghĩa).
  const dangGiaHan = chuaToi.filter(k => k.giaHanDen && k.hanHieuLuc === k.giaHanDen && k.giaHanDen >= homNay)
  const tongQuaHan = quaHan.reduce((t, k) => t + conNoThat(k), 0)
  const hanGanNhat = chuaToi.map(k => k.hanHieuLuc).filter(Boolean).sort()[0] || null
  // Còn phải nộp theo Mục I > 0 mà Mục II không có khoản nào (cổng chưa tách) → coi như còn nợ, xem
  // như quá hạn để tiếp tục theo dõi — thà tra thừa còn hơn bỏ sót.
  const conPhaiNop = Number(lanOk.tong_con_phai_nop || 0)
  const chung = { tongChoHachToan, tongChoBuTru, tongBaoNop }
  if (quaHan.length || (!tatCa.length && conPhaiNop > 0)) {
    return { loai: 'qua_han', tongQuaHan: tongQuaHan || conPhaiNop, hanGanNhat, ...chung }
  }
  // Còn nợ nhưng đều đang trong hạn gia hạn → không nhắc; ngày cần xem lại = hạn gia hạn sớm nhất.
  if (dangGiaHan.length || congGhiGiaHan.length) {
    return { loai: 'gia_han', tongQuaHan: 0, hanGanNhat: dangGiaHan.map(k => k.giaHanDen).sort()[0] || null, ...chung }
  }
  if (chuaToi.length) return { loai: 'chua_toi_han', tongQuaHan: 0, hanGanNhat, ...chung }
  if (baoNop.length) return { loai: 'da_bao_nop', tongQuaHan: 0, hanGanNhat: null, ...chung }
  if (tongChoBuTru > 0) return { loai: 'cho_bu_tru', tongQuaHan: 0, hanGanNhat: null, ...chung }
  if (daNopNH.length) return { loai: 'cho_hach_toan', tongQuaHan: 0, hanGanNhat: null, ...chung }
  return { loai: 'khong_no', tongQuaHan: 0, hanGanNhat: null, ...chung }
}

// lanOk   : lần tra THÀNH CÔNG gần nhất { checked_at, tong_con_phai_nop, muc2 } hoặc null
// lanCuoi : lần tra gần nhất bất kể kết quả { checked_at, ok } hoặc null
// cacHanNop: các hạn nộp tờ khai (YYYY-MM-DD) của công ty — từ tax_obligations
// → { can: boolean, lyDo: string|null }
export function canTraNo({ lanOk, lanCuoi, cacHanNop = [], giaHan = [], daNop = [], homNay, bayGio = Date.now() }) {
  if (lanCuoi && !lanCuoi.ok
      && bayGio - new Date(lanCuoi.checked_at).getTime() < GIO_THU_LAI_KHI_LOI * 3600e3) {
    return { can: false, lyDo: null }
  }
  if (!lanOk) return { can: true, lyDo: 'Chưa tra nợ thuế lần nào' }

  const ngayTra = ngayVNCua(lanOk.checked_at)
  if (ngayTra >= homNay) return { can: false, lyDo: null }     // hôm nay tra rồi

  const tt = tinhTrangNo(lanOk, homNay, giaHan, daNop)
  if (tt.loai === 'qua_han') return { can: true, lyDo: 'Đang nợ thuế quá hạn — xem đã nộp chưa' }
  // Chưa tới hạn / đang trong hạn gia hạn: chưa cần tra — qua hạn thì thành 'qua_han' ở trên.
  if (tt.loai === 'chua_toi_han' || tt.loai === 'gia_han') return { can: false, lyDo: null }
  // Chỉ còn khoản đã nộp, chờ cổng cập nhật: tra lại sau vài ngày xem cổng đã gạch khoản đó chưa.
  const lyDoCho = {
    cho_hach_toan: 'Đã nộp qua ngân hàng — xem cơ quan thuế đã hạch toán chưa',
    cho_bu_tru: 'Đủ tiền nộp thừa để bù — xem cơ quan thuế đã bù trừ chưa',
    da_bao_nop: 'Nhân viên báo đã nộp — xem cổng đã cập nhật chưa',
  }[tt.loai]
  if (lyDoCho) {
    return cachNgay(ngayTra, homNay) >= NGAY_TRA_LAI_CHO_HACH_TOAN ? { can: true, lyDo: lyDoCho } : { can: false, lyDo: null }
  }

  // Không nợ: có hạn nộp tờ khai nào ĐÃ QUA kể từ lần tra (hạn ≥ ngày tra và < hôm nay)?
  const hanDaQua = cacHanNop.filter(h => h >= ngayTra && h < homNay).sort()
  if (hanDaQua.length) {
    return { can: true, lyDo: `Đã qua hạn nộp ${dd_mm(hanDaQua[hanDaQua.length - 1])} — tra nợ mới phát sinh` }
  }
  if (cachNgay(ngayTra, homNay) >= NGAY_TOI_DA_KHONG_NO) {
    return { can: true, lyDo: `${cachNgay(ngayTra, homNay)} ngày chưa tra nợ thuế` }
  }
  return { can: false, lyDo: null }
}

// "Đã giải quyết xong": lần tra mới nhất hết quá hạn, mà một lần tra TRƯỚC đó còn quá hạn.
// lichSu: các lần tra THÀNH CÔNG, cũ → mới, mỗi lần { checked_at, tong_qua_han }.
// → ngày (ISO) lần tra đầu tiên thấy hết nợ quá hạn, hoặc null.
export function ngayGiaiQuyet(lichSu) {
  if (!lichSu.length || Number(lichSu[lichSu.length - 1].tong_qua_han) > 0) return null
  for (let i = lichSu.length - 1; i > 0; i--) {
    if (Number(lichSu[i - 1].tong_qua_han) > 0) return lichSu[i].checked_at
  }
  return null
}

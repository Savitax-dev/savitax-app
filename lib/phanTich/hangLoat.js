// Kiểm tra hàng loạt (Soát xét báo cáo → Hồ sơ dữ liệu, anh yêu cầu 29/11/2026): trỏ MỘT lần vào thư mục của một nhân sự
// (hoặc cả phòng) → app tự tìm các thư mục công ty bên trong, ghép với danh sách công ty, rồi kiểm kê từng công ty bằng đúng
// bộ máy của màn Hồ sơ dữ liệu (quetCongTy → docToKhaiCuaNam / docBangKeCuaNam → kiemKeNam). CHỈ ĐỌC.
//
// Hàm ở đây thuần (nhận tay cầm thư mục theo giao diện FileSystemDirectoryHandle) — chạy được cả trong bộ kiểm Node.
import { chuanHoaTen, boSoThuTu } from '../tokhaiThuMuc.js'
import { namCuaThuMuc } from './thuMuc.js'

const HO_SO = chuanHoaTen('HỒ SƠ KẾ TOÁN')

async function thuMucCon(tay) {
  const ds = []
  for await (const [ten, t] of tay.entries()) if (t.kind === 'directory' && !ten.startsWith('.')) ds.push([ten, t])
  return ds
}

// Thư mục CÔNG TY = bên trong có "2. HỒ SƠ KẾ TOÁN" hoặc có thư mục năm ("Năm 2026", "2026"…).
export const laTenThuMucCongTy = cacCon => cacCon.some(ten => chuanHoaTen(boSoThuTu(ten)) === HO_SO || namCuaThuMuc(ten) != null)

// Tìm các thư mục công ty dưới thư mục đã trỏ. Trỏ thư mục nhân sự → các con là công ty; trỏ thư mục phòng → xuống thêm một
// tầng (thư mục từng nhân sự). Trỏ thẳng một thư mục công ty → chính nó. Thư mục con mở lỗi thì ghi vào `boQua`, không dừng.
// Trả { congTy: [{ tay, ten, duongDan: [...] }], boQua: [{ ten, lyDo }] }
export async function timThuMucCongTy(goc, { sauToiDa = 2 } = {}) {
  const congTy = [], boQua = []
  async function di(tay, duongDan, sau) {
    let con
    try { con = await thuMucCon(tay) } catch (e) { boQua.push({ ten: duongDan.join(' \\ '), lyDo: e?.name === 'NotFoundError' ? 'không mở được (đổi tên / đường dẫn quá dài)' : e?.message || 'lỗi mở thư mục' }); return }
    if (laTenThuMucCongTy(con.map(([ten]) => ten))) { congTy.push({ tay, ten: tay.name, duongDan }); return }
    if (sau >= sauToiDa || !con.length) { if (duongDan.length > 1) boQua.push({ ten: duongDan.join(' \\ '), lyDo: 'không thấy "2. HỒ SƠ KẾ TOÁN" hay thư mục năm' }); return }
    for (const [ten, t] of con) await di(t, [...duongDan, ten], sau + 1)
  }
  await di(goc, [goc.name], 0)
  congTy.sort((a, b) => a.duongDan.join('/').localeCompare(b.duongDan.join('/'), 'vi', { numeric: true }))
  return { congTy, boQua }
}

// ── Ghép thư mục ↔ công ty ───────────────────────────────────────────────────

const mstChuan = m => String(m || '').replace(/\D/g, '').replace(/^0+/, '')
const maChuan = m => chuanHoaTen(m).replace(/[^A-Z0-9]/g, '')

// Mã KH trong tên thư mục kỳ / file tải từ phân hệ Tờ khai: BAOCAOTHUE_Q1_2026_JVG, TK_GTGT_Q3.2026_JVG.xml, BAOCAOTHUE_PS0412_2026_ABC
export function maKhTuTen(ten) {
  const s = String(ten || '').replace(/\.[a-z0-9]+$/i, '')
  const m = s.match(/^BAOCAOTHUE_[A-Z0-9]+_20\d\d_([A-Z0-9]+)/i) || s.match(/^(?:TK|TBCN|TBTN)_[A-Z0-9]+_[A-Z0-9]+\.20\d\d_([A-Z0-9]+)/i)
  return m ? maChuan(m[1]) : null
}

// Phiếu đông nhất (bỏ rỗng) — khoá thắng phải hơn hẳn khoá thứ hai mới tính
function nhieuNhat(ds) {
  const dem = new Map()
  for (const x of ds) if (x) dem.set(x, (dem.get(x) || 0) + 1)
  const xep = [...dem.entries()].sort((a, b) => b[1] - a[1])
  return xep.length && (xep.length === 1 || xep[0][1] > xep[1][1]) ? xep[0][0] : null
}

// dsCty: danh sách công ty máy chủ trả (đã lọc phạm vi). mstTk: MST trên các tờ khai đọc được. tenKy: tên thư mục kỳ / file
// trong bộ báo cáo. Thứ tự tin cậy: MST tờ khai → mã KH trong tên thư mục kỳ / file → tên thư mục công ty.
// Trả { cty, cach: 'mst'|'ma_kh'|'ten'|null, mst } — cty null khi không ghép được hoặc ghép ra nhiều công ty.
export function ghepCongTy({ tenThuMuc, mstTk = [], tenKy = [] }, dsCty) {
  const mst = nhieuNhat(mstTk.map(mstChuan))
  if (mst) {
    const ds = dsCty.filter(c => mstChuan(c.mst) === mst)
    if (ds.length === 1) return { cty: ds[0], cach: 'mst', mst }
  }
  const ma = nhieuNhat(tenKy.map(maKhTuTen))
  if (ma) {
    const ds = dsCty.filter(c => maChuan(c.maKH) === ma)
    if (ds.length === 1) return { cty: ds[0], cach: 'ma_kh', mst }
  }
  // Tên thư mục bỏ số thứ tự: "7. 355 DECOR" → 355DECOR; "3. .JVG THÚ Y" → JVGTHUY
  const t = maChuan(boSoThuTu(String(tenThuMuc || '').replace(/^[\s.]+/, '')))
  if (t.length >= 3) {
    let ds = dsCty.filter(c => maChuan(c.maKH) === t)
    if (!ds.length) ds = dsCty.filter(c => c.maKH && maChuan(c.maKH).length >= 3 && (t.startsWith(maChuan(c.maKH)) || t.includes(maChuan(c.maKH))))
    if (!ds.length && t.length >= 5) ds = dsCty.filter(c => maChuan(c.ten).includes(t))
    if (ds.length === 1) return { cty: ds[0], cach: 'ten', mst }
  }
  return { cty: null, cach: null, mst }
}

// Tên thư mục kỳ + tên file trong bộ báo cáo của một năm đã quét (đầu vào cho ghepCongTy)
export function tenTrongBoBaoCao(qn) {
  const ra = []
  for (const k of qn?.boBaoCao?.ky || []) {
    ra.push(k.ten)
    for (const ds of Object.values(k.vung || {})) for (const t of ds || []) ra.push(t.ten)
  }
  return ra
}

// ── Tóm tắt một công ty cho bảng tổng hợp ────────────────────────────────────

const TT_XAU = ['thieu', 'mot_phan']
// kk = kiemKeNam(...). Trả { soThieu, soCho, thieu: [chuỗi], canXem }
export function tomTatKiemKe(kk) {
  if (!kk) return null
  const o = kk.luoi.flatMap(l => l.o)
  return {
    soThieu: o.filter(x => TT_XAU.includes(x.tt)).length,
    soCho: o.filter(x => x.tt === 'cho').length,
    thieu: kk.oTong.thieuO,
    canXem: kk.oTong.canXem,
  }
}

// Chạy `viec` cho từng phần tử, tối đa `song` việc cùng lúc (Drive chậm ở lần đọc đầu — chờ song song đỡ lâu)
export async function chayGioiHan(ds, song, viec) {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(song, ds.length) }, async () => { while (i < ds.length) { const k = i++; await viec(ds[k], k) } }))
}



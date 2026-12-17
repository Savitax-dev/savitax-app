'use client'
// Ghi file tờ khai xuống đĩa máy nhân viên — Phân hệ Tờ khai, GĐ 6.
//
// Dùng File System Access API: nhân viên trỏ thẳng vào thư mục CỦA TỪNG CÔNG TY, trình duyệt nhớ
// quyền ghi, lần sau khỏi chọn lại. Từ đó app tự đi xuống đúng năm rồi ghi file.
//
// CÂY THƯ MỤC THẬT của Savitax (ví dụ THỊNH PHÁT):
//   G:\Shared drives\12. SAVITAX - PHÒNG NGHIỆP VỤ GRAND\Huỳnh Thị Mỹ Lệ\
//      3.THỊNH PHÁT\                                  ⇦ NHÂN VIÊN TRỎ VÀO ĐÂY, một lần
//         2. HỒ SƠ KẾ TOÁN\ Năm 2026\ 7. BỘ BÁO CÁO\  ← app tự đi tiếp
//
// ⚠ CỐ Ý KHÔNG DÒ TỰ ĐỘNG. Bản trước có dò thư mục công ty theo tên, anh bỏ (28/09): một nhân viên
// không phụ trách nhiều công ty tới mức phải dò, mà dò thì vừa chậm (quét cả cây trên Google Drive)
// vừa có ngày khớp nhầm — ghi tờ khai công ty này vào thư mục công ty kia là hỏng việc thật.
// Người chọn thì không bao giờ nhầm.
//
// Trỏ vào THƯ MỤC CÔNG TY chứ không phải thư mục 'Năm ...' hay '7. BỘ BÁO CÁO': một lượt tải trải
// nhiều kỳ là trải nhiều năm, app phải tự chọn được năm.
//
// Tay cầm thư mục KHÔNG lưu được ra chuỗi — phải lưu nguyên đối tượng vào IndexedDB, localStorage
// không nhận. Đó là lý do file này có một mẩu IndexedDB tự viết.

import { moTheoDuongDan, moThuMuc, ghiFile, THU_MUC_TAO_SAN, THU_MUC_GNT, laCungThuMuc, chuanHoaTen, boSoThuTu } from './tokhaiThuMuc.js'

const TEN_KHO = 'savitax-tokhai'
const TEN_BANG = 'tay-cam'
const khoaCty = clientId => 'thu-muc-cty:' + clientId

const TANG_HO_SO = 'HỒ SƠ KẾ TOÁN'
const TANG_BO_BAO_CAO = 'BỘ BÁO CÁO'
const TEN_TAO_BO_BAO_CAO = '7. BỘ BÁO CÁO'
const tenNam = nam => `Năm ${nam}`

// Tên thư mục năm → '2026' ; không phải thư mục năm → null.
// Nhân viên đặt nhiều kiểu (dò ổ G: 31/10/2026): 'NĂM 2026' (262), '2026' (144), 'Năm 2026' (103), '1. NĂM 2026',
// 'NĂM_2026', 'Nam 2026'. Trước đây chỉ nhận tên có chữ "Năm" → công ty đặt '2026' bị tạo thêm 'Năm 2026' bên cạnh.
// Chỉ nhận số năm ĐỨNG MỘT MÌNH (có hoặc không chữ "Năm"): '2026 - Test BCT', '2025-2026' KHÔNG phải thư mục năm.
export function namCuaTen(ten) {
  // Bỏ số thứ tự đầu tên ('1. NĂM 2026') — chỉ số 1–2 chữ số; boSoThuTu cắt cả '2025-' của '2025-2026'
  const s = String(ten || '').normalize('NFC').replace(/^\s*\d{1,2}\s*[.)\-]\s*/, '').trim()
  const m = s.match(/^(?:n[ăa]m[\s_.-]*)?(20\d\d)$/i)
  return m ? m[1] : null
}

// Thư mục năm có sẵn trong `cha`; chưa có thì tạo 'Năm <năm>'. Có cả 'Năm 2026' lẫn '2026' thì ưu tiên tên có chữ "Năm".
async function moThuMucNam(cha, nam) {
  let chiSo = null
  for await (const [ten, tay] of cha.entries()) {
    if (tay.kind !== 'directory' || namCuaTen(ten) !== String(nam)) continue
    if (/n[ăa]m/i.test(ten.normalize('NFC'))) return tay
    chiSo = chiSo || tay
  }
  return chiSo || cha.getDirectoryHandle(tenNam(nam), { create: true })
}

export function coHoTro() {
  return typeof window !== 'undefined'
    && typeof window.showDirectoryPicker === 'function'
    && typeof indexedDB !== 'undefined'
}

// ── Nhớ tay cầm thư mục qua IndexedDB ────────────────────────────────────────

function moKho() {
  return new Promise((giaiQuyet, tuChoi) => {
    const yc = indexedDB.open(TEN_KHO, 1)
    yc.onupgradeneeded = () => {
      if (!yc.result.objectStoreNames.contains(TEN_BANG)) yc.result.createObjectStore(TEN_BANG)
    }
    yc.onsuccess = () => giaiQuyet(yc.result)
    yc.onerror = () => tuChoi(yc.error || new Error('Không mở được kho IndexedDB'))
  })
}

function lamViecKho(cheDo, viec) {
  return moKho().then(kho => new Promise((giaiQuyet, tuChoi) => {
    const gd = kho.transaction(TEN_BANG, cheDo)
    const yc = viec(gd.objectStore(TEN_BANG))
    yc.onsuccess = () => giaiQuyet(yc.result)
    yc.onerror = () => tuChoi(yc.error || new Error('Lỗi đọc/ghi IndexedDB'))
    gd.oncomplete = () => kho.close()
  }))
}

// ── Chọn / mở lại thư mục của một công ty ────────────────────────────────────

// PHẢI gọi từ trong một cú bấm của người dùng — trình duyệt không cho mở hộp chọn thư mục ngoài đó.
// Dùng chung một `id` cho mọi công ty để Chrome mở lại đúng chỗ lần trước: các thư mục công ty nằm
// cạnh nhau, nhân viên chỉ việc bấm sang thư mục kế bên.
export async function chonThuMucCongTy(clientId) {
  if (!coHoTro()) throw new Error('Trình duyệt này không ghi được vào thư mục. Dùng Chrome hoặc Edge trên máy tính.')
  const tay = await window.showDirectoryPicker({
    id: 'savitax-thu-muc-cong-ty', mode: 'readwrite', startIn: 'documents',
  })
  await lamViecKho('readwrite', b => b.put(tay, khoaCty(clientId)))
  return tay
}

// ⚠ Chrome có lúc TREO cả bộ quyền thư mục của trang (anh gặp 25/11/2026, Chrome 158): queryPermission, entries(),
// requestPermission không bao giờ trả lời — mọi thư mục đã nhớ, kể cả thư mục ổ D: — nên màn hình đứng trắng, không báo
// gì. Hỏi quyền có HẠN GIỜ; treo một lần thì coi cả phiên đều treo (khỏi chờ lần lượt từng công ty). Chỉ đóng hẳn Chrome
// mở lại mới hết. Hộp xin quyền (requestPermission) chờ người bấm nên không đặt hạn, chỉ không gọi khi đã biết đang treo.
//
// 27/11/2026 (máy nhân viên, anh vẫn chạy được): hạn 6 giây + "treo một lần là treo cả phiên" quá cứng — Chrome chỉ CHẬM
// (thường do ổ Google Drive G: đang đồng bộ / chậm) cũng bị khoá tới khi tải lại trang. Giờ hạn 15 giây, và cờ treo TỰ GỠ khi
// Chrome trả lời muộn hoặc người dùng bấm "Thử lại" (boCoTreo) → các màn đang mở nghe ngheHetTreo rồi tự đọc lại.
//
// 30/11/2026 (máy nhân viên phòng Aoraki): MỘT thư mục treo không có nghĩa cả Chrome treo (thư mục đó trên Drive bị đổi tên / chuyển
// đi…). Hỏi theo công ty (khoa) thì thư mục treo đầu tiên chỉ khoá chính nó; công ty THỨ HAI cũng không trả lời (hạn ngắn hơn) mới
// coi là Chrome treo cả phiên. Nút "Bỏ thư mục cũ, chọn lại" (boThuMucCuChonLai): quên tay cầm cũ, không cần hỏi Chrome.
const GIO_HOI_QUYEN = 15000
const GIO_HOI_TIEP = 6000       // đã có một thư mục treo → thư mục kế chỉ chờ ngắn, khỏi bắt cả danh sách đợi
let daTreo = false
const treoRieng = new Set()     // khoá công ty có thư mục không trả lời (chưa kết luận cả Chrome treo)
let treoLienTiep = new Set()    // các thư mục treo LIÊN TIẾP (có thư mục nào trả lời là đếm lại) — từ 2 thư mục khác nhau: Chrome treo
let soTraLoi = 0                // số lần Chrome trả lời được (các màn hỏi song song nhiều công ty)
const nguoiNghe = new Set()
export const quyenThuMucTreo = () => daTreo
// Nút "Thử lại": luôn báo các màn đọc lại (kể cả khi cờ đã tự gỡ mà câu báo còn trên màn hình)
export function boCoTreo() {
  daTreo = false
  treoRieng.clear()
  treoLienTiep = new Set()
  for (const f of nguoiNghe) { try { f() } catch { /* một màn lỗi không chặn màn khác */ } }
}
// Chrome trả lời muộn: chỉ báo một lần dù nhiều câu hỏi đang treo cùng trả lời
const hetTreo = () => { if (daTreo || treoRieng.size) boCoTreo() }
export function ngheHetTreo(f) { nguoiNghe.add(f); return () => { nguoiNghe.delete(f) } }
export const CHU_TREO_QUYEN = 'Chrome không trả lời khi hỏi quyền đọc thư mục trên máy (quá 15 giây) — không phải lỗi thư mục. '
  + 'Thường do ổ Google Drive (G:) đang chậm / đang đồng bộ: mở ổ G: trong File Explorer xem vào được thư mục công ty chưa, '
  + 'Google Drive đang đồng bộ thì chờ xong rồi bấm "Thử lại" (Chrome trả lời muộn thì app tự đọc lại). '
  + 'Chỉ một công ty bị: bấm "Bỏ thư mục cũ, chọn lại" ở công ty đó. Nhiều công ty cùng bị: đóng HẲN Chrome (mọi cửa sổ, kể cả biểu tượng dưới khay đồng hồ) rồi mở lại; cuối cùng mới khởi động lại máy.'
export async function hoiQuyenThuMuc(tay, q, { xin = false, khoa = null } = {}) {
  if (daTreo || (khoa && treoRieng.has(khoa))) return 'treo'
  if (xin) return tay.requestPermission(q)
  let hen
  const soLucHoi = soTraLoi
  const hoi = tay.queryPermission(q)
  const han = khoa && treoLienTiep.size ? GIO_HOI_TIEP : GIO_HOI_QUYEN
  const tt = await Promise.race([hoi, new Promise(ok => { hen = setTimeout(() => ok('treo'), han) })])
  clearTimeout(hen)
  if (tt === 'treo') {
    // Có khoá: chỉ thư mục này treo, trừ khi thư mục khác cũng treo rồi. Không khoá (thư mục năm cũ, hàng loạt): như trước, treo cả phiên
    // Trong lúc chờ mà Chrome vẫn trả lời được thư mục khác → chắc chắn chỉ thư mục này treo
    if (khoa) { treoRieng.add(khoa); if (soTraLoi === soLucHoi) treoLienTiep.add(khoa) }
    if (!khoa || treoLienTiep.size > 1) daTreo = true
    hoi.then(hetTreo, hetTreo)   // Chrome trả lời muộn (dù được hay lỗi) = hết treo → các màn tự đọc lại
  } else { treoLienTiep = new Set(); soTraLoi++ }
  return tt
}

// Quyền ghi có thể bị thu khi đóng trình duyệt → phải xin lại, mà xin lại CŨNG phải trong cú bấm.
// cheDo 'read': Phân hệ Soát xét báo cáo dùng chung tay cầm nhưng CHỈ ĐỌC (lib/phanTich/khoMay.js).
// trangThai 'treo': Chrome không trả lời (xem CHU_TREO_QUYEN).
export async function layThuMucCongTy(clientId, { xinQuyen = false, cheDo = 'readwrite' } = {}) {
  if (!coHoTro()) return { tay: null, trangThai: 'khong_ho_tro' }
  let tay
  try { tay = await lamViecKho('readonly', b => b.get(khoaCty(clientId))) } catch { tay = null }
  if (!tay) return { tay: null, trangThai: 'chua_chon' }

  const q = { mode: cheDo }
  let tt = await hoiQuyenThuMuc(tay, q, { khoa: String(clientId) })
  if (tt === 'treo') return { tay, trangThai: 'treo', ten: tay.name }
  if (tt === 'granted') return { tay, trangThai: 'san_sang', ten: tay.name }
  if (!xinQuyen) return { tay, trangThai: 'can_xin_lai', ten: tay.name }

  try { tt = await hoiQuyenThuMuc(tay, q, { xin: true, khoa: String(clientId) }) } catch { tt = 'denied' }
  return { tay, trangThai: tt === 'granted' ? 'san_sang' : 'bi_tu_choi', ten: tay.name }
}

// Ghi một tay cầm đã có sẵn (Soát xét báo cáo tự mở hộp chọn, xét xong mới quyết định có lưu chung không).
export const luuThuMucCongTy = (clientId, tay) =>
  lamViecKho('readwrite', b => b.put(tay, khoaCty(clientId)))

export const quenThuMucCongTy = clientId =>
  lamViecKho('readwrite', b => b.delete(khoaCty(clientId))).catch(() => {})

// Thư mục đã nhớ không trả lời (trạng thái 'treo'): QUÊN tay cầm cũ rồi trỏ lại. Không hỏi Chrome gì về thư mục cũ nên chạy được cả khi
// nó treo. PHẢI gọi trong cú bấm — mở hộp chọn trước (giữ quyền của cú bấm), quên tay cầm cũ ngay sau đó. Bấm Huỷ ở hộp chọn thì
// công ty thành "chưa chọn" (thư mục trên Drive không bị đụng tới). chon = chonThuMucCongTy (Tờ khai) / chonThuMucChinh (Soát xét).
export async function boThuMucCuChonLai(clientId, chon) {
  const dangChon = chon(clientId)
  dangChon.catch(() => {})                       // Huỷ trước khi quên xong → không thành lỗi lơ lửng, nơi gọi vẫn nhận ở dưới
  await quenThuMucCongTy(clientId)
  const kq = await dangChon                      // bấm Huỷ / lỗi → ném ra cho màn gọi
  treoRieng.delete(String(clientId))
  treoLienTiep.delete(String(clientId))
  if (daTreo) boCoTreo()                         // hộp chọn chạy được = Chrome hết treo → các màn đọc lại; còn treo thì tự báo lại
  return kq
}

// ── Soát thư mục vừa chọn ────────────────────────────────────────────────────

// Soát NGAY LÚC CHỌN chứ không đợi tới lúc chạy, để nhân viên thấy trước file sẽ rơi vào đâu.
//
// ⚠ BÁO CHO BIẾT, KHÔNG CHẶN. Bản trước từ chối thư mục không có '2. HỒ SƠ KẾ TOÁN'; anh gặp ngay
// khi thử bằng một thư mục trống (28/09). Cái soát đó sinh ra để chặn MÁY dò nhầm công ty — giờ
// nhân viên tự tay trỏ nên không còn gì để nghi ngờ, chặn chỉ cản công ty mới chưa dựng sẵn cấu
// trúc và cản cả việc chạy thử.
//
// Trả về { ok, kieu, cacNam, canhBao, duongDanMau }:
//   kieu = 'cong_ty' → bên trong có '2. HỒ SƠ KẾ TOÁN', app đi vào đó
//   kieu = 'tu_chon' → không có, app tạo 'Năm <năm>' ngay trong thư mục nhân viên đã trỏ
const chuQuaSau = ten => `Đang trỏ vào "${ten}" — đây là thư mục CON bên trong bộ báo cáo, ghi vào đây sẽ chồng thư mục. `
  + 'Bấm "Đổi" và chọn lại thư mục "7. BỘ BÁO CÁO" hoặc thư mục công ty.'

export async function soatThuMucCongTy(tay) {
  if (!tay) return { ok: false, loi: 'Chưa chọn thư mục' }
  try {
    const tang = tangCuaThuMuc(tay.name)

    // Trỏ vào thư mục CON bên trong bộ báo cáo (thư mục một kỳ, TỜ KHAI THUẾ…): ghi vào đây là kỳ chồng trong kỳ → không cho.
    if (tang === 'qua_sau') return { ok: false, kieu: 'qua_sau', loi: chuQuaSau(tay.name) }

    // Trỏ THẲNG vào '7. BỘ BÁO CÁO' (hoặc thư mục nhóm bên trong nó) — app không đẻ thêm tầng nào.
    if (tang === 'bo_bao_cao') {
      return {
        ok: true, kieu: 'bo_bao_cao', cacNam: [],
        duongDanMau: [tay.name],
        canhBao: 'Đang trỏ THẲNG vào "' + tay.name + '". Mọi kỳ sẽ rơi vào đúng thư mục này, '
          + 'KHÔNG tự chia theo năm — vì tầng năm nằm bên trên, app không nhìn thấy. Muốn app tự '
          + 'xếp theo năm thì chọn lại thư mục công ty (ví dụ 5. MINH ĐỨC DŨNG).',
      }
    }

    // Trỏ vào 'Năm 2026' — app chỉ đi xuống BỘ BÁO CÁO.
    if (tang) {
      const namDaChon = tang.slice(4)
      return {
        ok: true, kieu: 'nam', cacNam: [namDaChon],
        duongDanMau: [tay.name, TEN_TAO_BO_BAO_CAO],
        canhBao: 'Đang trỏ vào thư mục năm ' + namDaChon + '. Hồ sơ của năm khác cũng sẽ rơi vào '
          + 'đây — chọn khoảng ngày trong năm ' + namDaChon + ', hoặc chọn lại thư mục công ty.',
      }
    }

    const hoSo = await moThuMuc(tay, TANG_HO_SO, { taoMoi: false })
    if (hoSo) {
      // Lấy ĐÚNG tên thư mục có thật ('2. HỒ SƠ KẾ TOÁN'), không in tên chuẩn hoá của app.
      return {
        ok: true, kieu: 'cong_ty', cacNam: await cacThuMucNam(hoSo),
        duongDanMau: [tay.name, hoSo.name, 'Năm <năm>', TEN_TAO_BO_BAO_CAO],
      }
    }

    // Không có tầng hồ sơ kế toán → app tạo 'Năm <năm>' ngay trong thư mục đã trỏ.
    // Đã sẵn thư mục 'Năm ...' bên trong thì đúng tầng rồi, khỏi cảnh báo.
    const cacNam = await cacThuMucNam(tay)
    return {
      ok: true, kieu: 'tu_chon', cacNam,
      duongDanMau: [tay.name, 'Năm <năm>', TEN_TAO_BO_BAO_CAO],
      canhBao: cacNam.length ? null
        : `Thư mục này chưa có "2. HỒ SƠ KẾ TOÁN" lẫn thư mục năm nào. App sẽ tạo thẳng `
          + `"Năm <năm>" trong "${tay.name}" — không phải ý anh/chị thì chọn lại thư mục công ty, `
          + 'ví dụ 3.THỊNH PHÁT.',
    }
  } catch (e) {
    return { ok: false, loi: 'Không đọc được thư mục: ' + e.message }
  }
}

async function cacThuMucNam(tay) {
  const ra = []
  for await (const [ten, con] of tay.entries()) {
    if (con.kind !== 'directory') continue
    const nam = namCuaTen(ten)
    if (nam) { ra.push(nam); continue }
    const m = ten.match(/(?:^|\s)(\d{4})\s*$/)
    if (m && /n[ăa]m/i.test(ten.normalize('NFC'))) ra.push(m[1])
  }
  return [...new Set(ra)].sort()
}

// Nhân viên đã trỏ tới TẦNG NÀO trong cây thư mục?
//
// Lý do phải đoán: trình duyệt chỉ đưa cho app cái TÊN của thư mục được chọn, KHÔNG có đường dẫn
// và KHÔNG đi ngược lên thư mục cha được. Muốn biết đang đứng ở đâu thì chỉ còn cách nhìn tên.
//
//   'bo_bao_cao' → chính là '7. BỘ BÁO CÁO', file rơi thẳng vào đây
//   'nam:2026'   → là 'Năm 2026', chỉ cần đi xuống BỘ BÁO CÁO
//   null         → thư mục công ty (hoặc thứ gì khác), đi đủ Năm → BỘ BÁO CÁO
//   'qua_sau'    → thư mục CON bên trong BỘ BÁO CÁO (thư mục kỳ 'BAOCAOTHUE_Q1_2026_…', 'BCT-Q1', 'BỘ BÁO CÁO TÀI CHÍNH_2026_…',
//                  hay 'TỜ KHAI THUẾ' / 'THÔNG BÁO CHẤP NHẬN' / 'BẢNG KÊ') — KHÔNG ghi, bắt chọn lại (17/12/2026)
//
// ⚠ 17/12/2026 (anh soát "trỏ vào 7 rồi còn tạo chồng"): trước đó chỉ nhận ĐÚNG tên 'BỘ BÁO CÁO' / 'BỘ BÁO CÁO THUẾ'. Nhân viên
// trỏ vào thư mục NHÓM bên trong ('BỘ BÁO CÁO THUẾ QUÝ_THÁNG', '1. BỘ BCT QUÝ_THÁNG', '2. BỘ BCTC NĂM', '7. BỘ BÁO CÁO 2026',
// '3. BÁO CÁO THUẾ') thì app tưởng là thư mục công ty → đẻ thêm 'Năm 2026\7. BỘ BÁO CÁO' ngay trong đó. Giờ mọi tên bắt đầu bằng
// 'BỘ BÁO CÁO…' / 'BỘ BCT…' / đúng 'BÁO CÁO THUẾ' đều coi là ĐÍCH: thư mục kỳ rơi thẳng vào, không thêm tầng nào.
const KY_TRONG_BO = /^(BAOCAOTHUE.+|BCT(Q[1-4]|T\d\d|PS).*|BOBAOCAOTAICHINH20\d\d.*)$/
const CON_CUA_KY = ['TỜ KHAI THUẾ', 'THÔNG BÁO CHẤP NHẬN', 'BẢNG KÊ']
export function tangCuaThuMuc(ten) {
  if (laCungThuMuc(ten, TANG_BO_BAO_CAO)) return 'bo_bao_cao'
  const c = chuanHoaTen(boSoThuTu(ten))
  if (KY_TRONG_BO.test(c) || CON_CUA_KY.some(x => laCungThuMuc(ten, x))) return 'qua_sau'
  if (/^(BOBAOCAO|BOBCT)/.test(c) || c === 'BAOCAOTHUE') return 'bo_bao_cao'
  const nam = namCuaTen(ten)
  if (nam) return 'nam:' + nam
  const m = String(ten || '').normalize('NFC').match(/n[ăa]m\s*(\d{4})\s*$/i)   // 'HỒ SƠ NĂM 2026' (kiểu cũ vẫn nhận)
  return m ? 'nam:' + m[1] : null
}

// Từ thư mục nhân viên đã trỏ, đi xuống 'Năm <nam>' → '7. BỘ BÁO CÁO'.
//
// ⚠ ĐỪNG ĐẺ THÊM TẦNG KHI NHÂN VIÊN ĐÃ TRỎ SÂU SẴN. Ngày 01/10/2026 anh trỏ thẳng vào thư mục
// '7. BỘ BÁO CÁO' của Năm 2026, app lại tạo thêm 'Năm 2026' rồi '7. BỘ BÁO CÁO' nữa bên trong —
// vì nó chỉ biết tìm '2. HỒ SƠ KẾ TOÁN', không thấy thì mặc định mình đang ở thư mục công ty.
// Trỏ thẳng vào BỘ BÁO CÁO là cách chọn CHÍNH XÁC NHẤT, phải tôn trọng.
export async function moBoBaoCao(tayCty, nam) {
  if (!tayCty) throw new Error('Chưa chọn thư mục lưu')
  const tang = tangCuaThuMuc(tayCty.name)

  // Đã đứng ngay trong BỘ BÁO CÁO: đây chính là đích. Tầng năm nằm NGAY TRÊN nó, app không nhìn
  // thấy và cũng không đi lên được — nên mọi kỳ sẽ rơi vào đúng thư mục này, không chia theo năm.
  // Màn hình đã nói rõ điều đó lúc chọn (soatThuMucCongTy).
  if (tang === 'bo_bao_cao') return tayCty
  if (tang === 'qua_sau') throw new Error(chuQuaSau(tayCty.name))

  // Đã đứng trong 'Năm <năm>': chỉ còn thiếu một tầng.
  if (tang) {
    let bo = await moThuMuc(tayCty, TANG_BO_BAO_CAO, { taoMoi: false })
    if (!bo) bo = await tayCty.getDirectoryHandle(TEN_TAO_BO_BAO_CAO, { create: true })
    return bo
  }

  const hoSo = (await moThuMuc(tayCty, TANG_HO_SO, { taoMoi: false })) || tayCty
  const namTay = await moThuMucNam(hoSo, nam)     // nhận cả '2026', 'NĂM 2026'…; sang năm mới thì tạo 'Năm <năm>'
  let bo = await moThuMuc(namTay, TANG_BO_BAO_CAO, { taoMoi: false })
  if (!bo) bo = await namTay.getDirectoryHandle(TEN_TAO_BO_BAO_CAO, { create: true })
  return bo
}

// Thư mục '10. GIẤY NỘP TIỀN' của năm `nam`, NGANG HÀNG '7. BỘ BÁO CÁO' (anh chốt 06/11/2026).
// Nhân viên trỏ thẳng vào '7. BỘ BÁO CÁO' thì app không đi lên được tầng năm (trình duyệt không cho) →
// đành tạo '10. GIẤY NỘP TIỀN' NGAY TRONG thư mục đó; màn hình chọn thư mục đã khuyên trỏ vào thư mục công ty.
export async function moThuMucGnt(tayCty, nam) {
  if (!tayCty) throw new Error('Chưa chọn thư mục lưu')
  const tang = tangCuaThuMuc(tayCty.name)
  if (tang === 'qua_sau') throw new Error(chuQuaSau(tayCty.name))
  if (tang === 'bo_bao_cao') return moThuMuc(tayCty, THU_MUC_GNT)
  if (tang) return moThuMuc(tayCty, THU_MUC_GNT)
  const hoSo = (await moThuMuc(tayCty, TANG_HO_SO, { taoMoi: false })) || tayCty
  return moThuMuc(await moThuMucNam(hoSo, nam), THU_MUC_GNT)
}

// ── Ghi file ─────────────────────────────────────────────────────────────────

// Cổng trả nội dung base64 trong JSON. Chuyển thẳng sang byte, KHÔNG qua chuỗi ký tự — file XML có
// dấu tiếng Việt, đi qua chuỗi là hỏng mã.
export function base64ThanhByte(b64) {
  const s = atob(String(b64 || ''))
  const ra = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) ra[i] = s.charCodeAt(i)
  return ra
}

export function byteThanhChu(byte) {
  return new TextDecoder('utf-8').decode(byte)
}

// Ghi một file, tính từ thư mục '7. BỘ BÁO CÁO' của công ty.
// Trả về tên file THẬT đã ghi — trùng tên thì thành _v2, xem ghiFile trong tokhaiThuMuc.
// Đường ghi có BỐN bước, mỗi bước hỏng vì một lý do khác hẳn. Gom chung một câu lỗi thì nhân viên
// chỉ thấy "A requested file or directory could not be found" — câu của Windows, không nói được
// hỏng ở đâu (gặp thật 14/10/2026 ở ĐẠI KHANG PHÁT: 7 file hỏng, không ai biết vì sao).
// Nên mỗi bước tự nói tên mình ra.
// boQuaNeuGiong: file cùng tên (hoặc _v2, _v3…) đã có ĐÚNG cỡ đó thì coi là đã tải, không ghi thêm bản mới
// — dùng cho giấy nộp tiền, thứ app không lưu danh sách nên không biết "đã tải rồi" bằng cách khác.
export async function ghiVaoDia({ goc, duongDan, tenFile, duLieu, boQuaNeuGiong = false, khiBoQua = null }) {
  if (!goc) throw new Error('Chưa chọn thư mục lưu')

  const keu = (buoc, e) => {
    const m = String(e?.message || e)
    // NotFoundError của Windows hay gặp nhất khi thư mục nằm trên ổ mạng / Google Drive mà
    // đường dẫn không còn giải được: thư mục bị đổi tên, bị xoá, hoặc Drive chưa đồng bộ xong.
    // "Name is not allowed" KHÔNG phải lỗi quyền: tên thư mục/file có ký tự Windows cấm hoặc kết thúc
    // bằng dấu cách / dấu chấm (ca SOHNEX 27/10/2026 — trước đây rơi vào nhánh "Cấp lại quyền", sai hướng).
    const goiY = /could not be found|NotFoundError/i.test(m)
      ? ' — thư mục có thể đã bị đổi tên/xoá, hoặc ổ Google Drive chưa sẵn sàng. Bấm "Đổi" chọn lại thư mục rồi chạy lại.'
      : /name is not allowed/i.test(m)
        ? ' — tên thư mục/file không hợp lệ (thường do Mã khách hàng có dấu cách thừa hoặc ký tự \\ / : * ? " < > |). Sửa Mã KH ở Danh sách công ty rồi chạy lại.'
      : /NotAllowedError|not allowed|permission/i.test(m)
        ? ' — trình duyệt chưa được cấp quyền GHI vào thư mục. Bấm "Cấp lại quyền".'
        : ''
    throw new Error(`${buoc}: ${m}${goiY}`)
  }

  let thuMuc
  try {
    thuMuc = await moTheoDuongDan(goc, duongDan)
  } catch (e) { keu(`Không mở/tạo được thư mục "${duongDan.join(' \ ')}"`, e) }

  // Tạo sẵn thư mục BẢNG KÊ cạnh bên để nhân viên tự bỏ bảng kê vào — app không ghi gì vào đó.
  // Hỏng bước này thì BỎ QUA, đừng chặn việc ghi file chính: bảng kê là tiện ích, file mới là việc.
  if (duongDan.length >= 2) {
    try {
      const cha = await moTheoDuongDan(goc, duongDan.slice(0, -1))
      for (const t of THU_MUC_TAO_SAN) await moThuMuc(cha, t)
    } catch { /* không sao */ }
  }

  try {
    return await ghiFile(thuMuc, tenFile, duLieu, { boQuaNeuGiong, khiBoQua })
  } catch (e) { keu(`Không ghi được file "${tenFile}"`, e) }
}

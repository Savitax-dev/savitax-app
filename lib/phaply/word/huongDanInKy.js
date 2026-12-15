// Phân hệ Pháp lý — tờ "Hướng dẫn in + ký" của một bộ hồ sơ, sinh từ danh mục mẫu (thay file Word phòng soạn tay).
// Trả văn bản nguồn theo cú pháp khung.js → dongGoi() ra .docx. Có duLieu (chuanBiDuLieu) thì ghi luôn họ tên người ký.
// Màn hình "Còn thiếu & xuất Word" dùng dongHuongDan() để hiện cùng nội dung (18/11/2026 — phòng pháp lý cần thấy hướng dẫn in ký).
import { mauCuaBo, luuYInKy, LOAI_HINH } from './danhMuc.js'
import { tenBo } from '../boHoSo.js'
import { BEN_GIAO } from '../banGiao.js'

const TIEU_DE = { so: 'Hồ sơ Thành lập mới', thue: 'Hồ sơ pháp lý ban đầu' }

export function tenNguoiKy(kyBoi = [], d = {}) {
  const ds = []
  for (const k of kyBoi) {
    if (k === 'dd' && d.dd_ho_ten) ds.push(d.dd_ho_ten)
    else if (k === 'csh' && d.csh_ho_ten) ds.push(d.csh_la_to_chuc ? d.csh_dai_dien_ten || d.csh_ho_ten : d.csh_ho_ten)   // tổ chức → người đại diện của tổ chức ký
    else if (k === 'uqtc') ds.push(...(d.dai_dien_uq || []).map(v => v.ho_ten).filter(Boolean))
    else if (k === 'tctv' && d.tc_ho_ten) ds.push(d.tc_dai_dien_ten || d.tc_ho_ten)
    else if (k === 'uqtv') ds.push(...(d.tc_uq || []).map(v => v.ho_ten).filter(Boolean))
    else if (k === 'ct' && d.ct_ho_ten) ds.push(d.ct_ho_ten)
    // người ký QUYẾT ĐỊNH của chủ sở hữu 1TV theo mô hình (duLieu.js kyQuyetDinh) — chưa xác định thì ky_qd_ten là chỗ chấm → bỏ
    else if (k === 'kyqd' && /[A-Za-zÀ-ỹ]/.test(d.ky_qd_ten || '')) ds.push(d.ky_qd_ten)
    else if (k === 'kycsh' && /[A-Za-zÀ-ỹ]/.test(d.ky_csh_ten || '')) ds.push(d.ky_csh_ten)
    // thẻ người ký tính sẵn ở duLieu.js (hồ sơ thay đổi 15/12/2026: ky_gdn_ten, ky_m13_ten, ky_m15_moi_ten, ky_m15_cu_ten, ky_ds_ten) — kyBoi ghi
    // thẳng tên thẻ; chưa xác định (chỗ chấm viết tay) thì bỏ
    else if (/^ky_[a-z0-9_]+_ten$/.test(k)) { if (/[A-Za-zÀ-ỹ]/.test(d[k] || '')) ds.push(d[k]) }
    else if (k === 'tk' && d.tk_ho_ten) ds.push(d.tk_ho_ten)
    else if (k === 'uq' && d.uq_ho_ten) ds.push(d.uq_ho_ten)
    else if (k === 'nhan' && d.bg_nguoi_nhan_hoa) ds.push(d.bg_nguoi_nhan_hoa)
    // thành viên / cổ đông là tổ chức → người đại diện theo ủy quyền ký (nguoi_ky ở duLieu.js)
    else if (k === 'tv') ds.push(...(d.thanh_vien || []).map(v => v.nguoi_ky || v.ho_ten).filter(Boolean))
    else if (k === 'cd') ds.push(...(d.co_dong || []).map(v => v.nguoi_ky || v.ho_ten).filter(Boolean))
  }
  return [...new Set(ds)]
}

// [{ stt, ten, nguoiKy, hoTen: [..] }] + luuY
export function dongHuongDan(dot, loaiHinh, duLieu, bt = 'tlm', donVi = null) {
  const ds = mauCuaBo(dot, loaiHinh, bt, donVi).map((m, i) => ({ stt: i + 1, ma: m.ma, ten: m.ten, nguoiKy: m.nguoiKy[loaiHinh], hoTen: duLieu ? tenNguoiKy(m.kyBoi, duLieu) : [] }))
  return { ds, luuY: luuYInKy(bt, dot, loaiHinh) }
}

// ─── Hộ kinh doanh: bố cục theo ĐÚNG tờ "Hướng dẫn in ký" phòng pháp lý gửi (3_TLM_HỘ KINH DOANH\3_Huongdan_inky.docx,
// 7_TẠM NGỪNG\TẠM NGỪNG HỘ KINH DOANH\3_Huongdan_inky.pdf — phòng báo 06/12/2026 "trình bày không giống mẫu đã gửi, giữ nguyên mẫu"):
//   tiêu đề "HƯỚNG DẪN IN KÝ" → MỘT bảng 3 cột STT | Tên File | Hướng dẫn: hàng "HƯỚNG DẪN IN KÝ VÀ SỐ LƯỢNG IN" + từng file, hàng
//   "THÀNH PHẦN HỒ SƠ GỬI VỀ CHO SAVITAX" + từng file đã ký (+ giấy tờ khác), hàng cuối lời nhắn khách + thông tin nhận hồ sơ.
// Dữ liệu từng file ở mục danh mục: tenNgan (tên ngắn in ở bảng), inKy (cột Hướng dẫn), guiVe (thành phần gửi về; false = không gửi),
// thuTuHd (thứ tự trên tờ hướng dẫn — phòng ghi Mẫu trước, Giấy ủy quyền sau). Giấy tờ khác / ghi chú của từng bộ: HKD_THEM.
// Bộ dựng chưa có viền chấm + chữ xanh lá như bản phòng → viền thường, hàng tiêu đề nhóm in đậm.
const IN_KY_MD = 'In 2 bản => ký tên, bằng bút mực xanh. // - 2 bản gửi về SAVITAX.'
const GUI_VE_MD = 'Bản **đã ký** (2 bản)'
const HKD_THEM = {
  'tlm_hkd|so': { guiVe: [['Hình ảnh Căn cước công dân', 'Gửi hình ảnh điện tử Căn cước công dân qua SAVITAX']] },
  'giai_the_hkd|so': {
    guiVe: [['Giấy chứng nhận đăng ký hộ kinh doanh', 'Bản **gốc** hoặc bản sao y công chứng']],
    // phòng pháp lý 06/12/2026 — thành phần hồ sơ nộp Ủy ban (cơ quan đăng ký kinh doanh cấp xã) khi giải thể hộ kinh doanh
    ghiChu: ['Hồ sơ nộp Ủy ban nhân dân (cơ quan đăng ký kinh doanh cấp xã) gồm:', '1. Giấy ủy quyền được công chứng (bản đã công chứng ở bước hồ sơ Thuế — dùng chung, không làm lại);', '2. Mẫu số 04 — Thông báo về việc chấm dứt hoạt động hộ kinh doanh;',
      '3. Giấy chứng nhận đăng ký hộ kinh doanh (bản gốc / bản sao y công chứng);', '4. Kết quả của cơ quan Thuế về việc chấm dứt hoạt động hộ kinh doanh (Savitax nhận sau khi nộp bộ hồ sơ thuế).'],
  },
}
const tenGoi = s => { const t = String(s || '').trim().split(/\s+/).pop() || ''; return t ? t.charAt(0) + t.slice(1).toLocaleLowerCase('vi-VN') : '' }

function nguonHuongDanHkd(dot, bt, duLieu) {
  const bo = mauCuaBo(dot, 'hkd', bt).filter(m => !duLieu || !m.dieuKien || m.dieuKien(duLieu))
    .map((m, i) => ({ m, k: m.thuTuHd ?? m.thuTu, i })).sort((a, b) => a.k - b.k || a.i - b.i).map(x => x.m)
  const them = HKD_THEM[bt + '|' + dot] || {}
  const ten = m => m.tenNgan || m.ten
  const guiVe = [...bo.filter(m => m.guiVe !== false).map(m => [ten(m), m.guiVe || GUI_VE_MD]), ...(them.guiVe || [])]
  const d = duLieu || {}
  // người nhận hồ sơ = nhân viên phụ trách (như bản phòng "SĐT: … - Ms …"); chưa có số điện thoại → số của công ty
  const xung = { 'Bà': 'Ms', 'Ông': 'Mr' }[d.uq_danh_xung]
  const nguoiNhan = d.uq_dien_thoai ? [d.uq_dien_thoai, [xung, tenGoi(d.uq_ho_ten)].filter(Boolean).join(' ')].filter(Boolean).join(' - ') : BEN_GIAO.dien_thoai
  const dong = [
    '@co 12',
    '#cb HƯỚNG DẪN IN KÝ',
    '~',
    '::bang vien 8^ 28= 64<',
    'STT | Tên File | Hướng dẫn',
    '---',
    '#cb HƯỚNG DẪN IN KÝ VÀ SỐ LƯỢNG IN | << | <<',
    ...bo.map((m, i) => `#c ${i + 1} | ${ten(m)} | ${m.inKy || IN_KY_MD}`),
    '#cb THÀNH PHẦN HỒ SƠ GỬI VỀ CHO SAVITAX | << | <<',
    ...guiVe.map(([t, hd], i) => `#c ${i + 1} | ${t} | ${hd}`),
    `#l - Quý khách hàng vui lòng kiểm tra lại thông tin hộ kinh doanh, thông tin cá nhân nếu không có gì thay đổi Quý khách ký hồ sơ theo hướng dẫn trên. // #l Thông tin nhận hồ sơ: // #l - Địa chỉ: ${BEN_GIAO.dia_chi}. // #l - SĐT: ${nguoiNhan} | << | <<`,
    '::',
  ]
  if (them.ghiChu?.length) dong.push('~', '#lb Lưu ý:', ...them.ghiChu.map(l => `#l ${l}`))
  return dong.join('\n')
}

export function nguonHuongDanInKy(dot, loaiHinh, { tenCty = '', duLieu = null, bt = 'tlm', donVi = null } = {}) {
  if (loaiHinh === 'hkd') return nguonHuongDanHkd(dot, bt, duLieu)
  const { ds, luuY } = dongHuongDan(dot, loaiHinh, duLieu, bt, donVi)
  const coTen = ds.some(x => x.hoTen.length)
  const dong = [
    '@co 12',
    `# HƯỚNG DẪN IN + KÝ ${(bt === 'tlm' ? TIEU_DE[dot] : tenBo(bt, dot)).toUpperCase()}`,
    `#c Loại hình: ${LOAI_HINH[loaiHinh] || loaiHinh}${tenCty ? ' — ' + tenCty : ''}`,
    '~',
    coTen ? '::bang vien 7^ 38< 30< 25<' : '::bang vien 8^ 52< 40<',
    coTen ? 'STT | Tên file | Người ký | Họ tên' : 'STT | Tên file | Người ký',
    '---',
    ...ds.map(x => coTen ? `${x.stt} | ${x.ten} | ${x.nguoiKy} | ${x.hoTen.join(' // ') || '…………'}` : `${x.stt} | ${x.ten} | ${x.nguoiKy}`),
    '::',
    '~',
    '#lb Lưu ý:',
    ...luuY.map(l => `#l - ${l}`),
  ]
  return dong.join('\n')
}

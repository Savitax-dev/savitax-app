// Phân hệ Pháp lý — TỪ ĐIỂN THẺ cho trang sửa mẫu Word: liệt kê mọi trường app tự điền (từ chuanBiDuLieu của dữ liệu mẫu), kèm
// nhóm + tên dễ hiểu + giá trị ví dụ, để nhân viên chèn ô xanh không phải nhớ tên thẻ. Hàm thuần (chạy cả trình duyệt).
const NHOM_TIEN_TO = [
  ['dd_', 'Người đại diện theo pháp luật'], ['gd_', 'Giám đốc'], ['csh_', 'Chủ sở hữu / chủ hộ'], ['uq_', 'Người được ủy quyền (nhân viên)'],
  ['ndd_', 'Người đứng đầu đơn vị'], ['tc_', 'Thành viên / cổ đông là tổ chức'], ['kt_', 'Kế toán'], ['tk_', 'Thư ký'], ['ct_', 'Chủ tịch'],
  ['tt_', 'Thông tin thủ tục'], ['td_', 'Nội dung thay đổi'], ['tn_', 'Tạm ngừng'], ['hdl_', 'Hoạt động lại'], ['tru_so_', 'Trụ sở'],
  ['cty_', 'Doanh nghiệp'], ['bg_', 'Bàn giao'], ['sv_', 'Savitax'], ['dv_', 'Đơn vị phụ thuộc'],
]
const DUOI = {
  ho_ten: 'Họ tên (IN HOA)', danh_xung: 'Ông / Bà', gioi_tinh: 'Giới tính', ngay_sinh: 'Ngày sinh', dan_toc: 'Dân tộc', quoc_tich: 'Quốc tịch',
  so_giay_to: 'Số giấy tờ', giay_to_so: 'Loại giấy tờ + "số"', giay_to_ngan: 'Loại giấy tờ (viết tắt)', ngay_cap: 'Ngày cấp', noi_cap: 'Nơi cấp',
  dia_chi_thuong_tru: 'Địa chỉ thường trú', dia_chi_lien_lac: 'Địa chỉ liên lạc', dien_thoai: 'Điện thoại', email: 'Email', chuc_danh: 'Chức danh',
  ma_so_dn: 'Mã số doanh nghiệp (tổ chức)', ngay_cap_dn: 'Ngày cấp GCN (tổ chức)', noi_cap_dn: 'Nơi cấp GCN (tổ chức)',
  dai_dien_ten: 'Người đại diện của tổ chức', dai_dien_chuc_danh: 'Chức danh người đại diện của tổ chức', ngay: 'ngày', thang: 'tháng', nam: 'năm',
  so_nha: 'Số nhà, đường', xa: 'Phường / xã', tinh: 'Tỉnh / thành phố', chu: 'bằng chữ', hoa: 'IN HOA',
}
const nhomCua = the => (NHOM_TIEN_TO.find(([p]) => the.startsWith(p)) || [null, 'Doanh nghiệp & hồ sơ'])[1]
function nhanCua(the) {
  const p = NHOM_TIEN_TO.find(([x]) => the.startsWith(x))?.[0] || ''
  const duoi = the.slice(p.length)
  if (DUOI[duoi]) return DUOI[duoi]
  const m = duoi.match(/^(.*)_(chu|hoa|ngay|thang|nam)$/)
  if (m && DUOI[m[2]]) return m[1].replace(/_/g, ' ') + ' (' + DUOI[m[2]] + ')'
  return duoi.replace(/_/g, ' ')
}
const vd = v => (v === true ? '✓ (có)' : v === false ? '✗ (không)' : String(v ?? '').slice(0, 80))

// duLieu: kết quả chuanBiDuLieu → [{ the, nhom, nhan, vd, loai: 'chu' | 'co' | 'lap', truong?: [{ the, nhan, vd }] }]
export function tuDienThe(duLieu, nhanO = {}) {
  const ra = []
  for (const [the, v] of Object.entries(duLieu || {})) {
    if (!/^[a-z0-9_]+$/.test(the)) continue
    const nhan = nhanO[the] || nhanCua(the)
    if (Array.isArray(v)) {
      const mau = v[0] && typeof v[0] === 'object' ? v[0] : {}
      ra.push({ the, nhom: 'Danh sách (lặp)', nhan, loai: 'lap', vd: v.length + ' dòng',
        truong: Object.entries(mau).filter(([k, x]) => /^[a-z0-9_]+$/.test(k) && !Array.isArray(x) && typeof x !== 'object').map(([k, x]) => ({ the: k, nhan: nhanO[k] || nhanCua(k), vd: vd(x) })) })
    } else if (v && typeof v === 'object') continue
    else ra.push({ the, nhom: nhomCua(the), nhan, vd: vd(v), loai: typeof v === 'boolean' ? 'co' : 'chu' })
  }
  return ra.sort((a, b) => a.nhom.localeCompare(b.nhom, 'vi') || a.the.localeCompare(b.the))
}

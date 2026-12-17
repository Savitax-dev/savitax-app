// Phân hệ Pháp lý — đổi một hồ sơ (dạng có cấu trúc) thành bộ trường phẳng để điền vào mẫu Word.
// ĐÂY LÀ TỪ ĐIỂN TRƯỜNG DUY NHẤT: mẫu Word chỉ được dùng các thẻ mà chuanBiDuLieu() trả ra
// (scripts/test-phaply-word.mjs kiểm từng thẻ của từng mẫu). Cần trường mới → thêm ở đây trước.
//
// ─── HỒ SƠ ĐẦU VÀO ──────────────────────────────────────────────────────────────────────────────────────────
// { loai_hinh: '1tv'|'2tv'|'cp',
//   cty: { ten, ten_nn, ten_viet_tat, ma_so, tru_so: DiaChi, dien_thoai, fax, email, website,
//          von_dieu_le (số), menh_gia (CP, số), so_lao_dong, mo_hinh ('chu_tich'|'hdtv', chỉ 1TV),
//          nganh: [{ ten, chi_tiet, ma, chinh }] },
//   phong_dkkd (cột ten_ghi_ho_so của phong-dkkd.csv, VD "Phòng Đăng ký kinh doanh Thành phố Hồ Chí Minh"), co_quan_thue,
//   dien_thue_san (in sẵn MST + cơ quan thuế ở hồ sơ pháp lý ban đầu), co_ndt_nuoc_ngoai, cty.csh_la_to_chuc
//   dai_dien, giam_doc, chu_so_huu, ke_toan, uy_quyen, thu_ky: Nguoi
//   thanh_vien: [Nguoi & { von_gop, loai_tai_san, thoi_han_gop, chu_tich }]       (2TV)
//   co_dong:    [Nguoi & { so_co_phan, loai_co_phan, thoi_han_gop, chu_tich }]   (CP)
//   thue: { hach_toan, bctc_hop_nhat, nam_tc_tu, nam_tc_den, bot, pp_gtgt, bhxh, ngay_bat_dau },
//   so_sach: { hinh_thuc, pp_xuat_kho, pp_hang_ton, tt_tai_khoan, loai_hoa_don, nien_do_dau_tu, nien_do_dau_den,
//              ky ('thang'|'quy'|'nam'), phan_mem, ma_khoa },
//   khau_hao, quy_uoc_phieu,
//   ban_giao: { ngay ('YYYY-MM-DD'), nguoi_nhan, muc: [{ ten, so_luong, ghi_chu }], ghi_chu },   (Biên bản bàn giao)
//   ben_giao: { ten, dia_chi, mst, dien_thoai } (pháp nhân Savitax — lib/phaply/congTy.js) }
// Nguoi  = { ho_ten, gioi_tinh, ngay_sinh, dan_toc, quoc_tich, loai_giay_to, so_giay_to, ngay_cap, noi_cap,
//            thuong_tru: DiaChi, lien_lac: DiaChi, dien_thoai, email, chuc_danh }
// DiaChi = { so_nha, xa, tinh, quoc_gia }
//
// ─── TRƯỜNG RA (thẻ dùng trong mẫu) ─────────────────────────────────────────────────────────────────────────
// Người — tiền tố: dd_ (người đại diện theo pháp luật) · gd_ (giám đốc) · csh_ (chủ sở hữu 1TV) · ct_ (chủ tịch
//   HĐTV/HĐQT) · kt_ (kế toán trưởng/phụ trách KT) · uq_ (người được ủy quyền — nhân viên pháp lý) · tk_ (thư ký họp)
//   hậu tố: danh_xung (Ông/Bà) ho_ten gioi_tinh ngay_sinh dan_toc quoc_tich qt_bang dt_bang (trống khi giấy tờ là căn cước)
//           loai_giay_to giay_to_ngan (CCCD…) giay_to_so ("Thẻ Căn cước số"…) so_giay_to ngay_cap noi_cap
//           dia_chi_thuong_tru tt_so_nha tt_xa tt_tinh tt_quoc_gia  dia_chi_lien_lac ll_so_nha ll_xa ll_tinh ll_quoc_gia
//           dien_thoai email chuc_danh
// Người là TỔ CHỨC (sql/61, mọi tiền tố + phần tử danh sách): la_to_chuc, ma_so_dn, ngay_cap_dn, noi_cap_dn, dai_dien_ten (IN HOA),
//   dai_dien_chuc_danh — ho_ten = tên tổ chức (IN HOA), dia_chi_thuong_tru = địa chỉ trụ sở. la_ca_nhan = !la_to_chuc.
// Điều lệ bổ sung (25/11/2026): ds_dai_dien[] (người đại diện theo pháp luật: stt, …người, chuc_danh, la_chu_tich, la_gd, quyen_han),
//   so_dai_dien ('01'), so_dai_dien_chu, nhieu_dai_dien / mot_dai_dien; dai_dien_uq[] (người đại diện theo ủy quyền của tổ chức:
//   stt, …người, von_uy_quyen, von_uy_quyen_chu, ty_le_uq (trên phần vốn của tổ chức), ty_le_uq_vdl, thoi_diem_dai_dien, cua_ten),
//   so_nguoi_uq; thoi_han_hoat_dong, so_lan_hop_hdtv, dia_chi_cn_vpdd; thanh_vien[] / co_dong[] thêm nguoi_uq (tên người đại diện
//   theo ủy quyền nếu thành viên là tổ chức).
// Danh sách: thanh_vien[], co_dong[], huong_loi[], nganh[] — mỗi phần tử có các hậu tố trên KHÔNG tiền tố, thêm:
//   stt, von_gop, von_gop_chu, ty_le, so_phieu, loai_tai_san, thoi_han_gop, vai_tro (Thành viên / Chủ tịch HĐTV…),
//   so_co_phan, gia_tri_co_phan, loai_co_phan, chu_tich (đúng/sai)
//   huong_loi: tl_von_tt tl_von_gt tl_von_tong tl_cp_tt tl_cp_gt tl_cp_tong (chuỗi "36%" hoặc rỗng), ql_dn ("X" = người quản lý
//     doanh nghiệp, cột 18 Mẫu 10), hl_gian_tiep (hàng trống cho chủ sở hữu gián tiếp) — chỉ CÁ NHÂN, xem khối "Chủ sở hữu hưởng lợi"
//   chữ ký Điều lệ: thanh_vien_ky[] {ho_ten_1, ky_thay_1, ho_ten_2, ky_thay_2}, thanh_vien_ky_le[] {ho_ten_le, ky_thay_le},
//     co_dong_ky[] {ho_ten_1, ky_thay_1, ho_ten_2, ky_thay_2} — ho_ten_* = người ký (nguoi_ky), ky_thay_* = "(ĐẠI DIỆN CÔNG TY …)"
//   csh_uq[] / co_csh_uq: người đại diện theo ủy quyền của chủ sở hữu 1TV là tổ chức (Mẫu 2 mục 5.b) · tc_la_cp: tổ chức góp vốn đầu
//     tiên là công ty cổ phần (theo tên) → Văn bản cử người đại diện mẫu VB_CU_DD_CP
//   nganh: stt ten (có xuống dòng "Chi tiết: …") ma chinh ("X" hoặc rỗng)
// Xem cuối hàm chuanBiDuLieu để biết đủ tên.
import { numberToVietnameseWords } from '../../numberToWords.js'
import { theThongTin } from '../thongTin.js'
import { NOI_DUNG_THAY_DOI, noiDungLabel, loaiGiayDeNghi } from '../nhom.js'
import { LOAI_HINH_TO_CHUC } from '../loaiHinhToChuc.js'

const TIEN = n => (n == null || n === '' ? '' : Math.round(Number(n)).toLocaleString('de-DE')) // 1.000.000
// Tỷ lệ % làm tròn 3 chữ số thập phân, dấu phẩy thập phân (66,667%) — phòng pháp lý chốt 18/11/2026 (trước: 2 số, dấu chấm)
const tyLe = (a, b) => (b ? 100 * a / b : 0)
export const inTyLe = x => String(+(+x).toFixed(3)).replace('.', ',') + '%'
const PT = (a, b) => (b ? inTyLe(tyLe(a, b)) : '')
const chu = n => (n ? numberToVietnameseWords(n) + ' đồng' : '')
const hoa = s => (s || '').toLocaleUpperCase('vi-VN')
const soChu = n => (n ? numberToVietnameseWords(n).toLocaleLowerCase('vi-VN') : '') // 7 → "bảy"

export const NOI_CAP_CCCD = 'Cục Cảnh sát Quản lý hành chính về trật tự xã hội'
const laCanCuoc = loai => !loai || /căn cước|định danh/i.test(loai)

export function noiDiaChi(d) {
  if (!d) return ''
  return [d.so_nha, d.xa, d.tinh, d.quoc_gia || (d.so_nha || d.xa || d.tinh ? 'Việt Nam' : '')].filter(Boolean).join(', ')
}

function giayToSo(loai) {
  const l = String(loai || '').trim()
  if (!l || /^căn cước$/i.test(l)) return 'Thẻ Căn cước số'
  if (/^căn cước công dân$/i.test(l)) return 'Thẻ Căn cước công dân số'
  return l.charAt(0).toUpperCase() + l.slice(1) + ' số'
}

function nguoi(p, tienTo = '') {
  p = p || {}   // null (VD thư ký chưa chọn) như không có người
  const t = k => tienTo + k
  const tt = p.thuong_tru || {}, ll = p.lien_lac || p.thuong_tru || {}
  return {
    [t('danh_xung')]: p.gioi_tinh === 'Nữ' ? 'Bà' : p.gioi_tinh === 'Nam' ? 'Ông' : '',
    [t('ho_ten')]: hoa(p.ho_ten),
    [t('gioi_tinh')]: p.gioi_tinh || '',
    [t('ngay_sinh')]: p.ngay_sinh || '',
    [t('dan_toc')]: p.dan_toc || '',
    [t('quoc_tich')]: p.quoc_tich || (p.la_to_chuc ? 'Việt Nam' : ''),   // tổ chức chưa có ô quốc tịch → doanh nghiệp Việt Nam
    [t('loai_giay_to')]: p.loai_giay_to || '',
    // tên ngắn của loại giấy tờ, in trong ô bảng Mẫu 6/7/10 ("CCCD số: …")
    [t('giay_to_ngan')]: ({ 'Căn cước công dân': 'CCCD', 'Chứng minh nhân dân': 'CMND' })[p.loai_giay_to] || p.loai_giay_to || '',
    [t('so_giay_to')]: p.so_giay_to || '',
    // nhãn số giấy tờ trong lời văn (Quyết định / Biên bản bổ nhiệm): "Thẻ Căn cước", "Thẻ Căn cước công dân", "Hộ chiếu",
    // "Chứng minh nhân dân" — theo đúng giấy tờ của người (trước 18/11/2026 in cố định "Thẻ Căn cước công dân")
    [t('giay_to_so')]: giayToSo(p.loai_giay_to),
    [t('ngay_cap')]: p.ngay_cap || '',
    [t('noi_cap')]: p.noi_cap || '',
    [t('dia_chi_thuong_tru')]: noiDiaChi(p.thuong_tru),
    [t('tt_so_nha')]: tt.so_nha || '', [t('tt_xa')]: tt.xa || '', [t('tt_tinh')]: tt.tinh || '',
    [t('tt_quoc_gia')]: tt.quoc_gia || (tt.tinh ? 'Việt Nam' : ''),
    [t('dia_chi_lien_lac')]: noiDiaChi(ll),
    // địa chỉ liên lạc bỏ ", Việt Nam" (ô bảng thành viên Điều lệ 2TV); địa chỉ nước ngoài vẫn giữ tên nước
    [t('dia_chi_lien_lac_ngan')]: [ll.so_nha, ll.xa, ll.tinh, ll.quoc_gia && ll.quoc_gia !== 'Việt Nam' ? ll.quoc_gia : ''].filter(Boolean).join(', '),
    [t('ll_so_nha')]: ll.so_nha || '', [t('ll_xa')]: ll.xa || '', [t('ll_tinh')]: ll.tinh || '',
    [t('ll_quoc_gia')]: ll.quoc_gia || (ll.tinh ? 'Việt Nam' : ''),
    [t('dien_thoai')]: p.dien_thoai || '',
    [t('email')]: p.email || '',
    [t('chuc_danh')]: p.chuc_danh || '',
    [t('chuc_danh_hoa')]: hoa(p.chuc_danh),
    // Quốc tịch / Dân tộc ở bảng Mẫu 6, 7, 10: pháp lý chốt 17/11/2026 — giấy tờ là căn cước thì ĐỂ TRỐNG, hộ chiếu /
    // giấy tờ khác thì điền
    // người là TỔ CHỨC (sql/61)
    [t('la_to_chuc')]: !!p.la_to_chuc, [t('la_ca_nhan')]: !p.la_to_chuc,
    [t('ma_so_dn')]: p.ma_so_dn || '', [t('ngay_cap_dn')]: p.ngay_cap_dn || '', [t('noi_cap_dn')]: p.noi_cap_dn || '',
    [t('dai_dien_ten')]: hoa(p.dai_dien_ten), [t('dai_dien_chuc_danh')]: p.dai_dien_chuc_danh || '',
    // loại hình của tổ chức (sql/68): mã + nhãn ({…_loai_hinh_tc_ten} "Công ty cổ phần"…)
    [t('loai_hinh_tc')]: p.loai_hinh_tc || '', [t('loai_hinh_tc_ten')]: (LOAI_HINH_TO_CHUC.find(([k]) => k === p.loai_hinh_tc) || [])[1] || '',
    [t('qt_bang')]: laCanCuoc(p.loai_giay_to) ? '' : p.quoc_tich || '',
    [t('dt_bang')]: laCanCuoc(p.loai_giay_to) ? '' : p.dan_toc || '',
  }
}

function banGiao(bg = {}, sv = {}) {
  const [y, m, d] = String(bg.ngay || '').split('-')
  return {
    bg_ngay_d: d || '……', bg_thang: m || '……', bg_nam: y || '………',
    bg_nguoi_nhan: bg.nguoi_nhan || '', bg_nguoi_nhan_hoa: hoa(bg.nguoi_nhan),
    bg_muc: (bg.muc || []).map((x, i) => ({ stt: i + 1, ten: x.ten || '', so_luong: x.so_luong || '', ghi_chu: x.ghi_chu || '' })),
    bg_ghi_chu: bg.ghi_chu || '', bg_co_ghi_chu: !!bg.ghi_chu,
    sv_ten: hoa(sv.ten), sv_dia_chi: sv.dia_chi || '', sv_mst: sv.mst || '', sv_dien_thoai: sv.dien_thoai || '',
  }
}

const CHU_TICH = { '2tv': 'Chủ tịch Hội đồng thành viên', cp: 'Chủ tịch Hội đồng quản trị' }

// Người ký QUYẾT ĐỊNH của chủ sở hữu công ty TNHH một thành viên (pháp lý chốt 06/12/2026 — áp cho Thành lập mới, Tạm ngừng, Giải thể,
// Thay đổi): chủ sở hữu là CÁ NHÂN → "CHỦ SỞ HỮU" + tên chủ sở hữu; chủ sở hữu là TỔ CHỨC → mô hình Chủ tịch công ty: Chủ tịch công ty
// ký; mô hình Hội đồng thành viên: Chủ tịch Hội đồng thành viên ký. Tên lấy ở người đại diện theo pháp luật có chức danh "Chủ tịch…"
// (hoặc hs.chu_tich); chưa có thì để trống → in chấm cho viết tay. Chức danh nhiều dòng: docxtemplater tự xuống dòng trong MỘT đoạn.
function kyQuyetDinh(hs) {
  const cty = hs.cty || {}
  if (!cty.csh_la_to_chuc) return { ky_qd_co_quan: 'CHỦ SỞ HỮU', ky_qd_chuc_danh: 'CHỦ SỞ HỮU', ky_qd_ghi_chu: '(Ký, ghi rõ họ tên)', ky_qd_ten: hs.chu_so_huu?.ho_ten ? hoa(hs.chu_so_huu.ho_ten) : undefined, ky_qd_to_chuc: false }
  // mô hình Chủ tịch công ty mà chưa ai trong danh sách đại diện theo pháp luật mang chức danh "Chủ tịch…": chủ sở hữu chỉ cử MỘT người
  // đại diện theo ủy quyền → người đó là Chủ tịch công ty (Điều 79 LDN 2020). Mô hình HĐTV không suy được ai là Chủ tịch → để trống.
  const uq = hs.dai_dien_uy_quyen || []
  const chuTich = hs.chu_tich || (hs.ds_dai_dien || []).find(p => /chủ tịch/i.test(p.chuc_danh || '')) || (/chủ tịch/i.test(hs.dai_dien?.chuc_danh || '') ? hs.dai_dien : null)
    || (cty.mo_hinh !== 'hdtv' && uq.length === 1 ? uq[0] : null)
  return {
    // dòng cơ quan ra quyết định dưới tiêu đề (phòng pháp lý chốt 07/12/2026, CHỈ quyết định bổ nhiệm GĐ của hồ sơ thành lập mới)
    ky_qd_co_quan: cty.mo_hinh === 'hdtv' ? 'HỘI ĐỒNG THÀNH VIÊN' : 'CHỦ TỊCH CÔNG TY',
    ky_qd_chuc_danh: cty.mo_hinh === 'hdtv' ? 'TM. HỘI ĐỒNG THÀNH VIÊN\nCHỦ TỊCH HỘI ĐỒNG THÀNH VIÊN' : 'CHỦ TỊCH CÔNG TY',
    // chưa xác định được Chủ tịch → undefined (KHÔNG phải '') để bộ điền in "…………" cho viết tay
    ky_qd_ghi_chu: '(Ký, ghi rõ họ tên và đóng dấu)', ky_qd_ten: chuTich?.ho_ten ? hoa(chuTich.ho_ten) : undefined, ky_qd_to_chuc: true,
  }
}

// Người ký quyết định của chủ sở hữu 1TV trong hồ sơ THAY ĐỔI / GIẢI THỂ / TẠM NGỪNG / HOẠT ĐỘNG LẠI / ĐƠN VỊ PHỤ THUỘC (phòng pháp lý chốt
// 07/12/2026): dòng "CHỦ SỞ HỮU" dưới tiêu đề GIỮ NGUYÊN; chủ sở hữu là tổ chức thì người ký là ĐẠI DIỆN CHỦ SỞ HỮU CÔNG TY = người đại
// diện theo pháp luật của tổ chức chủ sở hữu (csh_dai_dien_ten). Khác kyQuyetDinh (chỉ QĐ bổ nhiệm GĐ của thành lập mới).
function kyCsh(hs) {
  const cty = hs.cty || {}, csh = hs.chu_so_huu || {}
  if (!cty.csh_la_to_chuc && !csh.la_to_chuc) return { ky_csh_chuc_danh: 'CHỦ SỞ HỮU', ky_csh_ghi_chu: '(Ký, ghi rõ họ tên)', ky_csh_ten: csh.ho_ten ? hoa(csh.ho_ten) : undefined }
  return {
    ky_csh_chuc_danh: 'ĐẠI DIỆN CHỦ SỞ HỮU CÔNG TY', ky_csh_ghi_chu: '(Ký, ghi rõ họ tên và đóng dấu)',
    ky_csh_ten: csh.dai_dien_ten ? hoa(csh.dai_dien_ten) : undefined,
  }
}

// ─── HỒ SƠ THAY ĐỔI ĐĂNG KÝ DOANH NGHIỆP — NGƯỜI KÝ + QUYẾT ĐỊNH (phòng pháp lý 15/12/2026, nhật ký sheet "Thaydoi" mục 10–14) ───
// MỘT luật người ký cho cả bộ hồ sơ thay đổi (lib/phaply/word/mauThuTuc/thayDoi.js):
//   • Giấy ủy quyền + Giấy đề nghị (Mẫu 12, 13) — thẻ {ky_gdn_*}: thường do NGƯỜI ĐẠI DIỆN THEO PHÁP LUẬT (hiện tại) ký; có đổi người đại
//     diện (td_dai_dien) → Chủ tịch công ty / Chủ tịch HĐTV / Chủ tịch HĐQT (SAU thay đổi) ký; đổi chủ sở hữu 1TV (td_chu_so_huu) → CHỦ SỞ
//     HỮU MỚI ký (cá nhân: chính họ; tổ chức: người đại diện theo pháp luật của tổ chức). Ô thong_tin.nguoi_ky ('dd' | 'ct' | 'dm' | 'nb')
//     ghi đè tay; 'tu_dong' / trống = theo luật.
//     "Chủ tịch SAU thay đổi": 1TV chủ sở hữu cá nhân → chủ sở hữu (LDN 2020 Điều 85: chủ sở hữu đồng thời là Chủ tịch công ty); còn lại:
//     Chủ tịch hiện tại, TRỪ khi Chủ tịch hiện tại chính là người đại diện bị thay (Chủ tịch kiêm đại diện) → Chủ tịch MỚI được bầu = người
//     đại diện mới (nhóm ô dm_ — như bản ĐHĐCĐ phòng gửi: người ký Chủ tịch HĐQT là người đại diện mới). Khác thì chọn tay ô nguoi_ky.
//   • Mẫu 13 — {ky_m13_*}: như {ky_gdn_*}; nếu ô nguoi_ky chọn "người đại diện hiện tại" (không được ký Mẫu 13) thì Chủ tịch sau thay đổi.
//   • Mẫu 15 — {ky_m15_moi_*} chủ sở hữu mới, {ky_m15_cu_*} chủ sở hữu cũ (tổ chức → người đại diện theo pháp luật của tổ chức ký, kèm
//     dòng {…_thay} "(ĐẠI DIỆN …)"); thừa kế (thong_tin.csh_ly_do = 'thua_ke') → không có phần ký chủ sở hữu cũ ({#m15_co_csh_cu}).
//   • Mẫu 6 / 7 — {ky_ds_*}: người đại diện theo pháp luật CŨ (hiện tại); chuyển đổi loại hình + đổi người đại diện → Chủ tịch HĐTV / HĐQT
//     của công ty sau chuyển đổi. Mẫu 10: {dd_ho_ten} (người đại diện CŨ) — không đổi.
//   • Quyết định CSH / HĐTV / ĐHĐCĐ: người ký giữ như cũ ({ky_csh_*} / {ct_ho_ten}).
const CHU_TICH_HOA = { '1tv': 'CHỦ TỊCH CÔNG TY', '2tv': 'CHỦ TỊCH HỘI ĐỒNG THÀNH VIÊN', cp: 'CHỦ TỊCH HỘI ĐỒNG QUẢN TRỊ' }
const CHU_TICH_VT = { '1tv': 'Chủ tịch công ty', '2tv': 'Chủ tịch Hội đồng thành viên', cp: 'Chủ tịch Hội đồng quản trị' }
const coChu = v => v != null && String(v).trim() !== ''
// một người khai ở nhóm ô thông tin thủ tục tt_<t>_… (dm người đại diện mới, nb chủ sở hữu mới, nbd người đại diện của chủ sở hữu mới
// là tổ chức) → khuôn Nguoi. Chưa nhập họ tên → null
function nguoiTT(tt, t, them = {}) {
  if (!coChu(tt[t + '_ho_ten'])) return null
  const dc = tt[t + '_dia_chi'] || {}
  const diaChi = dc.so_nha || dc.xa || dc.tinh ? { so_nha: dc.so_nha || '', xa: dc.xa || '', tinh: dc.tinh || '', quoc_gia: 'Việt Nam' } : null
  return { ho_ten: tt[t + '_ho_ten'], gioi_tinh: ({ nam: 'Nam', nu: 'Nữ' })[tt[t + '_gioi_tinh']] || '', ngay_sinh: tt[t + '_ngay_sinh'] || '',
    loai_giay_to: 'Căn cước', so_giay_to: tt[t + '_so_giay_to'] || '', ngay_cap: tt[t + '_ngay_cap'] || '', noi_cap: tt[t + '_noi_cap'] ?? NOI_CAP_CCCD,
    thuong_tru: diaChi, lien_lac: diaChi, dien_thoai: tt[t + '_dien_thoai'] || '', email: tt[t + '_email'] || '', chuc_danh: tt[t + '_chuc_danh'] || '', ...them }
}
const laCung = (a, b) => !!a && !!b && (coChu(a.so_giay_to) && coChu(b.so_giay_to)
  ? String(a.so_giay_to).replace(/\s/g, '') === String(b.so_giay_to).replace(/\s/g, '') : hoa(a.ho_ten) === hoa(b.ho_ten))
// người ký → bộ thẻ tiền tố t: …_chuc_danh (dòng chức danh IN HOA trên chỗ ký), …_ten (họ tên in hoa; chưa có → undefined = "…………" viết tay),
// …_vai_tro (lời văn: "người đại diện theo pháp luật"…), …_ky_thay ("(ĐẠI DIỆN …)" khi ký thay tổ chức), …_ma, + các hậu tố người của nguoi()
function theKy(t, ma, p, chucDanh, vaiTro, kyThay = '') {
  return { ...nguoi(p, t), [t + 'ma']: ma, [t + 'chuc_danh']: chucDanh, [t + 'vai_tro']: vaiTro, [t + 'ky_thay']: kyThay,
    [t + 'ten']: p && coChu(p.ho_ten) ? hoa(p.ho_ten) : undefined }
}
// Loại tài sản góp vốn (Mẫu 6 / 7 chú thích 3 — phòng pháp lý 15/12/2026 mục 12.2): danh sách để giao diện cho chọn (ô loai_tai_san của
// thành viên / cổ đông); "Ngoại tệ…" / "Tài sản khác…" ghi rõ thêm.
export const LOAI_TAI_SAN_GOP_VON = ['Đồng Việt Nam', 'Ngoại tệ tự do chuyển đổi (ghi rõ loại ngoại tệ, số tiền được góp bằng mỗi loại ngoại tệ)', 'Vàng',
  'Quyền sử dụng đất, quyền sở hữu trí tuệ, công nghệ, bí quyết kỹ thuật', 'Tài sản khác (ghi rõ loại tài sản, số lượng và giá trị còn lại của mỗi loại tài sản)']

function hoSoThayDoi(hs, lh, chuTichCty, kyQd, vdl) {
  const tt = hs.thong_tin || {}
  const nd = hs.noi_dung_thay_doi || []
  const co = k => nd.includes(k)
  const cty = hs.cty || {}
  const csh = hs.chu_so_huu || null
  const cshToChuc = !!(csh?.la_to_chuc || cty.csh_la_to_chuc)
  const dd = hs.dai_dien || (hs.ds_dai_dien || [])[0] || null
  const dm = nguoiTT(tt, 'dm')
  // chủ sở hữu MỚI (1TV): cá nhân = nhóm ô nb_; tổ chức (tt.nb_la_to_chuc) = nb_tc_… + người đại diện theo pháp luật của tổ chức (nb_tc_dai_dien,
  // nếu người khai ở nhóm nbd_ là người đại diện theo pháp luật đó thì lấy đủ thông tin của họ)
  const nbToChuc = !!tt.nb_la_to_chuc
  const nbd = nguoiTT(tt, 'nbd')
  const nbTc = nbToChuc ? (nbd && tt.nbd_la_dd && (!coChu(tt.nb_tc_dai_dien) || hoa(tt.nb_tc_dai_dien) === hoa(nbd.ho_ten)) ? nbd
    : coChu(tt.nb_tc_dai_dien) ? { ho_ten: tt.nb_tc_dai_dien } : null) : null
  const nb = nbToChuc ? nbTc : nguoiTT(tt, 'nb')
  const nbThay = nbToChuc && coChu(tt.nb_tc_ten) ? '(ĐẠI DIỆN ' + hoa(tt.nb_tc_ten) + ')' : ''
  // Chủ tịch hiện tại: 1TV cá nhân = chủ sở hữu; 1TV tổ chức = Chủ tịch công ty / HĐTV theo kyQuyetDinh; 2TV / CP = thành viên / cổ đông Chủ tịch
  const ctHt = lh === '1tv' ? (cshToChuc ? (coChu(kyQd.ky_qd_ten) ? (hs.chu_tich || (hs.ds_dai_dien || []).find(p => hoa(p.ho_ten) === kyQd.ky_qd_ten)
      || (hs.dai_dien_uy_quyen || []).find(p => hoa(p.ho_ten) === kyQd.ky_qd_ten) || { ho_ten: kyQd.ky_qd_ten }) : null) : csh)
    : chuTichCty || (hs.ds_dai_dien || []).find(p => /chủ tịch/i.test(p.chuc_danh || '')) || null
  // Chủ tịch SAU thay đổi người đại diện
  // phòng chốt 17/12/2026: có thể BẦU LẠI Chủ tịch mới là người thứ ba (tt.ct_moi_khac + nhóm ô ctm_) → người đó là Chủ tịch sau thay đổi
  const ctm = tt.ct_moi_khac ? nguoiTT(tt, 'ctm') : null
  const ctSau = lh === '1tv' && !cshToChuc ? { ma: 'ct', p: csh }
    : ctm && co('dai_dien') ? { ma: 'ctm', p: ctm }
    : ctHt && dd && laCung(ctHt, dd) && co('dai_dien') ? { ma: 'dm', p: dm } : { ma: 'ct', p: ctHt }
  const tieuDeCt = CHU_TICH_HOA[lh] || 'CHỦ TỊCH CÔNG TY', vaiTroCt = CHU_TICH_VT[lh] || 'Chủ tịch công ty'
  const kyTheoMa = (t, ma, m13 = false) => {
    // phòng pháp lý (bảng chỉ tiêu mục 5 + nhật ký mục 14.4): CHỦ SỞ HỮU MỚI ký giấy ủy quyền, giấy đề nghị → chức danh "CHỦ SỞ HỮU"; tổ chức →
    // người đại diện theo pháp luật của tổ chức ký, chức danh "ĐẠI DIỆN CHỦ SỞ HỮU CÔNG TY" + dòng "(ĐẠI DIỆN …)"
    // Mẫu 13 (phòng chốt 17/12/2026: "theo mẫu nhà nước" — chỉ Chủ tịch công ty / Chủ tịch HĐTV / Chủ tịch HĐQT / người được ủy quyền / người
    // đại diện): chủ sở hữu mới cá nhân của 1TV là Chủ tịch công ty; tổ chức → người đại diện của chủ sở hữu
    if (ma === 'nb' && lh === '1tv' && m13) return theKy(t, 'nb', nb, nbToChuc ? 'NGƯỜI ĐẠI DIỆN' : 'CHỦ TỊCH CÔNG TY', nbToChuc ? 'người đại diện của chủ sở hữu' : 'Chủ tịch công ty', nbThay)
    if (ma === 'nb' && lh === '1tv') return theKy(t, 'nb', nb, nbToChuc ? 'ĐẠI DIỆN CHỦ SỞ HỮU CÔNG TY' : 'CHỦ SỞ HỮU', 'chủ sở hữu', nbThay)
    if (ma === 'ctm') return theKy(t, 'ctm', ctm, tieuDeCt, vaiTroCt)
    if (ma === 'ct') return theKy(t, 'ct', ctHt, tieuDeCt, vaiTroCt)
    if (ma === 'dm') return theKy(t, 'dm', dm, tieuDeCt, vaiTroCt)
    return theKy(t, 'dd', dd, 'NGƯỜI ĐẠI DIỆN THEO PHÁP LUẬT', 'người đại diện theo pháp luật')
  }
  const chon = ['dd', 'ct', 'dm', 'ctm', 'nb'].includes(tt.nguoi_ky) ? tt.nguoi_ky : null
  const maGdn = chon || (lh === '1tv' && co('chu_so_huu') ? 'nb' : co('dai_dien') ? ctSau.ma : 'dd')
  const gdn = kyTheoMa('ky_gdn_', maGdn)
  const maM13 = maGdn === 'dd' || (maGdn === 'nb' && lh !== '1tv') ? ctSau.ma : maGdn
  const m13 = kyTheoMa('ky_m13_', maM13, true)

  // Mẫu 13: thông tin TẤT CẢ người đại diện theo pháp luật SAU thay đổi (phòng mục 13.3) = người đại diện mới + những người đại diện còn lại
  // (người bị thay = người đại diện đang lưu ở hồ sơ, dai_dien)
  const conLai = (hs.ds_dai_dien || []).filter(p => !laCung(p, dd))
  const m13Ds = [dm || {}, ...conLai].map((p, i) => ({ ...nguoi(p), stt: i + 1, chuc_danh: p.chuc_danh || '' }))

  // Mẫu 15: chủ sở hữu cũ (thừa kế → không có phần ký), bảng người đại diện của chủ sở hữu mới là tổ chức (nhóm ô nbd_): người đại diện theo
  // pháp luật thì KHÔNG kê khai vốn được ủy quyền; tỷ lệ = phần vốn được ủy quyền / tổng vốn góp của chủ sở hữu (= vốn điều lệ)
  const thuaKe = tt.csh_ly_do === 'thua_ke'
  const cuP = csh && !thuaKe ? (cshToChuc ? (coChu(csh.dai_dien_ten) ? { ho_ten: csh.dai_dien_ten } : null) : csh) : null
  const vonSau = Number(tt.von_moi) || vdl
  // phòng chốt 17/12/2026: nhiều người đại diện theo ủy quyền phần vốn góp → kê đủ (nhóm ô nbd_, nbd2_, nbd3_; chỉ người đầu chọn được "là người
  // đại diện theo pháp luật")
  const m15Uq = !nbToChuc ? [] : [['nbd', !!tt.nbd_la_dd], ['nbd2', false], ['nbd3', false]].map(([t, laDd]) => [nguoiTT(tt, t), t, laDd]).filter(([p]) => p)
    .map(([p, t, laDd], i) => ({ ...nguoi(p), stt: i + 1, la_dd: laDd,
      vai_tro: laDd ? 'Người đại diện theo pháp luật' : 'Người đại diện theo ủy quyền',
      von_uy_quyen: laDd ? '' : TIEN(tt[t + '_von']), ty_le_uq: laDd || !Number(tt[t + '_von']) ? '' : PT(Number(tt[t + '_von']), vonSau),
      thoi_diem_dai_dien: laDd ? '' : tt[t + '_thoi_diem'] || '' }))

  // Mẫu 6 / 7: người ký cuối trang
  const chuyenDoiDd = co('chuyen_doi') && co('dai_dien')
  const kyDs = chuyenDoiDd ? { ky_ds_chuc_danh: tieuDeCt, ky_ds_ten: ctHt?.ho_ten ? hoa(ctHt.ho_ten) : undefined }
    : { ky_ds_chuc_danh: 'NGƯỜI ĐẠI DIỆN THEO PHÁP LUẬT', ky_ds_ten: dd?.ho_ten ? hoa(dd.ho_ten) : undefined }

  // QUYẾT ĐỊNH CSH / HĐTV / ĐHĐCĐ (phòng mục 11): CHỈ các chỉ tiêu dưới đây, MỖI chỉ tiêu MỘT ĐIỀU, đánh số liên tục theo thứ tự bản phòng
  // (tên → trụ sở → ngành → người đại diện → vốn → thành viên 2TV), rồi 3 điều chung (giao thực hiện, thi hành, hiệu lực)
  const ngThem = (tt.nganh_them || []).length > 0, ngBo = (tt.nganh_bo || []).length > 0, ngSua = (tt.nganh_sua || []).length > 0
  const dieu = [['ten', co('ten')], ['dia_chi', co('dia_chi')], ['nganh', co('nganh')], ['dai_dien', co('dai_dien')],
    ['von', co('tang_von') || co('giam_von')], ['thanh_vien', lh === '2tv' && co('thanh_vien') && tt.tv_kieu === 'tang_von']].filter(([, c]) => c).map(([k]) => k)
  const soDieu = Object.fromEntries(dieu.map((k, i) => ['qd_dieu_' + k, i + 1]))
  const n = dieu.length
  // Quyết định của chủ sở hữu khi ĐỔI CHỦ SỞ HỮU 1TV (phòng mục 14.4: chủ sở hữu MỚI ký giấy ủy quyền, giấy đề nghị "và còn lại") →
  // ghi đè {ky_csh_*} của kyCsh: chủ sở hữu mới cá nhân ký; tổ chức → người đại diện theo pháp luật của tổ chức ký, đóng dấu
  const kyCshMoi = lh === '1tv' && co('chu_so_huu') ? (nbToChuc
    ? { ky_csh_chuc_danh: 'ĐẠI DIỆN CHỦ SỞ HỮU CÔNG TY', ky_csh_ghi_chu: '(Ký, ghi rõ họ tên và đóng dấu)', ky_csh_ten: nb?.ho_ten ? hoa(nb.ho_ten) : undefined }
    : { ky_csh_chuc_danh: 'CHỦ SỞ HỮU', ky_csh_ghi_chu: '(Ký, ghi rõ họ tên)', ky_csh_ten: nb?.ho_ten ? hoa(nb.ho_ten) : undefined }) : {}
  return {
    ...gdn, ...m13, ...kyDs, ...kyCshMoi,
    m13_dai_dien: m13Ds, m13_nhieu: m13Ds.length > 1,
    m15_thua_ke: thuaKe, m15_co_csh_cu: !thuaKe, m15_uq: m15Uq, m15_co_uq: m15Uq.length > 0,
    ...theKy('ky_m15_moi_', 'nb', nb, 'CHỦ SỞ HỮU MỚI', 'chủ sở hữu mới', nbThay),
    ...theKy('ky_m15_cu_', 'csh', cuP, 'CHỦ SỞ HỮU CŨ', 'chủ sở hữu cũ', !thuaKe && cshToChuc && csh?.ho_ten ? '(ĐẠI DIỆN ' + hoa(csh.ho_ten) + ')' : ''),
    // quyết định: số điều của từng chỉ tiêu (chỉ tiêu không chọn → không có thẻ, khối của nó cũng không in) + 3 điều chung
    qd_dieu_ten: '', qd_dieu_dia_chi: '', qd_dieu_nganh: '', qd_dieu_dai_dien: '', qd_dieu_von: '', qd_dieu_thanh_vien: '', ...soDieu,
    qd_dieu_giao: n + 1, qd_dieu_thi_hanh: n + 2, qd_dieu_hieu_luc: n + 3,
    qd_co_thanh_vien: lh === '2tv' && co('thanh_vien') && tt.tv_kieu === 'tang_von',
    // ngành: bảng nào trống thì không in; điều ngành mở đầu bằng bảng đầu tiên có dữ liệu (bổ sung → bỏ → sửa đổi chi tiết, như bản phòng)
    nganh_co_them: ngThem || (!ngBo && !ngSua), nganh_co_bo: ngBo, nganh_co_sua: ngSua,
    qd_nganh_bo_dau: ngBo && !ngThem, qd_nganh_sua_dau: ngSua && !ngThem && !ngBo,
  }
}

// Điều lệ bổ sung: nhiều người đại diện theo pháp luật + người đại diện theo ủy quyền của chủ sở hữu / thành viên là tổ chức
function dieuLeBoSung(hs, vdl, menhGia) {
  const dsDd = (hs.ds_dai_dien?.length ? hs.ds_dai_dien : hs.dai_dien ? [hs.dai_dien] : []).map((p, i) => ({
    ...nguoi(p), stt: i + 1, chuc_danh: p.chuc_danh || '', quyen_han: p.quyen_han || '',
    la_chu_tich: /chủ tịch/i.test(p.chuc_danh || ''), la_gd: /^\s*(tổng\s+)?giám đốc\s*$/i.test(p.chuc_danh || ''),   // không gồm Phó Giám đốc / Chủ tịch kiêm
    co_quyen_han: !!String(p.quyen_han || '').trim(),
  }))
  // phần vốn của tổ chức mà người đại diện theo ủy quyền đứng tên: 1TV = cả vốn điều lệ; 2TV / CP = phần của thành viên / cổ đông đó
  const vonCua = id => {
    const tv = hs.thanh_vien?.find(v => v.person_id === id)
    if (tv) return Number(tv.von_gop) || 0
    const cd = hs.co_dong?.find(v => v.person_id === id)
    if (cd) return (Number(cd.so_co_phan) || 0) * menhGia
    return vdl
  }
  const dsUq = (hs.dai_dien_uy_quyen || []).map((u, i) => {
    const goc = vonCua(u.cua_person_id) || vdl
    return {
      ...nguoi(u), stt: i + 1, cua_ten: hoa(u.cua_ten || hs.chu_so_huu?.ho_ten),
      von_uy_quyen: TIEN(u.von_uy_quyen), von_uy_quyen_chu: chu(u.von_uy_quyen),
      ty_le_uq: PT(u.von_uy_quyen || 0, goc), ty_le_uq_vdl: PT(u.von_uy_quyen || 0, vdl),
      thoi_diem_dai_dien: u.thoi_diem_dai_dien || 'Kể từ ngày được cấp Giấy chứng nhận đăng ký doanh nghiệp',
    }
  })
  const cty = hs.cty || {}
  return {
    ds_dai_dien: dsDd, so_dai_dien: String(dsDd.length || 1).padStart(2, '0'), so_dai_dien_chu: soChu(dsDd.length || 1),
    nhieu_dai_dien: dsDd.length > 1, mot_dai_dien: dsDd.length <= 1,
    dai_dien_uq: dsUq, so_nguoi_uq: String(dsUq.length).padStart(2, '0'), so_nguoi_uq_chu: soChu(dsUq.length),
    co_nguoi_uq: dsUq.length > 0, nhieu_nguoi_uq: dsUq.length > 1,
    thoi_han_hoat_dong: cty.thoi_han_hoat_dong || '50 năm',
    so_lan_hop_hdtv: cty.so_lan_hop_hdtv || '01',
    dia_chi_cn_vpdd: cty.dia_chi_cn_vpdd || '', co_cn_vpdd: !!String(cty.dia_chi_cn_vpdd || '').trim(),
    csh_to_chuc: !!cty.csh_la_to_chuc,
    // Mẫu 2 mục 5.b (phòng pháp lý 06/12/2026): bảng người đại diện theo ủy quyền của chủ sở hữu là tổ chức — chỉ công ty 1TV có
    // "chủ sở hữu là tổ chức"; còn lại danh sách rỗng → mẫu in một hàng trống
    csh_uq: hs.loai_hinh === '1tv' && cty.csh_la_to_chuc ? dsUq : [], co_csh_uq: hs.loai_hinh === '1tv' && !!cty.csh_la_to_chuc && dsUq.length > 0,
    // thành viên 2TV / cổ đông là TỔ CHỨC đầu tiên (Văn bản cử người đại diện phần vốn góp) — tiền tố tc_
    ...(() => {
      const ds = [...(hs.thanh_vien || []).map(v => ({ ...v, _von: Number(v.von_gop) || 0 })), ...(hs.co_dong || []).map(v => ({ ...v, _von: (Number(v.so_co_phan) || 0) * menhGia }))]
      const tc = ds.find(v => v.la_to_chuc)
      // tc_la_cp: tổ chức đó là CÔNG TY CỔ PHẦN → văn bản cử người đại diện theo mẫu riêng của phòng (VB_CU_DD_CP, 06/12/2026).
      // Loại hình lấy ở ô legal_people.loai_hinh_tc (sql/68, phòng chốt 07/12/2026); ô trống mới đoán theo tên ("… cổ phần …").
      return { co_tc_gop_von: !!tc, tc_la_cp: !!tc && (tc.loai_hinh_tc ? tc.loai_hinh_tc === 'cp' : /cổ\s*phần/i.test(tc.ho_ten || '')), ...nguoi(tc || {}, 'tc_'), tc_von: TIEN(tc?._von), tc_von_chu: chu(tc?._von), tc_ty_le: tc ? PT(tc._von, vdl) : '',
        tc_so_co_phan: TIEN(tc?.so_co_phan),   // cổ đông là tổ chức: số cổ phần (công ty cổ phần) — 2TV rỗng
        tc_uq: tc ? dsUq.filter((u, i) => (hs.dai_dien_uy_quyen || [])[i]?.cua_person_id === tc.person_id) : [] }
    })(),
  }
}

function tachToChuc(hs, thanhVien, coDong, vdl) {
  const danhLai = ds => ds.map((v, i) => ({ ...v, stt: i + 1 }))
  const tcCua = (ds, goc) => ds.map((v, i) => ({ ...v, person_id: goc?.[i]?.person_id })).filter(v => v.la_to_chuc)
  const tc = [...tcCua(thanhVien, hs.thanh_vien), ...tcCua(coDong, hs.co_dong)]
  const uq = (hs.dai_dien_uy_quyen || []).map(u => [u, tc.find(t => t.person_id && t.person_id === u.cua_person_id)]).filter(([, t]) => t)
    .map(([u, t], i) => ({ ...nguoi(u), stt: i + 1, ten_tv: t.ho_ten, von_uy_quyen: TIEN(u.von_uy_quyen), ty_le_uq: PT(u.von_uy_quyen || 0, vdl),
      thoi_diem_dai_dien: u.thoi_diem_dai_dien || 'Kể từ ngày được cấp Giấy chứng nhận đăng ký doanh nghiệp' }))
  return {
    thanh_vien_cn: danhLai(thanhVien.filter(v => !v.la_to_chuc)), thanh_vien_tc: danhLai(thanhVien.filter(v => v.la_to_chuc)),
    co_dong_cn: danhLai(coDong.filter(v => !v.la_to_chuc)), co_dong_tc: danhLai(coDong.filter(v => v.la_to_chuc)),
    co_tv_cn: thanhVien.some(v => !v.la_to_chuc), co_tv_tc: thanhVien.some(v => v.la_to_chuc),
    co_cd_cn: coDong.some(v => !v.la_to_chuc), co_cd_tc: coDong.some(v => v.la_to_chuc),
    uq_tv: uq, co_uq_tv: uq.length > 0,
  }
}

const ngayHoSo = (t, iso) => {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? { [t]: `${m[3]}/${m[2]}/${m[1]}`, [t + '_ngay']: m[3], [t + '_thang']: m[2], [t + '_nam']: m[1] } : { [t]: '', [t + '_ngay']: '', [t + '_thang']: '', [t + '_nam']: '' }
}

export function chuanBiDuLieu(hs) {
  const lh = hs.loai_hinh
  const cty = hs.cty || {}
  const vdl = Number(cty.von_dieu_le) || 0
  const quyUoc = Number(hs.quy_uoc_phieu) || 10000
  const menhGia = Number(cty.menh_gia) || 10000

  const uqCua = id => (hs.dai_dien_uy_quyen || []).filter(u => id && u.cua_person_id === id).map(u => hoa(u.ho_ten)).join(', ')
  // người KÝ / DỰ HỌP thay cho thành viên, cổ đông là TỔ CHỨC (pháp lý chốt 06/12/2026): người đại diện theo ủy quyền (chưa nhập thì người
  // đại diện của tổ chức); cá nhân thì chính họ. {nguoi_ky} = tên in dưới chỗ ký, {ky_thay} = dòng "(ĐẠI DIỆN CÔNG TY …)" (cá nhân: rỗng)
  const kyThay = v => v.la_to_chuc ? { nguoi_ky: uqCua(v.person_id) || hoa(v.dai_dien_ten), ky_thay: '(ĐẠI DIỆN ' + hoa(v.ho_ten) + ')' } : { nguoi_ky: hoa(v.ho_ten), ky_thay: '' }
  const thanhVien = (hs.thanh_vien || []).map((v, i) => ({
    nguoi_uq: uqCua(v.person_id), ...kyThay(v),
    ...nguoi(v), stt: i + 1, chu_tich: !!v.chu_tich,
    vai_tro: v.chu_tich ? CHU_TICH['2tv'] : 'Thành viên',
    von_gop: TIEN(v.von_gop), von_gop_chu: chu(v.von_gop), ty_le: PT(v.von_gop, vdl), ty_le_so: tyLe(v.von_gop || 0, vdl),
    so_phieu: TIEN(Math.round((v.von_gop || 0) / quyUoc)),
    loai_tai_san: v.loai_tai_san || 'Đồng Việt Nam', thoi_han_gop: v.thoi_han_gop || '',
  }))
  const tongCp = Math.round(vdl / menhGia)
  const coDong = (hs.co_dong || []).map((v, i) => {
    const gt = (v.so_co_phan || 0) * menhGia
    return {
      ...nguoi(v), stt: i + 1, chu_tich: !!v.chu_tich, nguoi_uq: uqCua(v.person_id), ...kyThay(v),
      vai_tro: v.chu_tich ? CHU_TICH.cp : 'Cổ đông sáng lập',
      so_co_phan: TIEN(v.so_co_phan), gia_tri_co_phan: TIEN(gt), von_gop: TIEN(gt), von_gop_chu: chu(gt),
      ty_le: PT(v.so_co_phan || 0, tongCp), ty_le_so: tyLe(v.so_co_phan || 0, tongCp), so_phieu: TIEN(Math.round(gt / quyUoc)),
      loai_co_phan: v.loai_co_phan || 'Cổ phần phổ thông', loai_tai_san: v.loai_tai_san || 'Đồng Việt Nam',
      thoi_han_gop: v.thoi_han_gop || '',
    }
  })

  // Chủ sở hữu hưởng lợi (Mẫu 10) — CHỈ LÀ CÁ NHÂN (phòng pháp lý 06/12/2026: không in tên công ty / tổ chức nữa):
  //  1. cá nhân sở hữu TRỰC TIẾP từ 25% vốn điều lệ / cổ phần có quyền biểu quyết (cột 9 + 11 hoặc 12 + 14) — như cũ;
  //  2. GIÁN TIẾP (phòng pháp lý 10/12/2026 — công ty con của công ty mẹ: CSHHL là CÁ NHÂN sở hữu công ty mẹ): nhân viên khai ở tab Người,
  //     vai trò "Chủ sở hữu hưởng lợi gián tiếp" (hs.chu_so_huu_gian_tiep: tổ chức cua_person_id + ty_le_tai_tc % tại tổ chức đó) →
  //     tỷ lệ gián tiếp = tỷ lệ của tổ chức tại công ty × ty_le_tai_tc. Cùng người vừa trực tiếp vừa gián tiếp (so khớp số giấy tờ, không
  //     có thì họ tên) → một hàng, tổng = trực tiếp + gián tiếp; in khi tổng từ 25%. Tổ chức từ 25% CHƯA khai ai đứng sau → một hàng TRỐNG
  //     (hl_gian_tiep) để viết tay — phòng chốt 07/12/2026: ưu tiên gián tiếp; tick "không xác định được" (thong_tin.hl_ql_dn) thì bỏ hàng này;
  //  3. không còn ai ở (1)(2): in NGƯỜI QUẢN LÝ DOANH NGHIỆP = mọi người đại diện theo pháp luật (ds_dai_dien, không có thì dai_dien),
  //     cột tỷ lệ để trống, đánh dấu "X" ở cột 18 "Người quản lý doanh nghiệp" (ql_dn).
  const TL0 = { tl_von_tt: '', tl_von_gt: '', tl_von_tong: '', tl_cp_tt: '', tl_cp_gt: '', tl_cp_tong: '', ql_dn: '', hl_gian_tiep: false }
  const laVon = lh !== 'cp'                     // 1TV / 2TV → cột vốn điều lệ (9–11), CP → cổ phần có quyền biểu quyết (12–14)
  const gocGop = lh === '2tv' ? (hs.thanh_vien || []) : lh === 'cp' ? (hs.co_dong || []) : []
  const daTinh = lh === '2tv' ? thanhVien : lh === 'cp' ? coDong : []
  const cshToChuc = lh === '1tv' && !!hs.chu_so_huu && !!(hs.chu_so_huu.la_to_chuc || cty.csh_la_to_chuc)
  // tổ chức góp vốn: { id, tl (% tại công ty) }
  const toChucGop = lh === '1tv' ? (cshToChuc ? [{ id: hs.chu_so_huu.person_id || null, tl: 100 }] : [])
    : gocGop.map((v, i) => (v.la_to_chuc ? { id: v.person_id || null, tl: daTinh[i].ty_le_so } : null)).filter(Boolean)
  const truc = lh === '1tv' ? (hs.chu_so_huu && !cshToChuc ? [{ p: hs.chu_so_huu, row: nguoi(hs.chu_so_huu), tt: 100 }] : [])
    : gocGop.map((v, i) => (!v.la_to_chuc ? { p: v, row: daTinh[i], tt: daTinh[i].ty_le_so } : null)).filter(Boolean)
  const khoaNguoi = p => String(p.so_giay_to || '').replace(/\s/g, '') || hoa(p.ho_ten)
  // người gián tiếp → tổ chức của họ (chưa chọn mà chỉ có MỘT tổ chức góp vốn thì hiểu là tổ chức đó)
  const tcCua = g => toChucGop.find(t => t.id && t.id === g.cua_person_id) || (!g.cua_person_id && toChucGop.length === 1 ? toChucGop[0] : null)
  // người trực tiếp mỗi người một hàng (không gộp với nhau); người gián tiếp trùng giấy tờ / họ tên với người trực tiếp → cộng vào hàng đó
  const hang = truc.map(t => ({ khoa: khoaNguoi(t.p), row: t.row, tt: t.tt, gt: 0 }))
  for (const g of hs.chu_so_huu_gian_tiep || []) {
    const tc = tcCua(g)
    if (!tc) continue
    const gt = tc.tl * (Number(g.ty_le_tai_tc) || 0) / 100
    const cu = hang.find(h => h.khoa === khoaNguoi(g))
    if (cu) cu.gt += gt
    else hang.push({ khoa: khoaNguoi(g), row: nguoi(g), tt: 0, gt })
  }
  const ptl = x => (x ? inTyLe(x) : '')
  let huongLoi = hang.filter(x => x.tt + x.gt >= 25 - 1e-9).map(x => ({ ...x.row, ...TL0,
    ...(laVon ? { tl_von_tt: ptl(x.tt), tl_von_gt: ptl(x.gt), tl_von_tong: ptl(x.tt + x.gt) }
      : { tl_cp_tt: ptl(x.tt), tl_cp_gt: ptl(x.gt), tl_cp_tong: ptl(x.tt + x.gt) }) }))
  const coCshhl = huongLoi.length > 0
  const tcChuaKhai = toChucGop.some(t => t.tl >= 25 && !(hs.chu_so_huu_gian_tiep || []).some(g => tcCua(g) === t))
  const khongXdGianTiep = !!(hs.thong_tin || {}).hl_ql_dn
  const deTrong = tcChuaKhai && !khongXdGianTiep
  if (deTrong) huongLoi.push({ ...nguoi({}), ...TL0, hl_gian_tiep: true })
  if (!coCshhl && !deTrong && (lh === '1tv' || lh === '2tv' || lh === 'cp'))
    huongLoi.push(...(hs.ds_dai_dien?.length ? hs.ds_dai_dien : hs.dai_dien ? [hs.dai_dien] : []).map(p => ({ ...nguoi(p), ...TL0, ql_dn: 'X' })))
  huongLoi = huongLoi.map((v, i) => ({ ...v, stt: i + 1 }))

  // Chủ tịch HĐTV / HĐQT là thành viên / cổ đông TỔ CHỨC → người giữ ghế (chủ tọa, người ký) là người đại diện theo ủy quyền của tổ chức
  // đó (người đầu tiên); chưa nhập thì người đại diện theo pháp luật của tổ chức — không in tên công ty vào chỗ ký
  const chuTichGoc = (lh === '2tv' ? hs.thanh_vien : lh === 'cp' ? hs.co_dong : null)?.find(v => v.chu_tich)
  const chuTich = chuTichGoc?.la_to_chuc
    ? (hs.dai_dien_uy_quyen || []).find(u => u.cua_person_id && u.cua_person_id === chuTichGoc.person_id) || { ho_ten: chuTichGoc.dai_dien_ten }
    : chuTichGoc
  const thue = hs.thue || {}, so = hs.so_sach || {}
  const tongPhieu = lh === '2tv' ? Math.round(vdl / quyUoc) : lh === 'cp' ? Math.round(vdl / quyUoc) : 0
  const kyQd = kyQuyetDinh(hs)

  return {
    loai_hinh: lh, la_1tv: lh === '1tv', la_2tv: lh === '2tv', la_cp: lh === 'cp',
    loai_hinh_ten: { '1tv': 'Công ty trách nhiệm hữu hạn một thành viên', '2tv': 'Công ty trách nhiệm hữu hạn hai thành viên trở lên', cp: 'Công ty cổ phần' }[lh] || '',

    // công ty
    ten_cty: hoa(cty.ten), ten_cty_nn: hoa(cty.ten_nn), ten_cty_viet_tat: hoa(cty.ten_viet_tat), ma_dn: cty.ma_so || '',
    tru_so_so_nha: cty.tru_so?.so_nha || '', tru_so_xa: cty.tru_so?.xa || '', tru_so_tinh: cty.tru_so?.tinh || '',
    tru_so_quoc_gia: cty.tru_so?.quoc_gia || 'Việt Nam', dia_chi_tru_so: noiDiaChi(cty.tru_so),
    cty_dien_thoai: cty.dien_thoai || '', cty_fax: cty.fax || '', cty_email: cty.email || '', cty_website: cty.website || '',
    von_dieu_le: TIEN(vdl), von_dieu_le_chu: chu(vdl), so_lao_dong: cty.so_lao_dong ?? '',
    // Mẫu 2 — ô "Mô hình tổ chức công ty": pháp lý chốt 17/11/2026 CHỈ đánh dấu khi chủ sở hữu là tổ chức
    mo_hinh_chu_tich: !!cty.csh_la_to_chuc && cty.mo_hinh === 'chu_tich', mo_hinh_hdtv: !!cty.csh_la_to_chuc && cty.mo_hinh === 'hdtv',
    // Mẫu 4 — câu "Xin gửi kèm cam kết của nhà đầu tư nước ngoài…" chỉ in khi có nhà đầu tư nước ngoài (chốt 17/11/2026)
    co_ndt_nn: !!hs.co_ndt_nuoc_ngoai,
    // Giấy giới thiệu / Khấu hao / Sổ sách / Ủy quyền thuế: mặc định ĐỂ TRỐNG "Kính gửi" + MST cho viết tay (chốt 17/11/2026);
    // khách yêu cầu điền đủ sau khi có GPKD thì hồ sơ bật dien_thue_san
    dien_thue_san: !!hs.dien_thue_san,
    nganh: (cty.nganh || []).map((n, i) => ({ stt: i + 1, ten: n.chi_tiet ? `${n.ten}\nChi tiết: ${n.chi_tiet}` : n.ten, ma: n.ma, chinh: n.chinh ? 'X' : '' })),
    phong_dkkd: hs.phong_dkkd || '', co_quan_thue: hs.co_quan_thue || '',

    // vốn: nguồn vốn + tài sản góp (Savitax hầu như chỉ có vốn tư nhân, góp bằng Đồng Việt Nam)
    nv_tu_nhan: TIEN(vdl), nv_tu_nhan_tl: vdl ? '100%' : '', nv_tong: TIEN(vdl), nv_tong_tl: vdl ? '100%' : '',
    ts_dong_vn: TIEN(vdl), ts_dong_vn_tl: vdl ? '100%' : '', ts_tong: TIEN(vdl), ts_tong_tl: vdl ? '100%' : '',

    // cổ phần (CP)
    menh_gia: TIEN(menhGia), tong_co_phan: TIEN(tongCp), cp_pho_thong: TIEN(tongCp), cp_pho_thong_gt: TIEN(vdl),
    // Mẫu 4 mục 7 — tỉ lệ so với vốn điều lệ (Savitax chỉ có cổ phần phổ thông → 100%)
    cp_pho_thong_tl: vdl ? '100%' : '', cp_tong_tl: vdl ? '100%' : '',
    // Điều lệ CP: mệnh giá bằng chữ, số cổ đông / số bản điều lệ (01 bản ĐKKD + 01 bản lưu + mỗi cổ đông 01 bản),
    // chỗ ký trang cuối xếp từng cặp 2 cổ đông một hàng (co_dong_ky: [{ho_ten_1, ho_ten_2}])
    menh_gia_chu: chu(menhGia),
    so_co_dong: String(coDong.length).padStart(2, '0'), so_co_dong_chu: soChu(coDong.length),
    dl_so_ban_cp: String(coDong.length + 2).padStart(2, '0'), dl_so_ban_cp_chu: soChu(coDong.length + 2),
    // ho_ten_N = TÊN NGƯỜI KÝ (nguoi_ky: cổ đông là tổ chức → người đại diện theo ủy quyền), ky_thay_N = "(ĐẠI DIỆN CÔNG TY …)" (cá nhân: rỗng)
    // — phòng pháp lý 06/12/2026: chỗ ký của tổ chức không in tên công ty làm người ký
    co_dong_ky: Array.from({ length: Math.ceil(coDong.length / 2) }, (_, i) => ({ ho_ten_1: coDong[2 * i].nguoi_ky, ky_thay_1: coDong[2 * i].ky_thay,
      ho_ten_2: coDong[2 * i + 1]?.nguoi_ky || '', ky_thay_2: coDong[2 * i + 1]?.ky_thay || '' })),
    // chức danh người điều hành dùng trong lời văn điều lệ: "Tổng giám đốc" nếu hồ sơ ghi vậy, còn lại "Giám đốc"
    // Điều lệ 2TV: số bản (01 bản ĐKKD + 01 bản lưu + mỗi thành viên 01 bản); chỗ ký trang cuối: từng cặp 2 thành viên
    // một hàng (thanh_vien_ky: [{ho_ten_1, ho_ten_2}]), thành viên lẻ cuối cùng đứng giữa (thanh_vien_ky_le: [{ho_ten_le}])
    dl_so_ban_2tv: String(thanhVien.length + 2).padStart(2, '0'),
    so_thanh_vien: String(thanhVien.length).padStart(2, '0'), so_thanh_vien_chu: soChu(thanhVien.length),
    // ho_ten_* = tên NGƯỜI KÝ (nguoi_ky), ky_thay_* = "(ĐẠI DIỆN CÔNG TY …)" khi thành viên là tổ chức (phòng pháp lý 06/12/2026)
    thanh_vien_ky: Array.from({ length: Math.floor(thanhVien.length / 2) }, (_, i) => ({ ho_ten_1: thanhVien[2 * i].nguoi_ky, ky_thay_1: thanhVien[2 * i].ky_thay,
      ho_ten_2: thanhVien[2 * i + 1].nguoi_ky, ky_thay_2: thanhVien[2 * i + 1].ky_thay })),
    thanh_vien_ky_le: thanhVien.length % 2 ? [{ ho_ten_le: thanhVien[thanhVien.length - 1].nguoi_ky, ky_thay_le: thanhVien[thanhVien.length - 1].ky_thay }] : [],
    chuc_danh_gd: /tổng giám đốc/i.test((hs.giam_doc || hs.dai_dien || {}).chuc_danh || '') ? 'Tổng giám đốc' : 'Giám đốc',

    // người
    ...nguoi(hs.dai_dien, 'dd_'),
    ...nguoi(hs.giam_doc || hs.dai_dien, 'gd_'),
    ...nguoi(hs.chu_so_huu, 'csh_'),
    ...nguoi(chuTich || hs.chu_tich, 'ct_'),
    ...nguoi(hs.ke_toan, 'kt_'),
    ...nguoi(hs.uy_quyen, 'uq_'),
    ...nguoi(hs.thu_ky, 'tk_'),
    // người ký QUYẾT ĐỊNH của chủ sở hữu công ty 1TV — {ky_qd_chuc_danh} {ky_qd_ghi_chu} {ky_qd_ten} (xem kyQuyetDinh)
    ...kyQd,
    ...kyCsh(hs),
    // hồ sơ THAY ĐỔI: người ký Giấy ủy quyền / Giấy đề nghị / Mẫu 6, 7, 13, 15 + số điều Quyết định (hoSoThayDoi)
    ...hoSoThayDoi(hs, lh, chuTich, kyQd, vdl),
    thanh_vien: thanhVien, co_dong: coDong, huong_loi: huongLoi,
    // Mẫu 6 / Mẫu 7 (TT121): phần I chỉ cá nhân, phần II tổ chức + người đại diện theo ủy quyền của tổ chức (số thứ tự đánh lại)
    ...tachToChuc(hs, thanhVien, coDong, vdl),

    // Điều lệ bổ sung (25/11/2026)
    ...dieuLeBoSung(hs, vdl, menhGia),

    // Bộ biểu mẫu mới (25/11/2026): ô riêng theo thủ tục {tt_…} (lib/phaply/thongTin.js), loại hình, người đứng đầu đơn vị phụ thuộc,
    // thành viên hộ gia đình (hộ kinh doanh: chủ hộ = csh_)
    ...theThongTin(hs.bien_the || 'tlm', hs.don_vi_loai, hs.thong_tin || {}, hs.truong_them || []),
    // cột ngày của hồ sơ (legal_cases, 'YYYY-MM-DD'): tạm ngừng từ / đến, hoạt động lại từ → {tn_tu} 01/12/2026 + {tn_tu_ngay} {tn_tu_thang} {tn_tu_nam}
    // nội dung thay đổi đã chọn lúc tạo hồ sơ (legal_cases.noi_dung_thay_doi, lib/phaply/nhom.js) → cờ {#td_tang_von}, {#td_ten}, {#td_dia_chi}…
    ...Object.fromEntries(NOI_DUNG_THAY_DOI.map(x => ['td_' + x.k, (hs.noi_dung_thay_doi || []).includes(x.k)])),
    td_danh_sach: (hs.noi_dung_thay_doi || []).map(noiDungLabel).join('; '),
    // tên Giấy đề nghị Mẫu 12 + tên mục A (phòng pháp lý 15/12/2026): {#td_la_dang_ky} "Đăng ký thay đổi nội dung Giấy chứng nhận đăng ký
    // doanh nghiệp" · {#td_la_thong_bao} "Thông báo thay đổi nội dung đăng ký doanh nghiệp" (có cả hai loại chỉ tiêu → đăng ký)
    td_la_dang_ky: loaiGiayDeNghi(hs.noi_dung_thay_doi) === 'dk', td_la_thong_bao: loaiGiayDeNghi(hs.noi_dung_thay_doi) === 'tb',
    // Mẫu 12 (trợ lý K 15/12/2026, theo yêu cầu trợ lý M): {#td_co_muc_a} = có chỉ tiêu in ở MỤC A (tên, trụ sở, vốn, thành viên, ngành, người đại
    // diện theo ủy quyền của chủ sở hữu, cổ đông sáng lập, người quản lý, thuế, chủ sở hữu hưởng lợi) — chỉ đổi người đại diện (Mẫu 13) / chủ
    // sở hữu (Mẫu 15) / mục B / mục C thì không in tiêu đề mục A · {#td_von} = tăng hoặc giảm vốn
    td_co_muc_a: ['ten', 'dia_chi', 'tang_von', 'giam_von', 'thanh_vien', 'nganh', 'uq_csh', 'co_dong_sl', 'nguoi_quan_ly', 'thue', 'cshhl']
      .some(k => (hs.noi_dung_thay_doi || []).includes(k)) || !!(hs.thong_tin || {}).doi_cshhl,
    td_von: ['tang_von', 'giam_von'].some(k => (hs.noi_dung_thay_doi || []).includes(k)),
    ...ngayHoSo('tn_tu', hs.tam_ngung_tu), ...ngayHoSo('tn_den', hs.tam_ngung_den), ...ngayHoSo('hdl_tu', hs.hoat_dong_lai_tu),
    la_hkd: lh === 'hkd', thu_tuc: hs.thu_tuc || 'tlm',
    ...nguoi(hs.nguoi_dung_dau, 'ndd_'),
    thanh_vien_ho: (hs.thanh_vien_ho || []).map((p, i) => ({ ...nguoi(p), stt: i + 1, stt_ho: i + 2 })),   // stt_ho: chủ hộ là số 1
    co_thanh_vien_ho: !!(hs.thanh_vien_ho || []).length,

    // họp (biên bản HĐTV/HĐQT)
    quy_uoc_phieu: TIEN(quyUoc), tong_phieu: TIEN(tongPhieu),

    // đăng ký thuế trên Mẫu 2/3/4 (ô đánh dấu)
    ngay_bat_dau_hd: thue.ngay_bat_dau || '',
    hach_toan_doc_lap: (thue.hach_toan || 'doc_lap') === 'doc_lap', hach_toan_phu_thuoc: thue.hach_toan === 'phu_thuoc',
    bctc_hop_nhat: !!thue.bctc_hop_nhat,
    nam_tc_tu: thue.nam_tc_tu || '01/01', nam_tc_den: thue.nam_tc_den || '31/12',
    bot_co: !!thue.bot, bot_khong: !thue.bot,
    gtgt_khau_tru: (thue.pp_gtgt || 'khau_tru') === 'khau_tru', gtgt_truc_tiep_gtgt: thue.pp_gtgt === 'truc_tiep_gtgt',
    gtgt_truc_tiep_doanh_so: thue.pp_gtgt === 'truc_tiep_doanh_so', gtgt_khong_nop: thue.pp_gtgt === 'khong_nop',
    bhxh_hang_thang: (thue.bhxh || 'hang_thang') === 'hang_thang', bhxh_3_thang: thue.bhxh === '3_thang', bhxh_6_thang: thue.bhxh === '6_thang',

    // sổ sách kế toán + khấu hao (hồ sơ pháp lý ban đầu)
    so_hinh_thuc: so.hinh_thuc || 'Nhật ký chung', so_pp_xuat_kho: so.pp_xuat_kho || 'Bình quân gia quyền',
    so_pp_hang_ton: so.pp_hang_ton || 'Thường xuyên',
    so_tt_tai_khoan: so.tt_tai_khoan || 'Theo Thông tư số 99/2025/TT-BTC ban hành ngày 27 tháng 10 năm 2025 của Bộ Tài chính',
    so_loai_hoa_don: so.loai_hoa_don || 'Hóa đơn giá trị gia tăng',
    so_nien_do_dau_tu: so.nien_do_dau_tu || '', so_nien_do_dau_den: so.nien_do_dau_den || '',
    ky_thang: so.ky === 'thang', ky_quy: so.ky === 'quy', ky_nam: (so.ky || 'nam') === 'nam',
    so_phan_mem: so.phan_mem || '', so_ma_khoa: so.ma_khoa || 'Chương trình mở',
    pp_khau_hao: hs.khau_hao || 'Đường thẳng',

    // biên bản bàn giao (BBBG) — bên giao = Savitax (người giao = uq_: nhân viên phụ trách), bên nhận = doanh nghiệp
    ...banGiao(hs.ban_giao, hs.ben_giao),
  }
}

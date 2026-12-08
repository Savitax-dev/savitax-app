// BẢN DEMO — nạp phân hệ Pháp lý sau mỗi lần làm mới (datLaiDemo). Từ 08/12/2026 HỒ SƠ Pháp lý được GIỮ qua đêm (chép ra / trả
// về, sql/demo/91_giu_phap_ly.sql); quyền, dòng nhân viên pháp lý và kho ảnh CCCD (vẫn xoá mỗi đêm) đi theo lần làm mới.
// Làm mới truncate MỌI bảng rồi nạp lại quyền từ ảnh chụp
// cấu hình production (lib/demo/cauHinh.js) — production chưa có phân hệ Pháp lý nên ảnh chụp KHÔNG có quyền Pháp lý; bước này
// thêm lại 7 quyền + gán cho 2 vai trò pháp lý (giống sql/56), checklist + lịch thu mặc định, và vài hồ sơ GIẢ để phòng pháp lý thử.
// Chưa chạy sql/56 trên database demo thì bỏ qua (làm mới không được hỏng vì phân hệ phụ).
import { napMauMacDinh } from '../phaply/mauMacDinh.js'
import { hanNoiBo, homNayVN } from '../phaply/hoSo.js'
import { TAI_KHOAN_THEM } from './sinhDuLieu.js'

const QUYEN = [
  ['view_phaply', 'Vào phân hệ Pháp lý (thấy hồ sơ mình phụ trách + hồ sơ chưa ai nhận)'],
  ['manage_phaply', 'Tạo / sửa hồ sơ pháp lý, chuyển bước, ghi thu (hồ sơ mình phụ trách)'],
  ['view_phaply_fee', 'Xem số tiền phí / doanh số hồ sơ pháp lý'],
  ['view_phaply_all_staff', 'Xem cả phòng Pháp lý, giao / chuyển hồ sơ, báo cáo phòng'],
  ['manage_phaply_template', 'Sửa mẫu Pháp lý: checklist, lịch thu mẫu, mẫu giấy tờ, danh mục'],
  ['close_phaply_case', 'Đóng hồ sơ còn nợ / mở lại hồ sơ đã đóng / xoá khoản thu / xoá hồ sơ'],
  ['view_phaply_cccd_image', 'Mở ảnh CCCD gốc của hồ sơ pháp lý'],
]
const GAN = {
  phaply: ['view_phaply', 'manage_phaply', 'view_phaply_fee', 'view_phaply_cccd_image'],
  // + Đối soát ngân hàng: TP pháp lý tự ghép tiền khách vào công nợ pháp lý trên demo (anh cho 18/11/2026)
  phaply_leader: [...QUYEN.map(q => q[0]), 'bank_reconcile'],
}

// Ảnh CCCD trên demo (anh cho mở 17/11/2026, chỉ tài khoản phòng pháp lý tải được): mỗi lần làm mới XOÁ SẠCH kho phaply-cccd — tài khoản
// demo dùng chung mật khẩu gửi cả khách, ảnh không được nằm lại qua đêm. Truncate bảng không xoá file trong Storage nên phải xoá riêng.
export async function xoaKhoCccdDemo(admin, log = () => {}) {
  const kho = admin.storage.from('phaply-cccd')
  const { data: thuMuc, error } = await kho.list('', { limit: 1000 })
  if (error) return   // chưa có kho (chưa ai tải ảnh) → không có gì để xoá
  let n = 0
  for (const tm of thuMuc || []) {
    const { data: tep } = await kho.list(tm.name, { limit: 1000 })
    const ds = (tep || []).map(t => `${tm.name}/${t.name}`)
    if (!tm.id && ds.length) { await kho.remove(ds); n += ds.length }       // tm.id rỗng = thư mục (một hồ sơ)
    else if (tm.id) { await kho.remove([tm.name]); n++ }                    // file nằm ngay gốc (không nên có)
  }
  if (n) log(`Pháp lý: đã xoá ${n} ảnh CCCD trong kho demo`)
}

export async function napPhapLyDemo(admin, { now = new Date(), log = () => {} } = {}) {
  const { error: chuaCai } = await admin.from('legal_cases').select('id').limit(1)
  if (chuaCai) { log('Pháp lý: bỏ qua (database demo chưa chạy sql/56)'); return }
  await xoaKhoCccdDemo(admin, log)

  const { data: coQuyen } = await admin.from('permissions').select('key').in('key', QUYEN.map(q => q[0]))
  const daCo = new Set((coQuyen || []).map(p => p.key))
  const them = QUYEN.filter(q => !daCo.has(q[0])).map(([key, label]) => ({ key, label, group_name: 'Phòng Pháp lý' }))
  if (them.length) { const { error } = await admin.from('permissions').insert(them); if (error) throw new Error('Pháp lý quyền: ' + error.message) }
  const { data: rp } = await admin.from('role_permissions').select('role_id, permission_key').in('role_id', Object.keys(GAN))
  const coRp = new Set((rp || []).map(r => r.role_id + '|' + r.permission_key))
  const ganMoi = Object.entries(GAN).flatMap(([role_id, ds]) => ds.filter(k => !coRp.has(role_id + '|' + k)).map(permission_key => ({ role_id, permission_key })))
  if (ganMoi.length) { const { error } = await admin.from('role_permissions').insert(ganMoi); if (error) throw new Error('Pháp lý gán quyền: ' + error.message) }

  // Nhân viên Pháp lý có tài khoản đăng nhập (nvphaply@demo.savitax.vn — TAI_KHOAN_THEM): taiKhoanDemo đã tạo tài khoản, ở đây
  // tạo dòng staff cùng id (bộ sinh dữ liệu không có người này để dữ liệu kế toán demo không đổi)
  const { data: phongPl } = await admin.from('rooms').select('id').eq('type', 'phaply').limit(1).maybeSingle()
  const { data: dsTk } = await admin.auth.admin.listUsers({ perPage: 200 })
  for (const tk of TAI_KHOAN_THEM.filter(t => t.phong === 'phaply')) {
    const u = dsTk?.users?.find(x => String(x.email).toLowerCase() === tk.email)
    if (!u) continue
    const { data: co } = await admin.from('staff').select('id').eq('id', u.id).maybeSingle()
    if (co) continue
    const { error } = await admin.from('staff').insert({
      id: u.id, room_id: phongPl?.id || null, full_name: tk.ten, email: tk.email, role: tk.role, is_active: true,
      phone: '0900000990', ma_nhan_vien: 'NV-PL2', ngay_vao_lam: homNayVN(now).slice(0, 4) + '-03-01', cham_cong_may: true,
    })
    if (error) throw new Error('Pháp lý nhân viên ' + tk.email + ': ' + error.message)
  }

  // Trả dữ liệu Pháp lý đã chép ra trước khi xoá (datLaiDemo → demo_giu_phap_ly). Phải SAU khi có lại dòng staff của nhân viên
  // pháp lý (ở trên), không thì mọi hồ sơ của họ mất người phụ trách. Có hồ sơ thật rồi thì bên dưới không tạo hồ sơ giả.
  const { data: tra, error: exTra } = await admin.rpc('demo_tra_phap_ly')
  if (exTra) log('Pháp lý: không trả được dữ liệu cũ (' + exTra.message + ')')
  else if (tra) log('Pháp lý: ' + tra)

  await napMauMacDinh(admin)

  const { count } = await admin.from('legal_cases').select('id', { count: 'exact', head: false })
  if (count) { log('Pháp lý: quyền + mẫu (đã có hồ sơ)'); return }
  const { data: nv } = await admin.from('staff').select('id, role').in('role', ['phaply_leader', 'phaply'])
  const tp = nv?.find(s => s.role === 'phaply_leader') || nv?.[0]
  const nvPl = nv?.find(s => s.role === 'phaply')    // hồ sơ An Nhiên giao nhân viên → thử đúng phạm vi nhân viên
  if (!tp) { log('Pháp lý: quyền + mẫu (demo không có nhân viên pháp lý → không tạo hồ sơ mẫu)'); return }
  const hn = homNayVN(now)
  const lui = n => { const t = new Date(hn + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - n); return t.toISOString().slice(0, 10) }
  const { data: tpl } = await admin.from('legal_task_templates').select('id, procedure_code, sla_days')
  // Dữ liệu GIẢ (tên công ty, người, SĐT bịa)
  const MAU = [
    { ten: 'CÔNG TY TNHH THƯƠNG MẠI HOA SEN XANH', loai: '1tv', tt: 'tlm', lienHe: 'Nguyễn Văn Bình', sdt: '0901000111', nhan: lui(40), buoc: 7, dv: 4_000_000, th: 1_000_000, thu: [[lui(38), 3_000_000, 0], [lui(5), 1_000_000, 1]] },
    { ten: 'CÔNG TY CỔ PHẦN ĐẦU TƯ MINH KHANG', loai: 'cp', tt: 'tlm', lienHe: 'Trần Thị Hạnh', sdt: '0902000222', nhan: lui(12), buoc: 5, cho: 'khach', dv: 6_000_000, th: 1_500_000, thu: [[lui(10), 4_500_000, 0]] },
    { ten: 'CÔNG TY TNHH DỊCH VỤ AN NHIÊN', loai: '2tv', tt: 'thay_doi', lienHe: 'Lê Quốc Huy', sdt: '0903000333', nhan: lui(3), buoc: 2, dv: 2_500_000, th: 300_000, thu: [], giaoNv: true },
    { ten: '', loai: '1tv', tt: 'tlm', lienHe: 'Phạm Thu Trang', sdt: '0904000444', nhan: hn, buoc: 1, dv: 0, th: 0, thu: [], chuaGiao: true },
  ]
  for (const [i, m] of MAU.entries()) {
    const t = tpl.find(x => x.procedure_code === m.tt)
    const { data: ent } = await admin.from('legal_entities').insert({ entity_type: m.loai, name: m.ten }).select('id').single()
    if (i === 0) await napPhapNhanMau(admin, ent.id, log)
    const { data: hs, error } = await admin.from('legal_cases').insert({
      code: `PL-${hn.slice(2, 4)}${hn.slice(5, 7)}-${String(90 + i)}`, procedure_code: m.tt, entity_type: m.loai, entity_id: ent.id,
      title: m.ten || m.lienHe, contact_name: m.lienHe, contact_phone: m.sdt, stage: m.buoc, wait_state: m.cho || null,
      assigned_to: m.chuaGiao ? null : (m.giaoNv && nvPl ? nvPl.id : tp.id), received_by: tp.id, received_at: m.nhan, due_at: hanNoiBo(m.nhan, t?.sla_days || 7), created_by: tp.id,
    }).select('id').single()
    if (error) throw new Error('Pháp lý hồ sơ mẫu: ' + error.message)
    const { data: items } = await admin.from('legal_task_template_items').select('id, stage, title, sort').eq('template_id', t.id).eq('is_active', true)
    await admin.from('legal_case_tasks').insert((items || []).map(it => ({ case_id: hs.id, template_item_id: it.id, stage: it.stage, title: it.title, sort: it.sort,
      done_at: it.stage < m.buoc ? now.toISOString() : null, done_by: it.stage < m.buoc ? tp.id : null })))
    if (m.buoc > 1) await admin.from('legal_case_stage_log').insert({ case_id: hs.id, kind: 'stage', from_value: '1', to_value: String(m.buoc), created_by: tp.id,
      created_at: new Date(Date.parse(m.nhan + 'T03:00:00Z') + 2 * 86400000).toISOString() })
    if (m.dv + m.th) {
      await admin.from('legal_case_fees').insert([{ case_id: hs.id, kind: 'dich_vu', name: 'Phí dịch vụ', amount: m.dv, sort: 0 }, { case_id: hs.id, kind: 'thu_ho', name: 'Lệ phí + khắc dấu', amount: m.th, sort: 1 }])
      const { data: dots } = await admin.from('legal_case_installments').insert([
        { case_id: hs.id, seq: 1, name: 'Đợt 1 — khi nhận hồ sơ', amount_dich_vu: m.dv / 2, amount_thu_ho: m.th, due_stage: 1 },
        { case_id: hs.id, seq: 2, name: 'Đợt 2 — khi có kết quả', amount_dich_vu: m.dv / 2, amount_thu_ho: 0, due_stage: 7 },
      ]).select('id, seq').order('seq')
      for (const [ngay, tien, dotIdx] of m.thu) {
        const dot = dots[dotIdx]
        const th = dot.seq === 1 ? Math.min(tien, m.th) : 0
        await admin.from('legal_case_payments').insert({ case_id: hs.id, installment_id: dot.id, amount_thu_ho: th, amount_dich_vu: tien - th, paid_at: ngay, staff_id: tp.id, method: 'chuyen_khoan', created_by: tp.id })
      }
    }
  }
  // Thông tin cá nhân (người được ủy quyền) của trưởng phòng pháp lý demo — GIẢ
  await admin.from('legal_people').insert({ staff_id: tp.id, ho_ten: 'Mai Anh Tuấn', gioi_tinh: 'Nam', ngay_sinh: '14/02/1990', dan_toc: 'Kinh',
    quoc_tich: 'Việt Nam', loai_giay_to: 'Căn cước công dân', so_giay_to: '079090999001', ngay_cap: '10/05/2021',
    noi_cap: 'Cục Cảnh sát Quản lý hành chính về trật tự xã hội', dien_thoai: '0900999001',
    thuong_tru: await diaChiMau(admin, '25 Đường Mẫu Số 1', 'Phường Bến Thành') }).then(({ error }) => error && log('Pháp lý: bỏ qua thông tin cá nhân — ' + error.message))
  await napTamNgungMau(admin, { tp, nvPl, lui, hn, now, log })
  log('Pháp lý: quyền + mẫu + ' + MAU.length + ' hồ sơ mẫu')
}

// Mỗi nhóm thủ tục một trang (17/11/2026): thêm hồ sơ mẫu TẠM NGỪNG (còn 20 ngày → cảnh báo nhắc khách) và THAY ĐỔI, cùng công ty
// HOA SEN XANH (dùng lại pháp nhân — thấy được "lịch sử pháp lý của công ty"). Chưa chạy sql/60 thì bỏ qua. Toàn bộ GIẢ.
export async function napTamNgungMau(admin, { tp, nvPl, lui, hn, now = new Date(), log = () => {} }) {
  const { error: chua } = await admin.from('legal_cases').select('tam_ngung_den').limit(1)
  if (chua) { log('Pháp lý: bỏ qua hồ sơ mẫu tạm ngừng (chưa chạy sql/60)'); return }
  const { data: goc } = await admin.from('legal_cases').select('id, entity_id, entity_type, contact_name, contact_phone').eq('title', 'CÔNG TY TNHH THƯƠNG MẠI HOA SEN XANH').maybeSingle()
  if (!goc) return
  const toi = n => { const t = new Date(hn + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10) }
  const { data: tpl } = await admin.from('legal_task_templates').select('id, procedure_code, sla_days')
  const MAU = [
    { tt: 'tam_ngung', nhan: lui(320), buoc: 10, them: { tam_ngung_tu: lui(300), tam_ngung_den: toi(20), case_goc_id: goc.id }, nv: true, dong: true },
    { tt: 'thay_doi', nhan: lui(2), buoc: 2, them: { noi_dung_thay_doi: ['tang_von', 'dia_chi'] } },
  ]
  for (const [i, m] of MAU.entries()) {
    const t = tpl.find(x => x.procedure_code === m.tt)
    const { data: hs, error } = await admin.from('legal_cases').insert({
      code: `PL-${hn.slice(2, 4)}${hn.slice(5, 7)}-${String(95 + i)}`, procedure_code: m.tt, entity_type: goc.entity_type, entity_id: goc.entity_id,
      title: (m.tt === 'tam_ngung' ? 'Tạm ngừng kinh doanh' : 'Thay đổi đăng ký') + ' — CÔNG TY TNHH THƯƠNG MẠI HOA SEN XANH',
      contact_name: goc.contact_name, contact_phone: goc.contact_phone, stage: m.buoc, assigned_to: m.nv && nvPl ? nvPl.id : tp.id,
      received_by: tp.id, received_at: m.nhan, due_at: hanNoiBo(m.nhan, t?.sla_days || 7), created_by: tp.id,
      ...(m.dong ? { closed_at: new Date(Date.parse(m.nhan + 'T03:00:00Z') + 10 * 86400000).toISOString(), closed_by: tp.id } : {}), ...m.them,
    }).select('id').single()
    if (error) { log('Pháp lý: hồ sơ mẫu ' + m.tt + ' — ' + error.message); continue }
    const { data: items } = t ? await admin.from('legal_task_template_items').select('id, stage, title, sort').eq('template_id', t.id).eq('is_active', true) : { data: [] }
    if (items?.length) await admin.from('legal_case_tasks').insert(items.map(it => ({ case_id: hs.id, template_item_id: it.id, stage: it.stage, title: it.title, sort: it.sort,
      done_at: it.stage < m.buoc ? now.toISOString() : null, done_by: it.stage < m.buoc ? tp.id : null })))
  }
}

// Địa chỉ GIẢ ở TP.HCM theo danh mục (sql/57) — số nhà bịa, phường lấy đúng tên trong danh mục
async function diaChiMau(admin, soNha, tenXa) {
  const { data: x } = await admin.from('legal_places').select('ma, ten, ma_tinh').eq('cap', 'xa').eq('ma_tinh', '79').eq('ten', tenXa).maybeSingle()
  return { so_nha: soNha, ma_xa: x?.ma || '', xa: x?.ten || tenXa, ma_tinh: '79', tinh: 'Thành phố Hồ Chí Minh' }
}

// Hồ sơ mẫu đầu tiên (TNHH 1TV) có sẵn dữ liệu pháp nhân để phòng pháp lý thử xuất Word ngay — toàn bộ GIẢ.
// Chưa chạy sql/57 trên demo thì bỏ qua.
export async function napPhapNhanMau(admin, entityId, log) {
  const ts = await diaChiMau(admin, '88 Đường Mẫu Số 2', 'Phường Sài Gòn')
  const { error } = await admin.from('legal_entities').update({
    tru_so_so_nha: ts.so_nha, tru_so_ma_xa: ts.ma_xa, tru_so_xa: ts.xa, tru_so_ma_tinh: '79', tru_so_tinh: ts.tinh,
    address: [ts.so_nha, ts.xa, ts.tinh].join(', '), phone: '0281112223', email: 'lienhe@hoasenxanh.vidu', von_dieu_le: 2_000_000_000, so_lao_dong: 5,
  }).eq('id', entityId)
  if (error) { log('Pháp lý: bỏ qua dữ liệu pháp nhân mẫu — ' + error.message); return }
  const { data: p } = await admin.from('legal_people').insert({ ho_ten: 'Nguyễn Văn Bình', gioi_tinh: 'Nam', ngay_sinh: '05/06/1985', dan_toc: 'Kinh',
    quoc_tich: 'Việt Nam', loai_giay_to: 'Căn cước công dân', so_giay_to: '079085999002', ngay_cap: '20/03/2022',
    noi_cap: 'Cục Cảnh sát Quản lý hành chính về trật tự xã hội', dien_thoai: '0901000111',
    thuong_tru: await diaChiMau(admin, '12 Đường Mẫu Số 3', 'Phường Tân Định') }).select('id').single()
  await admin.from('legal_entity_people').insert([
    { entity_id: entityId, person_id: p.id, vai_tro: 'dai_dien', chuc_danh: 'Giám đốc' },
    { entity_id: entityId, person_id: p.id, vai_tro: 'chu_so_huu', chuc_danh: null },
  ])
  await admin.from('legal_entity_industries').insert([
    { entity_id: entityId, ma: '4632', ten: 'Bán buôn thực phẩm', chi_tiet: 'Bán buôn cà phê, chè', chinh: true, thu_tu: 0 },
    { entity_id: entityId, ma: '7310', ten: 'Quảng cáo', chi_tiet: null, chinh: false, thu_tu: 1 },   // ghi nhiều dòng: dòng thiếu cột bị ghi NULL, không lấy mặc định
  ])
}

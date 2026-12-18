// Bộ kiểm PHẠM VI XEM CÔNG TY (lib/phamViCongTy.js) — báo cáo kiểm thử bảo mật 09/12/2026 (Trương Gia).
//
//   node --env-file=.env.local scripts/test-pham-vi-cong-ty.mjs                              # 1. luật, CHỈ ĐỌC dữ liệu thật
//   node --env-file=.env.local scripts/test-pham-vi-cong-ty.mjs --url http://localhost:3000  # + 2. gọi API bằng tài khoản tạm
//
// 1. Với từng nhân viên thật: danh sách công ty máy chủ trả ⊇ đúng những gì màn hình Danh sách công ty vốn hiện (công ty mình
//    phụ trách chính; trưởng phòng: cả phòng) — không ai mất công ty đang dùng; quản trị / Nhân viên NB thấy hết; người không
//    phòng không công ty thấy 0. Kiểm một công ty (coTheXemCongTy) khớp với lọc cả danh sách.
//    Nhân viên thường (không làm trưởng phòng nào, không xem-tất-cả) KHÔNG thấy công ty của đồng nghiệp (anh chốt 09/12/2026).
// 2. (--url) Phòng tạm R; nhân viên tạm U (người thử) và V (đồng nghiệp cùng phòng); công ty tạm A (của U), B (của V), C (không ai):
//    mọi route theo công ty trả 403 với B, C — 200 với A; trang Phòng chỉ trả công ty của U; Đối soát NH chỉ trả giao dịch chưa
//    ghép + của công ty U, chọn tay chỉ được công ty U (thử trên 1 giao dịch tạm); link tệp tạo theo yêu cầu; tick lại không đổi
//    giờ hoàn thành. Khoá tick tay việc "Gửi mail bộ báo cáo thuế" (lib/khoaTickMail.js, 14/12/2026 — chỉ chạy khi máy chủ đang
//    bật khoá): nhân viên bị từ chối, trưởng phòng tạm L tick hỗ trợ phải có lý do, trưởng phòng khác M bị từ chối.
//    Xoá sạch mọi thứ tạm sau khi chạy.
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { locCongTyDuocXem, coTheXemCongTy } from '../lib/phamViCongTy.js'
import { unionRoles, unionRooms } from '../lib/roleUnion.js'
import { TIEN_TO_HO_TRO } from '../lib/khoaTickMail.js'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const admin = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const urlApp = (() => { const i = process.argv.indexOf('--url'); return i > 0 ? process.argv[i + 1] : null })()

let loi = 0
const sai = (m) => { loi++; console.log('  ✗ ' + m) }

const callerCua = (s, extra) => ({
  staffId: s.id, role: s.role, roomId: s.room_id,
  roles: unionRoles(s.role, extra), roomIds: unionRooms(s.room_id, extra), extraRoles: extra,
})

async function kiemLuat() {
  console.log('1. Luật phạm vi trên dữ liệu thật (chỉ đọc)')
  const [{ data: clients }, { data: staff }, { data: extra }] = await Promise.all([
    admin.from('clients').select('id, name, assigned_to, room_id, uses_hcns').order('id'),
    admin.from('staff').select('id, full_name, role, room_id, is_active').order('id'),
    admin.from('staff_extra_roles').select('staff_id, room_id, role'),
  ])
  if (clients.length >= 1000 || staff.length >= 1000) sai('quá 1000 dòng — bộ kiểm cần lật trang')
  const phongNV = new Map(staff.map(s => [s.id, s.room_id]))
  const [{ data: phuRows }, { data: hcRows }] = await Promise.all([
    admin.from('client_secondary_staff').select('client_id, staff_id').order('id'),
    admin.from('hcns_clients').select('linked_client_id').not('linked_client_id', 'is', null),
  ])
  const phuCua = new Map()
  for (const r of phuRows || []) { if (!phuCua.has(r.staff_id)) phuCua.set(r.staff_id, new Set()); phuCua.get(r.staff_id).add(r.client_id) }
  const hcnsLink = new Set((hcRows || []).map(r => r.linked_client_id))
  const tong = clients.length
  let soNguoi = 0
  for (const s of staff.filter(x => x.is_active !== false)) {
    const ex = (extra || []).filter(e => e.staff_id === s.id)
    const c = callerCua(s, ex)
    const thay = await locCongTyDuocXem(admin, c, clients, staff)
    const ids = new Set(thay.map(x => x.id))
    // Màn hình cũ hiện: admin hết; leader cả phòng chính (theo phòng nhân viên phụ trách); còn lại công ty mình phụ trách chính.
    const manHinh = s.role === 'admin' ? clients
      : s.role === 'leader' ? clients.filter(x => x.assigned_to && phongNV.get(x.assigned_to) === s.room_id)
        : clients.filter(x => x.assigned_to === s.id)
    const mat = manHinh.filter(x => !ids.has(x.id))
    if (mat.length) sai(`${s.full_name} (${s.role}): MẤT ${mat.length} công ty màn hình vốn hiện, vd ${mat[0].name}`)
    if (s.role === 'admin' && thay.length !== tong) sai(`${s.full_name} (admin) chỉ thấy ${thay.length}/${tong}`)
    // Nhân viên thường (vai trò chính staff, không kiêm trưởng phòng): KHÔNG thấy công ty đồng nghiệp — chỉ chính / phụ / HCNS.
    if (s.role === 'staff' && !ex.some(e => ['leader', 'manager'].includes(e.role))) {
      const la = thay.filter(x => x.assigned_to !== s.id && !phuCua.get(s.id)?.has(x.id) && !x.uses_hcns && !hcnsLink.has(x.id))
      if (la.length) sai(`${s.full_name}: thấy ${la.length} công ty không phải của mình, vd ${la[0].name}`)
    }
    // Kiểm một công ty khớp lọc danh sách (lấy mẫu: 3 công ty thấy, 3 công ty không thấy).
    const mau = [...thay.slice(0, 3), ...clients.filter(x => !ids.has(x.id)).slice(0, 3)]
    for (const m of mau) {
      const mot = await coTheXemCongTy(admin, c, m.id)
      if (mot !== ids.has(m.id)) sai(`${s.full_name}: kiểm một công ty (${mot}) lệch lọc danh sách (${ids.has(m.id)}) ở ${m.name}`)
    }
    soNguoi++
    console.log(`  ${s.role.padEnd(13)} ${String(thay.length).padStart(3)}/${tong}  (màn hình cũ ${manHinh.length})  ${s.full_name}`)
  }
  // Người không phòng, không công ty (đúng tài khoản kiểm thử bên ngoài dùng).
  const nguoiLa = { staffId: crypto.randomUUID(), role: 'staff', roomId: null, roles: ['staff'], roomIds: [], extraRoles: [] }
  const thayLa = await locCongTyDuocXem(admin, nguoiLa, clients, staff)
  if (thayLa.length) sai(`nhân viên không phòng / không công ty vẫn thấy ${thayLa.length} công ty`)
  if (await coTheXemCongTy(admin, nguoiLa, clients[0].id)) sai('nhân viên không phòng xem được một công ty bất kỳ')
  if (await coTheXemCongTy(admin, null, clients[0].id)) sai('không đăng nhập mà xem được công ty')
  console.log(`  ${soNguoi} nhân viên; người lạ thấy ${thayLa.length} công ty`)
}

async function dangNhap(email) {
  const c = createClient(URL_, ANON, { auth: { persistSession: false } })
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  if (error) throw error
  const r = await c.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: 'magiclink' })
  if (r.error) throw r.error
  // App bắt buộc 2 lớp (BAT_BUOC_HAI_LOP, 03/12/2026) → bật mã 6 số như nhân viên thật để có phiên aal2.
  const { data: fa, error: ef } = await c.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'kiem-pham-vi' })
  if (ef) throw ef
  const v = await c.auth.mfa.challengeAndVerify({ factorId: fa.id, code: totp(fa.totp.secret) })
  if (v.error) throw v.error
  return (await c.auth.getSession()).data.session
}
function b32(s) { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''; for (const c of s.replace(/=+$/, '')) bits += A.indexOf(c).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out) }
function totp(sec) { const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = crypto.createHmac('sha1', b32(sec)).update(c).digest(); const o = h[19] & 15; return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0') }

async function taoNguoi(ten, phong) {
  const email = `kiem-pham-vi-${ten}-${Date.now()}@example.com`
  const { data: u, error } = await admin.auth.admin.createUser({ email, password: 'K-' + crypto.randomBytes(12).toString('hex') + 'a9!', email_confirm: true })
  if (error) throw error
  const st = await admin.from('staff').insert({ id: u.user.id, full_name: 'ZZ KIEM PHAM VI ' + ten, email, role: 'staff', room_id: phong, is_active: true })
  if (st.error) { await admin.auth.admin.deleteUser(u.user.id); throw st.error }
  return { id: u.user.id, email }
}

async function kiemApi() {
  console.log('2. API bằng tài khoản tạm (Nhân viên trong phòng tạm, có đồng nghiệp) — ' + urlApp)
  const nguoi = [], tam = [], gdTam = []
  let phongTam = null, phongTam2 = null
  try {
    const { data: r, error: er } = await admin.from('rooms').insert({ name: 'ZZ-PHAM-VI-PHONG-' + Date.now(), type: 'main' }).select('id').single()
    if (er) throw er
    phongTam = r.id
    const U = await taoNguoi('U', phongTam); nguoi.push(U.id)
    const V = await taoNguoi('V', phongTam); nguoi.push(V.id)
    const mk = async (ten, gan) => {
      const { data, error } = await admin.from('clients').insert({ name: ten + Date.now(), tax_code: '9999' + String(crypto.randomInt(1e6)).padStart(6, '0'), status: 'active', report_type: 'monthly', assigned_to: gan }).select('id').single()
      if (error) throw error
      tam.push(data.id); return data.id
    }
    const A = await mk('ZZ-PHAM-VI-A-', U.id), B = await mk('ZZ-PHAM-VI-B-', V.id), C = await mk('ZZ-PHAM-VI-C-', null)
    const { data: viec } = await admin.from('task_definitions').select('id').eq('report_type', 'monthly').eq('is_active', true).not('name', 'ilike', 'Gửi mail%').order('id').limit(1).single()

    const ses = await dangNhap(U.email)
    const ref = new URL(URL_).hostname.split('.')[0]
    const cookie = `sb-${ref}-auth-token=base64-${Buffer.from(JSON.stringify(ses)).toString('base64url')}`
    const goi = async (p, init = {}) => {
      const r = await fetch(urlApp + p, { ...init, redirect: 'manual', headers: { cookie: init.cookieKhac || cookie, ...(init.json ? { 'content-type': 'application/json' } : {}), ...(init.headers || {}) }, body: init.json ? JSON.stringify(init.json) : init.body })
      let j = null; try { j = await r.clone().json() } catch { /* không phải JSON */ }
      let t = ''; try { t = await r.clone().text() } catch { /* bỏ */ }
      return { status: r.status, j, t }
    }
    const mong = async (nhan, p, init, ky) => {
      const r = await goi(p, init)
      const ok = Array.isArray(ky) ? ky.includes(r.status) : r.status === ky
      if (!ok) sai(`${nhan}: ${r.status} (mong ${ky}) ${JSON.stringify(r.j)?.slice(0, 120) || ''}`)
      else console.log(`  ✓ ${nhan}: ${r.status}`)
      return r
    }

    const ds = await mong('Danh sách khách hàng', '/api/admin/clients', {}, 200)
    const idDs = (ds.j?.data || []).map(x => x.id)
    if (idDs.length !== 1 || idDs[0] !== A) sai(`danh sách trả ${idDs.length} công ty (mong đúng 1 công ty A — không có công ty đồng nghiệp)`)
    else console.log('  ✓ danh sách chỉ có công ty mình, không có công ty đồng nghiệp cùng phòng')

    const thang = new Date().getMonth() + 1, nam = new Date().getFullYear()
    // ĐNTT: giá trị đi theo ĐƯỜNG LINK (nhãn dòng phí, nội dung QR, dòng thu thêm) và tên công ty phải được lọc ký tự —
    // báo cáo rà soát mã nguồn 15/12/2026 mục II.2 (gửi quản trị một đường link là chạy được mã trong phiên quản trị).
    {
      const doc = '<script>window.__xss=1</script>', anh = '<img src=x onerror=alert(1)>', nhay = '"><svg onload=alert(2)>'
      await admin.from('clients').update({ address: doc, representative: anh }).eq('id', A)
      const q = new URLSearchParams({ clientId: A, year: nam, month: thang, b1Label: doc, b1Amount: '1000000', hcnsLabel: anh, hcnsAmount: '500000',
        qrContent: nhay, extra: JSON.stringify([{ desc: doc + anh, amount: 200000 }]) })
      const r = await mong('ĐNTT với giá trị chèn mã qua đường link', '/api/admin/dntt?' + q, {}, 200)
      const lot = ['<script>window.__xss', '<img src=x', '<svg onload'].filter(x => r.t.includes(x))
      if (lot.length) sai('ĐNTT in nguyên mã chèn: ' + lot.join(' · '))
      else if (!r.t.includes('&lt;script&gt;window.__xss=1') || !r.t.includes('1.836.000')) sai('ĐNTT không in giá trị đã lọc / sai tổng dòng B (1.700.000 + VAT 8% = 1.836.000)')
      else console.log('  ✓ ĐNTT: nhãn, QR, dòng thu thêm, địa chỉ, người đại diện đều in dạng chữ (đã lọc), tổng B vẫn đúng')
      await admin.from('clients').update({ address: null, representative: null }).eq('id', A)
      const r2 = await mong('ĐNTT với extra không phải mảng', '/api/admin/dntt?' + new URLSearchParams({ clientId: A, year: nam, month: thang, extra: '{"length":"alert(1)"}' }), {}, 200)
      if (r2.t.includes('alert(1)') || !/var startIdx = \d+\r?\n/.test(r2.t)) sai('ĐNTT nhận extra không phải mảng')
      else console.log('  ✓ ĐNTT: extra không phải mảng bị bỏ, không lọt vào đoạn script của trang')
    }
    const docTheoCty = [
      ['Tệp đính kèm', id => `/api/admin/client-files?clientId=${id}`],
      ['Lịch sử sửa thông tin', id => `/api/admin/client-history?clientId=${id}`],
      ['Lịch sử thu tiền', id => `/api/admin/debt-history?clientId=${id}`],
      ['Lịch sử mức phí', id => `/api/admin/fee-history?clientId=${id}`],
      ['Hợp đồng', id => `/api/admin/contract?clientId=${id}&format=pdf`],
      ['ĐNTT', id => `/api/admin/dntt?clientId=${id}&year=${nam}&month=${thang}`],
      ['Checklist công ty', id => `/api/admin/room/client-tasks?clientId=${id}&year=${nam}&month=${thang}`],
      ['Công nợ HCNS', id => `/api/admin/hcns/debt-history?clientId=${id}`],
      ['Checklist HCNS', id => `/api/admin/hcns/recurring-tasks?clientId=${id}&year=${nam}&month=${thang}`],
      ['Kỳ khai tờ khai', id => `/api/admin/tokhai/ky-khai?clientId=${id}`],
      ['Dịch vụ khác', id => `/api/admin/other-services?clientId=${id}`],
    ]
    for (const [nhan, p] of docTheoCty) {
      await mong(nhan + ' — công ty đồng nghiệp cùng phòng', p(B), {}, 403)
      await mong(nhan + ' — công ty không ai phụ trách', p(C), {}, 403)
      await mong(nhan + ' — công ty mình', p(A), {}, 200)
    }

    // Nợ thuế + Tự đồng bộ (anh duyệt 17/12/2026 — docs/spec/no-thue.md mục 2.4, docs/spec/tu-dong-bo.md bảng C).
    // Tài khoản cổng TẠM (mật khẩu giả, không gọi cổng — máy chủ không bao giờ gọi cổng) để hai công ty hiện trong danh sách.
    {
      for (const id of [A, B]) {
        const { error } = await admin.from('tax_accounts').insert({ client_id: id, portal: 'dvc', username: 'zz-kiem-pham-vi', password_enc: 'zz', status: 'active' })
        if (error) throw error
      }
      const hanMoi = '2099-12-31'
      const no = await goi('/api/admin/tokhai/no-thue')
      if (no.status === 400 && /Chưa tạo bảng/.test(no.j?.error || '')) console.log('  · Nợ thuế: chưa chạy sql/71 — bỏ qua bài danh sách (route báo rõ "chưa tạo bảng")')
      else if (no.status !== 200) sai(`Nợ thuế — danh sách: ${no.status} ${JSON.stringify(no.j)?.slice(0, 120)}`)
      else {
        const idNo = (no.j.congTy || []).map(x => x.id)
        if (idNo.length !== 1 || idNo[0] !== A) sai(`Nợ thuế trả ${idNo.length} công ty (mong đúng công ty A)`)
        else console.log('  ✓ Nợ thuế: chỉ có công ty mình, không có công ty đồng nghiệp cùng phòng')

        // Số liệu qua route (lần tra GIẢ cho công ty tạm — số bịa): 1 khoản quá hạn 1.000.000 + 1 khoản đã nộp NHTM đủ 400.000.
        const k = (id, tien, han, nhtm = 0) => ({ phan: 'A', nhom: 'I', idKhoan: id, kyThue: '00/Q3/2026', maTieuMuc: '1701', tenTieuMuc: 'Thuế GTGT', soTien: tien, hanNop: han, daNopNHTM: nhtm, giaHan: false })
        const lanTra = id => ({ client_id: id, ok: true, mst: null, tong_con_phai_nop: 1400000, tong_qua_han: 1400000,
          muc1: [{ maTieuMuc: '1701', tenTieuMuc: 'Thuế GTGT', conPhaiNop: 1400000, nopThua: 0 }],
          muc2: [k('ZZ-K1', 1000000, '2026-11-02'), k('ZZ-K2', 400000, '2026-07-31', 400000)] })
        const ins = await admin.from('tax_debt_checks').insert([lanTra(A), lanTra(B)])
        if (ins.error) throw ins.error
        const xem = async () => (await goi('/api/admin/tokhai/no-thue')).j?.congTy || []
        let ds1 = await xem(), c = ds1[0]
        if (ds1.length !== 1 || c?.id !== A) sai('Nợ thuế: có số liệu rồi vẫn phải chỉ thấy công ty mình')
        else if (c.tinhTrang !== 'qua_han' || c.tongQuaHan !== 1000000 || c.tongConPhaiNop !== 1000000 || c.tongChoHachToan !== 400000) sai(`Nợ thuế: số sai — ${c.tinhTrang} quá hạn ${c.tongQuaHan} còn ${c.tongConPhaiNop} chờ HT ${c.tongChoHachToan} (mong qua_han 1.000.000 / 1.000.000 / 400.000)`)
        else console.log('  ✓ Nợ thuế: quá hạn 1.000.000, còn phải nộp 1.000.000 (đã trừ 400.000 nộp NH chờ hạch toán)')
        const gh = await mong('Nợ thuế — đánh dấu gia hạn khoản của công ty mình', '/api/admin/tokhai/no-thue/gia-han', { method: 'POST', json: { clientId: A, idKhoan: 'ZZ-K1', hanMoi } }, 200)
        c = (await xem())[0]
        if (c?.tinhTrang !== 'gia_han' || c.tongQuaHan !== 0) sai(`sau khi gia hạn phải hết quá hạn — ra ${c?.tinhTrang} ${c?.tongQuaHan}`)
        else console.log('  ✓ đánh dấu gia hạn → hết quá hạn, tình trạng gia hạn')
        await mong('Nợ thuế — gỡ dấu gia hạn', '/api/admin/tokhai/no-thue/gia-han', { method: 'DELETE', json: { id: gh.j?.id } }, 200)
        const homNayVN = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
        const dn1 = await mong('Nợ thuế — báo đã nộp khoản của công ty mình', '/api/admin/tokhai/no-thue/da-nop', { method: 'POST', json: { clientId: A, idKhoan: 'ZZ-K1', ngayNop: homNayVN } }, 200)
        await mong('Nợ thuế — báo đã nộp lần hai cùng khoản (thay dấu cũ)', '/api/admin/tokhai/no-thue/da-nop', { method: 'POST', json: { clientId: A, idKhoan: 'ZZ-K1', ngayNop: homNayVN } }, 200)
        const { data: dau } = await admin.from('tax_debt_paid_marks').select('id, removed_at, created_by').eq('client_id', A)
        c = (await xem())[0]
        if ((dau || []).filter(d => !d.removed_at).length !== 1 || (dau || []).some(d => d.created_by !== U.id)) sai('báo đã nộp hai lần phải còn đúng MỘT dấu chưa gỡ, người đánh = người đăng nhập')
        else if (c?.tinhTrang !== 'da_bao_nop' || c.tongQuaHan !== 0 || c.tongBaoNop !== 1000000) sai(`sau khi báo đã nộp — ra ${c?.tinhTrang} ${c?.tongQuaHan} ${c?.tongBaoNop}`)
        else console.log('  ✓ báo đã nộp → hết quá hạn; bấm hai lần vẫn một dấu; người đánh lấy từ phiên')
        await mong('Nợ thuế — gỡ dấu đã bị thay (không còn hiệu lực)', '/api/admin/tokhai/no-thue/da-nop', { method: 'DELETE', json: { id: dn1.j?.id } }, 404)
        const tdNo = (await goi('/api/admin/tokhai/tu-dong')).j?.congTy?.[0]
        if (!tdNo || tdNo.id !== A) sai('Tự đồng bộ không còn công ty A sau khi có lần tra nợ')
      }
      await mong('Nợ thuế — đánh dấu gia hạn công ty đồng nghiệp', '/api/admin/tokhai/no-thue/gia-han', { method: 'POST', json: { clientId: B, kyThue: 'Q4/2026', hanMoi } }, 403)
      await mong('Nợ thuế — báo đã nộp công ty đồng nghiệp', '/api/admin/tokhai/no-thue/da-nop', { method: 'POST', json: { clientId: B, idKhoan: 'ZZ', ngayNop: '2026-12-01' } }, 403)
      await mong('Nợ thuế — gia hạn công ty mình, ngày sai', '/api/admin/tokhai/no-thue/gia-han', { method: 'POST', json: { clientId: A, kyThue: 'Q4/2026', hanMoi: 'mai' } }, 400)
      await mong('Nợ thuế — báo đã nộp ngày ở tương lai', '/api/admin/tokhai/no-thue/da-nop', { method: 'POST', json: { clientId: A, idKhoan: 'ZZ', ngayNop: '2099-01-01' } }, 400)
      await mong('Tra nợ (lượt chỉ tra nợ) công ty đồng nghiệp', '/api/admin/tokhai/sync-ext', { method: 'POST', json: { clientId: B, chiTraNo: true } }, 403)
      await mong('Tự đồng bộ (đồng bộ kèm tải file) công ty đồng nghiệp', '/api/admin/tokhai/tai-file', { method: 'POST', json: { clientId: B, dongBo: true, khongTai: true } }, 403)

      const td = await mong('Tự đồng bộ — danh sách của mình', '/api/admin/tokhai/tu-dong', {}, 200)
      const idTd = (td.j?.congTy || []).map(x => x.id)
      if (idTd.length !== 1 || idTd[0] !== A) sai(`Tự đồng bộ trả ${idTd.length} công ty (mong đúng công ty A — bảng C1)`)
      else if (td.j.quanLy || td.j.theoDoi) sai('Tự đồng bộ trả bảng theo dõi cho nhân viên thường')
      else if (td.j.khongNhac) sai('Nhân viên có công ty nối tài khoản cổng mà bị đánh dấu không nhắc')
      else if (!td.j.congTy[0].canQuet || !/Chưa đồng bộ/.test(td.j.congTy[0].lyDo.join(' '))) sai('công ty chưa đồng bộ lần nào phải nằm trong diện cần quét')
      else console.log('  ✓ Tự đồng bộ: chỉ công ty mình phụ trách chính, không có bảng theo dõi, có lý do cần quét')
      const tdV = await mong('Tự đồng bộ — xin xem danh sách của đồng nghiệp (?nv=)', '/api/admin/tokhai/tu-dong?nv=' + V.id, {}, 200)
      if ((tdV.j?.congTy || []).some(x => x.id === B)) sai('Tự đồng bộ: nhân viên xem được danh sách của đồng nghiệp qua ?nv= (bảng C4)')
      else console.log('  ✓ Tự đồng bộ: ?nv= của người khác vẫn chỉ ra danh sách của mình')
      const nhe = await mong('Tự đồng bộ — dải nhắc (nhe=1)', '/api/admin/tokhai/tu-dong?nhe=1', {}, 200)
      if (nhe.j?.congTy || nhe.j?.soCanQuet !== 1) sai(`dải nhắc phải chỉ trả số đếm (soCanQuet = 1), ra ${JSON.stringify(nhe.j)?.slice(0, 100)}`)
      else console.log('  ✓ dải nhắc chỉ trả lịch + số đếm')
      await mong('Tự đồng bộ — nhân viên sửa giờ nhắc', '/api/admin/tokhai/tu-dong', { method: 'PUT', json: { lich: { times: ['07:00'] } } }, 403)

      // Mở một lượt đồng bộ kèm tải file cho công ty MÌNH rồi huỷ ngay: máy chủ chỉ DỰNG yêu cầu (trang đăng nhập cổng),
      // không gọi cổng. Kiểm khoá "mỗi công ty một lượt" và việc đóng lượt khi huỷ.
      const mo = await mong('Tự đồng bộ — mở lượt công ty mình', '/api/admin/tokhai/tai-file', { method: 'POST', json: { clientId: A, dongBo: true, khongTai: true } }, 200)
      if (mo.j?.yeuCau?.url !== 'https://dichvucong.gdt.gov.vn/tthc/login' || !mo.j?.maPhien) sai('mở lượt không trả yêu cầu trang đăng nhập cổng')
      else {
        await mong('Tự đồng bộ — mở lượt thứ hai cùng công ty', '/api/admin/tokhai/tai-file', { method: 'POST', json: { clientId: A, dongBo: true, khongTai: true } }, 409)
        await mong('Đồng bộ thường cùng lúc với lượt đang chạy', '/api/admin/tokhai/sync-ext', { method: 'POST', json: { clientId: A } }, 409)
        const huy = await mong('Tự đồng bộ — huỷ lượt', '/api/admin/tokhai/tai-file', { method: 'POST', json: { maPhien: mo.j.maPhien, huy: true } }, 200)
        const { data: jobs } = await admin.from('tax_sync_jobs').select('id, finished_at, result, trigger_kind').eq('client_id', A).order('started_at')
        const cuaToi = (jobs || []).filter(j => j.trigger_kind === 'batch')
        if (huy.j?.viec !== 'loi' || cuaToi.length !== 1 || !cuaToi[0].finished_at || cuaToi[0].result !== 'skipped') sai('huỷ lượt không đóng dòng tax_sync_jobs (result skipped) — ' + JSON.stringify(cuaToi))
        else console.log('  ✓ lượt Tự đồng bộ: khoá một lượt mỗi công ty, huỷ thì đóng lượt')
      }
    }

    // Trang Phòng: chỉ công ty của mình, không tiền của đồng nghiệp, không khối dòng tiền
    const ph = await mong('Trang Phòng (phòng mình)', `/api/admin/room?roomId=${phongTam}&year=${nam}&month=${thang}`, {}, 200)
    const dsNV = ph.j?.staff || []
    const toi = dsNV.find(x => x.id === U.id), dn = dsNV.find(x => x.id === V.id)
    const ctyThay = dsNV.flatMap(x => (x.clients || []).map(c => c.id))
    if (!toi || !(toi.clients || []).some(c => c.id === A)) sai('trang Phòng không có công ty của chính mình')
    if (ctyThay.includes(B)) sai('trang Phòng vẫn trả công ty của đồng nghiệp')
    if (dn && (dn.totalFee || dn.collectedFee)) sai('trang Phòng vẫn trả tiền của đồng nghiệp')
    if (ph.j?.dongTien) sai('trang Phòng vẫn trả khối dòng tiền cho nhân viên thường')
    if (toi && !ctyThay.includes(B) && !ph.j?.dongTien) console.log('  ✓ trang Phòng chỉ có công ty của mình')

    // Đối soát ngân hàng
    const dsCt = await mong('Đối soát NH — danh sách công ty chọn tay', '/api/admin/bank-transactions?clients=1', {}, 200)
    const idCt = (dsCt.j?.data || []).map(x => x.id)
    if (idCt.length !== 1 || idCt[0] !== A) sai(`danh sách công ty chọn tay trả ${idCt.length} công ty (mong 1)`)
    const hc = await mong('Đối soát NH — hồ sơ HCNS Thời điểm', '/api/admin/bank-transactions?hcnsCases=1', {}, 200)
    if ((hc.j?.data || []).length) sai('nhân viên kế toán vẫn thấy hồ sơ HCNS Thời điểm')
    const ext = 'zz-kiem-pham-vi-' + Date.now()
    const { data: gd, error: eg } = await admin.from('bank_transactions').insert({ source: 'acb', ext_id: ext, tx_time: new Date().toISOString(), amount: 1000, memo: 'ZZ KIEM THU PHAM VI - KHONG XU LY', state: 'open' }).select('id').single()
    if (eg) throw eg
    gdTam.push(gd.id)
    const homNay = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const ls = await mong('Đối soát NH — danh sách giao dịch', `/api/admin/bank-transactions?from=${homNay}&to=${homNay}`, {}, 200)
    const hang = ls.j?.data || []
    const laNguoiKhac = hang.filter(x => (x.client?.id && x.client.id !== A))
    if (laNguoiKhac.length) sai(`danh sách giao dịch còn ${laNguoiKhac.length} giao dịch của công ty khác`)
    const dongLa = hang.filter(x => x.state !== 'open' && !x.client?.id)
    if (dongLa.length) sai(`danh sách còn ${dongLa.length} giao dịch đã đóng không gắn công ty`)
    if (!hang.some(x => x.id === gd.id)) sai('không thấy giao dịch chưa ghép (giao dịch tạm)')
    else console.log(`  ✓ ${hang.length} giao dịch hôm nay: chỉ chưa ghép + của công ty mình`)
    await mong('Đối soát NH — chọn tay công ty đồng nghiệp', '/api/admin/bank-transactions', { method: 'POST', json: { action: 'assign', id: gd.id, clientId: B } }, 403)
    await mong('Đối soát NH — chọn tay công ty mình', '/api/admin/bank-transactions', { method: 'POST', json: { action: 'assign', id: gd.id, clientId: A } }, 200)

    // Tệp: link tạo theo yêu cầu
    const l0 = await mong('Danh sách tệp không còn kèm link', `/api/admin/client-files?clientId=${A}`, {}, 200)
    if ((l0.j?.files || []).some(x => x.url)) sai('danh sách tệp vẫn trả link')
    await mong('Link tải tệp công ty đồng nghiệp', `/api/admin/client-files?path=${encodeURIComponent(B + '/1.eHg')}`, {}, 403)
    await mong('Link tải tệp đường dẫn lạ', `/api/admin/client-files?path=${encodeURIComponent('../' + A)}`, {}, 400)
    const fd = new FormData(); fd.append('clientId', B); fd.append('file', new Blob(['x'], { type: 'text/plain' }), 'zz.txt')
    await mong('Tải tệp lên công ty đồng nghiệp', '/api/admin/client-files', { method: 'POST', body: fd }, 403)
    await mong('Xoá tệp công ty đồng nghiệp', `/api/admin/client-files?path=${encodeURIComponent(B + '/1.eHg')}`, { method: 'DELETE' }, 403)
    await mong('Xoá tệp đường dẫn lạ', `/api/admin/client-files?path=${encodeURIComponent('../' + B + '/x')}`, { method: 'DELETE' }, 400)

    await mong('Ghi công nợ công ty đồng nghiệp (thiếu trường)', '/api/admin/save-debt', { method: 'POST', json: { clientId: B } }, 403)

    // ── Rà soát mã nguồn 15/12/2026 (đợt 1) ──
    {
      // II.3: dòng đăng nhập của công ty đồng nghiệp không kéo được về công ty mình; người sửa = người đăng nhập.
      const { data: cr, error: ec } = await admin.from('client_credentials').insert({ client_id: B, category: 'thue', label: 'ZZ-KIEM', username: 'zz' }).select('id').single()
      if (ec) throw ec
      const keo = await mong('Kéo dòng đăng nhập công ty đồng nghiệp về công ty mình', '/api/admin/credentials', { method: 'POST', json: { id: cr.id, clientId: A, category: 'thue', label: 'ZZ-KEO' } }, 403)
      // ⚠ Máy chủ CHƯA có bản vá đợt 1 thì KHÔNG chạy các bài "tạo nhân viên" bên dưới: trên bản chưa vá chúng tạo tài khoản THẬT
      // (đã dính 15/12/2026 — 3 tài khoản thử lọt vào bản thật gần một giờ). Bài kéo dòng ở trên chỉ đụng công ty tạm nên dùng làm phép thử.
      const coBanVa = keo.status === 403
      const { data: sau } = await admin.from('client_credentials').select('client_id, label').eq('id', cr.id).single()
      if (sau?.client_id !== B || sau?.label !== 'ZZ-KIEM') sai('dòng đăng nhập của công ty đồng nghiệp đã bị đổi')
      await mong('Thêm dòng đăng nhập công ty mình (gửi kèm updatedBy giả)', '/api/admin/credentials', { method: 'POST', json: { clientId: A, category: 'thue', label: 'ZZ-A', updatedBy: V.id } }, 200)
      const { data: ra } = await admin.from('client_credentials').select('id, updated_by').eq('client_id', A).maybeSingle()
      if (ra?.updated_by !== U.id) sai('người sửa dòng đăng nhập không phải người đăng nhập (' + ra?.updated_by + ')')
      else console.log('  ✓ người sửa lấy từ phiên đăng nhập')
      await mong('Sửa dòng đăng nhập công ty mình', '/api/admin/credentials', { method: 'POST', json: { id: ra?.id, clientId: A, category: 'thue', label: 'ZZ-A2' } }, 200)
      await mong('Xoá dòng đăng nhập công ty đồng nghiệp', `/api/admin/credentials?id=${cr.id}`, { method: 'DELETE' }, 403)

      // II.8: clientId của mình kèm hcnsClientId của công ty khác.
      const { data: hk } = await admin.from('hcns_clients').select('id').not('linked_client_id', 'is', null).order('id').limit(1).maybeSingle()
      if (hk) {
        await mong('Công nợ HCNS — công ty mình kèm hồ sơ HCNS công ty khác', `/api/admin/hcns/debt-history?clientId=${A}&hcnsClientId=${hk.id}`, {}, 403)
        await mong('Checklist HCNS — công ty mình kèm hồ sơ HCNS công ty khác', `/api/admin/hcns/recurring-tasks?clientId=${A}&hcnsClientId=${hk.id}&year=${nam}&month=${thang}`, {}, 403)
      }

      // II.7 + III.7: trưởng phòng tạm (vai trò leader ở phòng tạm).
      const T = await taoNguoi('T', phongTam); nguoi.push(T.id)
      await admin.from('staff').update({ role: 'leader' }).eq('id', T.id)
      const sT = await dangNhap(T.email)
      const ckT = `sb-${ref}-auth-token=base64-${Buffer.from(JSON.stringify(sT)).toString('base64url')}`
      const { data: pk } = await admin.from('rooms').select('id').neq('id', phongTam).not('name', 'like', 'ZZ-%').order('id').limit(1).single()
      const nvMoi = (room_id, role) => ({ method: 'POST', cookieKhac: ckT, json: { email: `kiem-pham-vi-khong-tao-${Date.now()}@example.com`, password: 'K-' + crypto.randomBytes(12).toString('hex') + 'a9!', full_name: 'ZZ KIEM PHAM VI KHONG TAO', room_id, role } })
      if (!coBanVa) console.log('  (bỏ qua 4 bài tạo nhân viên: máy chủ này chưa có bản vá đợt 1)')
      else {
      await mong('Trưởng phòng tạo nhân viên ở PHÒNG KHÁC', '/api/admin/create-staff', nvMoi(pk.id, 'staff'), 403)
      await mong('Trưởng phòng tạo tài khoản vai trò Nhân viên NB (có quyền lương)', '/api/admin/create-staff', nvMoi(phongTam, 'nhan_vien_nb'), 403)
      await mong('Trưởng phòng tạo tài khoản vai trò không có thật', '/api/admin/create-staff', nvMoi(phongTam, 'zz-khong-co'), 403)
      await mong('Trưởng phòng tạo tài khoản quản trị', '/api/admin/create-staff', nvMoi(phongTam, 'admin'), 403)
      }
      const { data: gl, error: el } = await admin.from('bank_transactions').insert({ source: 'acb', ext_id: 'zz-kiem-pham-vi-loai-' + Date.now(), tx_time: new Date().toISOString(), amount: 1000, memo: 'ZZ KIEM THU PHAM VI - DA LOAI', state: 'ignored', note: 'Loại bỏ — thử' }).select('id').single()
      if (el) throw el
      gdTam.push(gl.id)
      await mong('Trưởng phòng mở lại giao dịch quản trị đã loại bỏ', '/api/admin/bank-transactions', { method: 'POST', cookieKhac: ckT, json: { action: 'reopen', id: gl.id } }, 403)
      const { data: gs } = await admin.from('bank_transactions').select('state').eq('id', gl.id).single()
      if (gs?.state !== 'ignored') sai('giao dịch đã loại bỏ bị mở lại')
    }

    if (viec) {
      const tick = (cid, isDone, recordId) => ({ method: 'POST', json: { clientId: cid, taskDefId: viec.id, year: nam, month: thang, isDone, userId: B, recordId } })
      await mong('Tích việc công ty đồng nghiệp', '/api/admin/task-toggle', tick(B, false), 403)
      const r1 = await mong('Tích việc công ty mình', '/api/admin/task-toggle', tick(A, false), 200)
      const rec = r1.j?.data
      if (rec?.done_by !== U.id) sai('người tích không phải người đăng nhập (done_by = ' + rec?.done_by + ')')
      await new Promise(r => setTimeout(r, 1100))
      const r2 = await mong('Tích lại việc đã tích (isDone=false giả)', '/api/admin/task-toggle', tick(A, false, rec?.id), 200)
      if (!rec || r2.j?.data?.done_at !== rec?.done_at) sai('tích lại làm đổi giờ hoàn thành')
      else console.log('  ✓ giờ hoàn thành giữ nguyên')
      const { data: coUncheck } = await admin.from('role_permissions').select('role_id').eq('role_id', 'staff').eq('permission_key', 'uncheck_task').maybeSingle()
      await mong('Bỏ tích công ty mình (Nhân viên ' + (coUncheck ? 'CÓ' : 'KHÔNG có') + ' uncheck_task)', '/api/admin/task-toggle', tick(A, true, rec?.id), coUncheck ? 200 : 403)
      await mong('Dùng recordId công ty mình qua công ty đồng nghiệp', '/api/admin/task-toggle', tick(B, true, rec?.id), 403)
    }

    // Khoá tick tay việc "Gửi mail bộ báo cáo thuế" — app tự tick theo mail; trưởng phòng / quản trị tick hỗ trợ có lý do.
    const co = await mong('Khoá tick mail — hỏi cờ (nhân viên)', `/api/admin/task-toggle?clientId=${A}`, {}, 200)
    const { data: vm } = await admin.from('task_definitions').select('id, name').eq('report_type', 'monthly').eq('is_active', true)
      .eq('month', thang).ilike('name', 'Gửi mail bộ báo cáo thuế%').order('id').limit(1).maybeSingle()
    if (!co.j?.khoaMail) console.log('  (bỏ qua phần khoá tick mail: máy chủ này không bật khoá — thiếu MAIL_WEBHOOK_SECRET hoặc công tắc tắt)')
    else if (!vm) sai('không tìm thấy việc "Gửi mail bộ báo cáo thuế" của tháng ' + thang + ' để thử')
    else {
      if (co.j.hoTro) sai('nhân viên thường lại được báo là tick hỗ trợ được')
      const tm = (cid, lyDo) => ({ method: 'POST', json: { clientId: cid, taskDefId: vm.id, year: nam, month: thang, isDone: false, ...(lyDo !== undefined ? { lyDo } : {}) } })
      await mong('Nhân viên tick việc gửi mail của công ty mình', '/api/admin/task-toggle', tm(A), 403)
      await mong('Nhân viên tick việc gửi mail kèm lý do', '/api/admin/task-toggle', tm(A, 'tự ghi lý do cho đủ dài'), 403)
      const dem = async () => (await admin.from('task_records').select('id, is_done, done_by, note').eq('client_id', A).eq('task_def_id', vm.id).eq('year', nam).eq('month', thang).maybeSingle()).data
      if ((await dem())?.is_done) sai('việc gửi mail vẫn bị tick sau khi máy chủ từ chối')
      const phien = async (nguoiTam) => {
        const s = await dangNhap(nguoiTam.email)
        return `sb-${ref}-auth-token=base64-${Buffer.from(JSON.stringify(s)).toString('base64url')}`
      }
      // L: trưởng phòng của phòng tạm (phòng của công ty A). M: trưởng một phòng tạm khác.
      const L = await taoNguoi('L', phongTam); nguoi.push(L.id)
      await admin.from('staff').update({ role: 'leader' }).eq('id', L.id)
      const { data: r2p, error: er2 } = await admin.from('rooms').insert({ name: 'ZZ-PHAM-VI-PHONG2-' + Date.now(), type: 'main' }).select('id').single()
      if (er2) throw er2
      phongTam2 = r2p.id
      const M = await taoNguoi('M', phongTam2); nguoi.push(M.id)
      await admin.from('staff').update({ role: 'leader' }).eq('id', M.id)
      const ckL = await phien(L), ckM = await phien(M)
      const coL = await mong('Khoá tick mail — hỏi cờ (trưởng phòng của công ty)', `/api/admin/task-toggle?clientId=${A}`, { cookieKhac: ckL }, 200)
      if (!coL.j?.hoTro) sai('trưởng phòng của công ty không được báo là tick hỗ trợ được')
      await mong('Trưởng phòng KHÁC tick hỗ trợ', '/api/admin/task-toggle', { ...tm(A, 'trưởng phòng khác thử tick'), cookieKhac: ckM }, 403)
      await mong('Trưởng phòng tick hỗ trợ KHÔNG lý do', '/api/admin/task-toggle', { ...tm(A), cookieKhac: ckL }, 400)
      await mong('Trưởng phòng tick hỗ trợ lý do quá ngắn', '/api/admin/task-toggle', { ...tm(A, 'ab'), cookieKhac: ckL }, 400)
      if ((await dem())?.is_done) sai('việc gửi mail bị tick dù thiếu lý do')
      await mong('Trưởng phòng tick hỗ trợ có lý do', '/api/admin/task-toggle', { ...tm(A, 'khách nhận qua Zalo, mail lỗi'), cookieKhac: ckL }, 200)
      const d = await dem()
      if (!d?.is_done || d.done_by !== L.id || d.note !== TIEN_TO_HO_TRO + 'khách nhận qua Zalo, mail lỗi') sai('dấu tick hỗ trợ lưu sai: ' + JSON.stringify(d))
      else console.log('  ✓ tick hỗ trợ lưu đúng người tick + lý do')
      const ct = await mong('Checklist công ty trả kèm lý do tick hỗ trợ', `/api/admin/room/client-tasks?clientId=${A}&year=${nam}&month=${thang}`, {}, 200)
      if (!(ct.j?.tasks || []).some(t => t.id === vm.id && t.rec?.note === d?.note)) sai('checklist không trả lý do tick hỗ trợ')

      // Kiểm tra cuối năm 20 mục — GĐ 2: app tự chấm, trưởng phòng chấp nhận, Ban ISO (docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md mục 9).
      {
        const KT = '/api/admin/kiem-tra-cuoi-nam', namKt = 2026
        const kqApp = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, { kq: 'dat' }]))
        kqApp[3] = { kq: 'canh_bao', n: 1, phep: ['Quỹ tiền mặt âm 2 ngày'] }
        kqApp[4] = { kq: 'thieu', thieu: ['Sao kê ngân hàng (file Excel)'] }
        kqApp[5] = { kq: 'phan', conTay: 'Tạm ứng còn dư: lập danh sách theo người' }
        kqApp[9] = { kq: 'kad', lyDo: 'không có TK 152 – 156' }
        kqApp[20] = { kq: 'tay' }
        const gui = (than, ck) => ({ method: 'POST', json: { clientId: A, nam: namKt, ...than }, ...(ck ? { cookieKhac: ck } : {}) })
        await mong('Kiểm tra cuối năm — trưởng phòng KHÁC xem bảng', `${KT}?clientId=${A}&nam=${namKt}`, { cookieKhac: ckM }, 403)
        await mong('Kiểm tra cuối năm — trưởng phòng KHÁC gửi kết quả app', KT, gui({ viec: 'app', ketQua: kqApp }, ckM), 403)
        await mong('Kiểm tra cuối năm — kết quả app sai khuôn', KT, gui({ viec: 'app', ketQua: { 1: { kq: 'dat' } } }), 400)
        const g1 = await mong('Kiểm tra cuối năm — app tự chấm (nhân viên phụ trách)', KT, gui({ viec: 'app', ketQua: kqApp }), 200)
        const m1 = g1.j?.bang?.muc || {}
        if (m1[1]?.tt !== 'dat' || !/^App kiểm .*: 0 cảnh báo$/.test(m1[1]?.ghiChu || '') || m1[3]?.tt !== 'khong_dat' || m1[4]?.tt !== 'chua' || m1[5]?.tt !== 'dang_xl' || m1[9]?.tt !== 'kad' || m1[20])
          sai('app tự chấm ghi sai trạng thái: ' + JSON.stringify([1, 3, 4, 5, 9, 20].map(k => m1[k]?.tt)))
        else console.log('  ✓ app tự chấm: Đạt / Không đạt / Chưa kiểm / Đang xử lý / Không áp dụng đúng theo kết quả; mục 20 không đụng')
        await mong('Nhân viên tự chuyển Đạt mục app còn cảnh báo', KT, gui({ viec: 'muc', so: 3, tt: 'dat', ghiChu: 'em đã xem, không sao' }), 403)
        await mong('Trưởng phòng KHÁC chấp nhận mục app còn cảnh báo', KT, gui({ viec: 'muc', so: 3, tt: 'dat', ghiChu: 'chấp nhận' }, ckM), 403)
        await mong('Trưởng phòng chấp nhận KHÔNG lý do (gửi nguyên dòng của app)', KT, gui({ viec: 'muc', so: 3, tt: 'dat', ghiChu: m1[3]?.ghiChu }, ckL), 400)
        const g2 = await mong('Trưởng phòng chấp nhận có lý do', KT, gui({ viec: 'muc', so: 3, tt: 'dat', ghiChu: 'phiếu thu ghi lệch một ngày, đã đối chiếu' }, ckL), 200)
        const m3 = g2.j?.bang?.muc?.[3]
        if (m3?.tt !== 'dat' || m3.ghiChu !== 'TP chấp nhận dù app còn 1 cảnh báo: phiếu thu ghi lệch một ngày, đã đối chiếu' || m3.ai !== L.id) sai('TP chấp nhận lưu sai: ' + JSON.stringify(m3))
        else console.log('  ✓ TP chấp nhận: Đạt, ghi rõ "dù app còn 1 cảnh báo" + lý do, người ghi = trưởng phòng')
        const g3 = await mong('App đọc lại, vẫn 1 cảnh báo', KT, gui({ viec: 'app', ketQua: kqApp }), 200)
        if (g3.j?.bang?.muc?.[3]?.tt !== 'dat') sai('đọc lại cùng số cảnh báo mà mất dấu TP chấp nhận')
        const them = { ...kqApp, 3: { kq: 'canh_bao', n: 2, phep: ['Quỹ tiền mặt âm 2 ngày', '1 lần rút tiền không nhập quỹ'] } }
        const g4 = await mong('App đọc lại, THÊM cảnh báo', KT, gui({ viec: 'app', ketQua: them }), 200)
        if (g4.j?.bang?.muc?.[3]?.tt !== 'khong_dat') sai('thêm cảnh báo mà mục vẫn Đạt')
        else console.log('  ✓ TP chấp nhận giữ khi số cảnh báo không tăng; tăng thì về Không đạt')
        await mong('Ban ISO đối chứng — người không có quyền kiem_tra_iso', KT, gui({ viec: 'iso-doi-chung', ketQua: kqApp }), 403)
        const sach = Object.fromEntries(Object.entries(kqApp).map(([k, v]) => [k, ['3', '4', '5'].includes(k) ? { kq: 'dat' } : v]))
        const g5 = await mong('App đọc lại sau khi sửa sổ: hết cảnh báo', KT, gui({ viec: 'app', ketQua: sach }), 200)
        const m5 = g5.j?.bang?.muc || {}
        if (m5[3]?.tt !== 'dat' || m5[4]?.tt !== 'dat' || m5[5]?.tt !== 'dat') sai('hết cảnh báo mà app không tự chuyển Đạt: ' + JSON.stringify([3, 4, 5].map(k => m5[k]?.tt)))
        else console.log('  ✓ sửa sổ xong đọc lại: app tự chuyển Đạt')
        await mong('Trưởng phòng nghiệm thu khi còn mục 20 chưa xong', KT, gui({ viec: 'nghiem-thu' }, ckL), 400)
        await mong('Nhân viên chốt mục 20 (làm tay)', KT, gui({ viec: 'muc', so: 20, tt: 'dat', ghiChu: 'đã chạy kiểm tra trên phần mềm' }), 200)
        await mong('Trưởng phòng nghiệm thu', KT, gui({ viec: 'nghiem-thu' }, ckL), 200)
        await mong('Bảng đã nghiệm thu — app đọc lại không ghi', KT, gui({ viec: 'app', ketQua: kqApp }), 409)
      }
    }
  } finally {
    for (const id of gdTam) { await admin.from('bank_action_logs').delete().eq('tx_id', id); await admin.from('bank_transactions').delete().eq('id', id) }
    await admin.from('bank_transactions').delete().like('ext_id', 'zz-kiem-pham-vi-%')
    for (const id of tam) await admin.from('task_records').delete().eq('client_id', id)
    for (const id of tam) await admin.from('kiem_tra_cuoi_nam').delete().eq('client_id', id)
    for (const id of tam) for (const b of ['tax_access_logs', 'tax_sync_jobs', 'tax_debt_checks', 'tax_debt_extensions', 'tax_debt_paid_marks', 'tax_accounts']) await admin.from(b).delete().eq('client_id', id)
    for (const id of tam) { await admin.from('client_credentials').delete().eq('client_id', id); await admin.from('client_change_log').delete().eq('client_id', id) }
    for (const id of tam) await admin.from('clients').delete().eq('id', id)
    await admin.from('clients').delete().like('name', 'ZZ-PHAM-VI-%')
    for (const id of nguoi) { await admin.from('staff').delete().eq('id', id); await admin.auth.admin.deleteUser(id) }
    if (phongTam) await admin.from('rooms').delete().eq('id', phongTam)
    if (phongTam2) await admin.from('rooms').delete().eq('id', phongTam2)
    const [{ count: c1 }, { count: c2 }, { count: c3 }, { count: c4 }] = await Promise.all([
      admin.from('clients').select('id', { count: 'exact', head: false }).like('name', 'ZZ-PHAM-VI-%').range(0, 0),
      admin.from('staff').select('id', { count: 'exact', head: false }).like('full_name', 'ZZ KIEM PHAM VI%').range(0, 0),
      admin.from('rooms').select('id', { count: 'exact', head: false }).like('name', 'ZZ-PHAM-VI-%').range(0, 0),
      admin.from('bank_transactions').select('id', { count: 'exact', head: false }).like('ext_id', 'zz-kiem-pham-vi-%').range(0, 0),
    ])
    if (c1 || c2 || c3 || c4) sai(`còn sót dữ liệu tạm: công ty ${c1}, nhân viên ${c2}, phòng ${c3}, giao dịch ${c4}`)
  }
}

await kiemLuat()
if (urlApp) await kiemApi()
console.log(loi ? `\n✗ ${loi} lỗi` : '\n✓ Đạt')
process.exitCode = loi ? 1 : 0

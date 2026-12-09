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
//    giờ hoàn thành. Xoá sạch mọi thứ tạm sau khi chạy.
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { locCongTyDuocXem, coTheXemCongTy } from '../lib/phamViCongTy.js'
import { unionRoles, unionRooms } from '../lib/roleUnion.js'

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
  let phongTam = null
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
    const { data: viec } = await admin.from('task_definitions').select('id').eq('report_type', 'monthly').eq('is_active', true).limit(1).single()

    const ses = await dangNhap(U.email)
    const ref = new URL(URL_).hostname.split('.')[0]
    const cookie = `sb-${ref}-auth-token=base64-${Buffer.from(JSON.stringify(ses)).toString('base64url')}`
    const goi = async (p, init = {}) => {
      const r = await fetch(urlApp + p, { ...init, redirect: 'manual', headers: { cookie, ...(init.json ? { 'content-type': 'application/json' } : {}), ...(init.headers || {}) }, body: init.json ? JSON.stringify(init.json) : init.body })
      let j = null; try { j = await r.clone().json() } catch { /* không phải JSON */ }
      return { status: r.status, j }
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
  } finally {
    for (const id of gdTam) { await admin.from('bank_action_logs').delete().eq('tx_id', id); await admin.from('bank_transactions').delete().eq('id', id) }
    await admin.from('bank_transactions').delete().like('ext_id', 'zz-kiem-pham-vi-%')
    for (const id of tam) await admin.from('task_records').delete().eq('client_id', id)
    for (const id of tam) await admin.from('clients').delete().eq('id', id)
    await admin.from('clients').delete().like('name', 'ZZ-PHAM-VI-%')
    for (const id of nguoi) { await admin.from('staff').delete().eq('id', id); await admin.auth.admin.deleteUser(id) }
    if (phongTam) await admin.from('rooms').delete().eq('id', phongTam)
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

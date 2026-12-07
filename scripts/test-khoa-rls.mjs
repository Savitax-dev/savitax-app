// Bộ kiểm KHOÁ TRUY CẬP THẲNG DATABASE (báo cáo bảo mật 07/12/2026) — chạy lại sau MỌI thay đổi phân quyền / SQL.
//
//   node --env-file=.env.local scripts/test-khoa-rls.mjs            # dò production (chỉ đọc + thử ghi trên dòng tạm)
//   node --env-file=.env.local scripts/test-khoa-rls.mjs --url http://localhost:3000   # thêm phần dò trang
//
// Kỳ vọng (sau sql/67):
//   1. Chưa đăng nhập (chỉ anon key)          → 0 dòng ở MỌI bảng / view trong danh sách sao lưu.
//   2. Tài khoản KHÔNG phải nhân viên          → 0 dòng ở mọi bảng; thêm / sửa / xoá clients, tự chèn staff, thêm roles đều bị từ chối.
//   3. Đăng ký công khai đã tắt                → GET /auth/v1/settings trả disable_signup = true.
//   4. (--url) Chưa đăng nhập mở trang         → 307 về /login (trừ /login).
// Tài khoản thử tạo bằng service role, KHÔNG có dòng staff, xoá ngay trong finally. Không in dữ liệu nào — chỉ đếm.
import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'node:fs'
import crypto from 'node:crypto'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const admin = createClient(URL_, process.env.SUPABASE_SERVICE_ROLE_KEY)
const urlApp = (() => { const i = process.argv.indexOf('--url'); return i > 0 ? process.argv[i + 1] : null })()

// Danh sách bảng = danh sách sao lưu (app/api/cron/backup/route.js) + các view đã từng hở.
const nguon = readFileSync(new URL('../app/api/cron/backup/route.js', import.meta.url), 'utf8')
const khoi = nguon.slice(nguon.indexOf('const TABLES = ['), nguon.indexOf(']', nguon.indexOf('const TABLES = [')))
const BANG = [...new Set([...khoi.matchAll(/'([a-z0-9_]+)'/g)].map(m => m[1]))]
  .concat(['client_change_log_readable', 'client_credentials_readable', 'room_kpi', 'staff_kpi'])

let loi = 0
const sai = (msg) => { loi++; console.log('  ✗ ' + msg) }

// Đăng nhập tài khoản thử KHÔNG qua mật khẩu: sinh liên kết đăng nhập bằng service role rồi đổi lấy phiên — để bộ kiểm
// vẫn chạy khi Supabase đã bật CAPTCHA (CAPTCHA chặn signInWithPassword, không chặn bước xác minh liên kết).
async function dangNhap(email) {
  const c = createClient(URL_, ANON, { auth: { persistSession: false } })
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email })
  if (error) return { c, error }
  const r = await c.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: 'magiclink' })
  return { c, error: r.error }
}

async function demDong(client, bang) {
  const { count, error } = await client.from(bang).select('*', { count: 'exact', head: false }).range(0, 0)
  if (error) return 0 // bị từ chối / bảng không có = 0 dòng đọc được
  return count || 0
}

async function main() {
  console.log('1. Chưa đăng nhập (anon key) — ' + BANG.length + ' bảng/view')
  const anon = createClient(URL_, ANON, { auth: { persistSession: false } })
  for (const b of BANG) { const n = await demDong(anon, b); if (n) sai(`${b}: đọc được ${n} dòng`) }

  console.log('3. Đăng ký công khai')
  const st = await fetch(URL_ + '/auth/v1/settings', { headers: { apikey: ANON } }).then(r => r.json()).catch(() => ({}))
  if (st.disable_signup !== true) sai('đăng ký công khai ĐANG MỞ (disable_signup = ' + st.disable_signup + ')')

  console.log('2. Tài khoản không phải nhân viên')
  const email = `kiem-khoa-${Date.now()}@example.com`, pw = 'K-' + crypto.randomBytes(12).toString('hex') + 'a9!'
  const { data: u, error: eu } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true })
  if (eu) { sai('không tạo được tài khoản thử: ' + eu.message); return }
  const uid = u.user.id
  let tamCty = null
  try {
    const { c: nguoiLa, error: ed } = await dangNhap(email)
    if (ed) { sai('không đăng nhập được tài khoản thử: ' + ed.message); return }
    for (const b of BANG) { const n = await demDong(nguoiLa, b); if (n) sai(`${b}: đọc được ${n} dòng`) }

    // Ghi: dòng công ty tạm do service role tạo → người lạ thử sửa / xoá; thử thêm công ty, tự chèn staff, thêm vai trò.
    const t = await admin.from('clients').insert({ name: 'ZZ-KIEM-KHOA-' + Date.now(), tax_code: '0000000000', status: 'inactive', is_active: false }).select('id').single()
    tamCty = t.data?.id
    if (tamCty) {
      const up = await nguoiLa.from('clients').update({ name: 'ZZ-BI-SUA' }).eq('id', tamCty).select('id')
      if (!up.error && up.data?.length) sai('SỬA được clients')
      const del = await nguoiLa.from('clients').delete().eq('id', tamCty).select('id')
      if (!del.error && del.data?.length) { sai('XOÁ được clients'); tamCty = null }
    }
    const ins = await nguoiLa.from('clients').insert({ name: 'ZZ-KIEM-KHOA-INS', tax_code: '0000000001', status: 'inactive', is_active: false }).select('id')
    if (!ins.error) sai('THÊM được clients')
    const s = await nguoiLa.from('staff').insert({ id: uid, full_name: 'ZZ KIEM KHOA', email, role: 'admin', is_active: true }).select('id')
    if (!s.error) sai('TỰ CHÈN được staff (leo quyền quản trị)')
    const r = await nguoiLa.from('roles').insert({ id: 'zz_kiem_khoa', label: 'ZZ' }).select('id')
    if (!r.error) sai('THÊM được roles')
  } finally {
    if (tamCty) await admin.from('clients').delete().eq('id', tamCty)
    await admin.from('clients').delete().like('name', 'ZZ-KIEM-KHOA%')
    await admin.from('clients').delete().eq('name', 'ZZ-BI-SUA')
    await admin.from('roles').delete().eq('id', 'zz_kiem_khoa')
    await admin.from('staff').delete().eq('id', uid)
    await admin.auth.admin.deleteUser(uid)
  }

  await kiemNhanVienThat()

  if (urlApp) {
    console.log('4. Trang khi chưa đăng nhập — ' + urlApp)
    for (const p of ['/', '/dashboard', '/clients', '/checklist', '/my-debt', '/admin/staff', '/luong', '/quy-trinh']) {
      const res = await fetch(urlApp + p, { redirect: 'manual' })
      const den = res.headers.get('location') || ''
      if (!(res.status === 307 && /\/login$/.test(new URL(den, urlApp).pathname))) sai(`${p}: ${res.status} ${den}`)
    }
    const h = await fetch(urlApp + '/login', { redirect: 'manual' })
    for (const k of ['content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy']) {
      if (!h.headers.get(k)) sai('thiếu header ' + k)
    }
  }

  console.log(loi ? `\n✗ ${loi} lỗi` : '\n✓ Đạt: không đọc / ghi thẳng được bảng nào, đăng ký đã tắt')
  process.exitCode = loi ? 1 : 0
}
// 5. Nhân viên THẬT (có hồ sơ staff, đã bật 2 lớp) — báo cáo mục 2, 2b, 4: "đã đăng nhập là đọc / sửa / xoá được hết,
//    tự nâng mình thành admin, 2FA không chặn ở tầng dữ liệu". Thử cả phiên CHỈ qua mật khẩu (aal1 — kẻ trộm được mật
//    khẩu nhưng không có mã 2 lớp) lẫn phiên đủ 2 lớp (aal2): gọi thẳng database đều phải 0 dòng + mọi lệnh ghi bị
//    từ chối (42501). Có --url thì thêm: API của app từ chối phiên aal1, nhận phiên aal2 (đúng là 2 lớp chặn ở máy chủ).
function b32(s) { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''; for (const c of s.replace(/=+$/, '')) bits += A.indexOf(c).toString(2).padStart(5, '0'); const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out) }
function totp(sec) { const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000))); const h = crypto.createHmac('sha1', b32(sec)).update(c).digest(); const o = h[19] & 15; return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0') }
const aalCua = (s) => { try { return JSON.parse(Buffer.from(s.access_token.split('.')[1], 'base64url')).aal } catch { return '?' } }

async function thuGhi(client, ten, lenh) {
  const { data, error } = await lenh(client)
  if (error?.code === '42501') return
  if (!error && data?.length) sai(`${ten}: GHI ĐƯỢC`)
  else sai(`${ten}: không bị từ chối bằng quyền (${error ? error.code + ' ' + error.message : 'không lỗi, 0 dòng'})`)
}

async function kiemNhanVienThat() {
  console.log('5. Nhân viên thật (có hồ sơ staff, bật 2 lớp) — phiên chỉ mật khẩu (aal1) và phiên đủ 2 lớp (aal2)')
  const email = `kiem-khoa-nv-${Date.now()}@example.com`, pw = 'K-' + crypto.randomBytes(12).toString('hex') + 'a9!'
  const { data: u, error: eu } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true })
  if (eu) { sai('không tạo được tài khoản thử: ' + eu.message); return }
  const uid = u.user.id
  let tamCty = null
  try {
    const st = await admin.from('staff').insert({ id: uid, full_name: 'ZZ KIEM KHOA NV', email, role: 'staff', is_active: true })
    if (st.error) { sai('không tạo được hồ sơ staff thử: ' + st.error.message); return }
    const t = await admin.from('clients').insert({ name: 'ZZ-KIEM-KHOA-NV-' + Date.now(), tax_code: '0000000000', status: 'inactive', is_active: false, assigned_to: uid }).select('id').single()
    tamCty = t.data?.id

    // Bật 2 lớp cho tài khoản (đúng như nhân viên tự bật ở trang Bảo mật) → phiên aal2.
    const { c: c2 } = await dangNhap(email)
    const { data: f, error: ef } = await c2.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'kiem-khoa' })
    if (ef) { sai('không bật được 2 lớp: ' + ef.message); return }
    const v = await c2.auth.mfa.challengeAndVerify({ factorId: f.id, code: totp(f.totp.secret) })
    if (v.error) { sai('không xác minh được mã 2 lớp: ' + v.error.message); return }
    const s2 = (await c2.auth.getSession()).data.session

    // Phiên thứ hai: chỉ một yếu tố (như kẻ có mật khẩu mà không có mã 2 lớp) → aal1.
    const { c: c1, error: e1 } = await dangNhap(email)
    if (e1) { sai('không đăng nhập được: ' + e1.message); return }
    const s1 = (await c1.auth.getSession()).data.session
    if (aalCua(s1) !== 'aal1' || aalCua(s2) !== 'aal2') sai(`mức phiên không đúng (aal1=${aalCua(s1)}, aal2=${aalCua(s2)})`)

    for (const [nhan, c] of [['aal1', c1], ['aal2', c2]]) {
      let doc = 0
      for (const b of BANG) { const n = await demDong(c, b); if (n) { doc++; sai(`[${nhan}] ${b}: đọc được ${n} dòng`) } }
      await thuGhi(c, `[${nhan}] tự nâng staff.role = admin`, k => k.from('staff').update({ role: 'admin' }).eq('id', uid).select('id'))
      await thuGhi(c, `[${nhan}] sửa công ty mình phụ trách`, k => k.from('clients').update({ name: 'ZZ-BI-SUA' }).eq('id', tamCty).select('id'))
      await thuGhi(c, `[${nhan}] xoá công ty`, k => k.from('clients').delete().eq('id', tamCty).select('id'))
      await thuGhi(c, `[${nhan}] tự gán quyền cho vai trò staff`, k => k.from('role_permissions').insert({ role_id: 'staff', permission_key: 'zz_kiem_khoa' }).select('role_id'))
      // Hàm rpc gọi được: PostgREST chỉ liệt kê trong mô tả API những bảng / hàm vai trò này có quyền.
      const tk = (await c.auth.getSession()).data.session.access_token
      const moTa = await fetch(URL_ + '/rest/v1/', { headers: { apikey: ANON, Authorization: 'Bearer ' + tk } }).then(r => r.json()).catch(() => ({}))
      const loiVao = Object.keys(moTa.paths || {}).filter(p => p !== '/')
      if (loiVao.length) sai(`[${nhan}] PostgREST còn mở ${loiVao.length} lối: ${loiVao.slice(0, 8).join(', ')}`)
      if (!doc) console.log(`  [${nhan}] 0 dòng đọc được ở ${BANG.length} bảng/view`)
    }
    const { data: lai } = await admin.from('staff').select('role').eq('id', uid).single()
    if (lai?.role !== 'staff') sai('vai trò bị đổi thành ' + lai?.role)

    if (urlApp) {
      const ref = new URL(URL_).hostname.split('.')[0]
      const goi = (s) => fetch(urlApp + '/api/admin/khoi-dong', {
        headers: { cookie: `sb-${ref}-auth-token=base64-${Buffer.from(JSON.stringify(s)).toString('base64url')}` },
      }).then(r => r.status)
      const [k1, k2] = [await goi(s1), await goi(s2)]
      if (k1 === 200) sai('API app NHẬN phiên chỉ mật khẩu (aal1) của tài khoản đã bật 2 lớp')
      if (k2 !== 200) sai('API app không nhận phiên đủ 2 lớp (' + k2 + ') — kiểm lại cách dựng cookie')
      console.log(`  API app: aal1 → ${k1}, aal2 → ${k2}`)
    }
  } finally {
    if (tamCty) await admin.from('clients').delete().eq('id', tamCty)
    await admin.from('clients').delete().like('name', 'ZZ-KIEM-KHOA-NV%')
    await admin.from('clients').delete().eq('name', 'ZZ-BI-SUA')
    await admin.from('role_permissions').delete().eq('permission_key', 'zz_kiem_khoa')
    await admin.from('staff').delete().eq('id', uid)
    await admin.auth.admin.deleteUser(uid)
  }
}

main().catch(e => { console.error(e); process.exitCode = 1 })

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
    const nguoiLa = createClient(URL_, ANON, { auth: { persistSession: false } })
    const { error: ed } = await nguoiLa.auth.signInWithPassword({ email, password: pw })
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
main().catch(e => { console.error(e); process.exitCode = 1 })

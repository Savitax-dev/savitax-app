// KHÔI PHỤC DỮ LIỆU TỪ FILE BACKUP — hướng dẫn từng bước: docs/khoi-phuc-du-lieu.md
//
//  1. Xuất cấu trúc để dán vào SQL Editor của project MỚI (không nối mạng):
//       node scripts/khoi-phuc-tu-backup.mjs <file-backup> --xuat-sql <thư-mục>
//  2. Xem trước / nạp vào project mới (.env.khoiphuc trỏ project MỚI):
//       node --env-file=.env.khoiphuc scripts/khoi-phuc-tu-backup.mjs <file-backup> [--tep <thư-mục Tep dinh kem>]
//       … thêm --ghi để ghi thật, --quan-tri <email> để đặt mật khẩu đăng nhập đầu tiên (biến KHOIPHUC_MAT_KHAU)
//  3. Chỉ bù DÒNG BỊ XOÁ NHẦM (không sửa dòng đang có), chạy được cả trên app đang dùng:
//       node --env-file=.env.local scripts/khoi-phuc-tu-backup.mjs <file-backup> --bu-thieu bang1,bang2 [--ghi]
//
// CHỐT AN TOÀN: khôi phục toàn bộ xoá dữ liệu mẫu do sql/ gieo ở project đích, nên CẤM chạy vào project đang dùng thật
// và cấm khi project đích đã có khách hàng. File backup chứa dữ liệu khách thật: để ngoài repo, dùng xong xoá.
import fs from 'node:fs'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { createClient } from '@supabase/supabase-js'
import { khoaChinhTuSpec, khoaNgoaiTuSpec, thuTuNap, oKhac, tachTenTep, tenTepDrive } from '../lib/saoLuu.js'

const REF_THAT = 'ykorxlkgsmzskdybebzg'            // project Supabase của app.savitax.vn
const VIEWS = ['client_change_log_readable', 'client_credentials_readable', 'room_kpi', 'staff_kpi']
const SQL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'sql')
const ts = process.argv.slice(2)
const co = t => ts.includes(t)
const gt = t => { const i = ts.indexOf(t); return i >= 0 ? ts[i + 1] : null }
// Chờ một nhịp cho kết nối mạng đóng hẳn: thoát ngay thì Node trên Windows in dòng "Assertion failed" vô hại.
const thoat = async ma => { await new Promise(r => setTimeout(r, 300)); process.exit(ma) }
const dung = async loi => { console.error('⛔ ' + loi); await thoat(1) }

const file = ts[0]
if (!file || file.startsWith('--') || !fs.existsSync(file)) await dung('Thiếu file backup (backup-….json.gz hoặc .json)')
const tho = fs.readFileSync(file)
let b
try { b = JSON.parse((tho[0] === 0x1f && tho[1] === 0x8b ? gunzipSync(tho) : tho).toString('utf8')) } catch (e) { await dung('File backup hỏng, không đọc được: ' + e.message) }
if (!b?.tables?.clients) await dung('Không phải file backup của app (không có bảng clients)')
const bang = Object.keys(b.tables).filter(t => !VIEWS.includes(t))
const tong = bang.reduce((a, t) => a + b.tables[t].length, 0)
console.log('File backup chụp lúc', b.generated_at, '·', bang.length, 'bảng ·', tong, 'dòng ·', (b.auth_users || []).length, 'tài khoản ·', (b.tep || b.client_files || []).length, 'file đính kèm\n')

// ── 1. Xuất cấu trúc ────────────────────────────────────────────────────────────────────────────────────────────
if (co('--xuat-sql')) {
  const noi = gt('--xuat-sql'); if (!noi) await dung('Thiếu thư mục sau --xuat-sql')
  const DAU = ['00_bootstrap_core_tables.sql', 'client_credentials_view.sql', 'client_change_log_view.sql', 'fix_security_definer_views.sql']
  const SAU = fs.readdirSync(SQL).filter(f => /^\d\d_.*\.sql$/.test(f) && !DAU.includes(f) && f !== '05_grants.sql').sort()
  const nhay = s => "'" + String(s).replace(/'/g, "''") + "'"
  const vaiTro = 'insert into roles (id, label, is_system) values\n' + b.tables.roles.map(r => '  (' + [nhay(r.id), nhay(r.label), !!r.is_system].join(', ') + ')').join(',\n') + '\non conflict (id) do nothing;\n'
  const doc = f => '\n-- ═════ ' + f + '\n' + fs.readFileSync(path.join(SQL, f), 'utf8').trimEnd() + '\n'
  const phan = [DAU.map(doc).join('') + '\n-- ═════ vai trò (các file sau gán quyền cho vai trò có sẵn)\n' + vaiTro, SAU.slice(0, Math.ceil(SAU.length / 2)).map(doc).join(''), SAU.slice(Math.ceil(SAU.length / 2)).map(doc).join('') + doc('05_grants.sql')]
  fs.mkdirSync(noi, { recursive: true })
  phan.forEach((s, i) => fs.writeFileSync(path.join(noi, 'cau-truc-' + (i + 1) + '.sql'), s))
  // Bộ đếm tự tăng: nạp dòng có sẵn id thì bộ đếm vẫn ở 1 → dòng mới trùng id. Chạy SAU khi nạp xong.
  fs.writeFileSync(path.join(noi, 'sau-khi-nap.sql'), `do $$ declare r record; begin
  for r in select table_name t, column_name c from information_schema.columns
           where table_schema = 'public' and (column_default like 'nextval%' or is_identity = 'YES') loop
    execute format('select setval(pg_get_serial_sequence(%L, %L), greatest((select coalesce(max(%I), 0) from public.%I), 1))', 'public.' || r.t, r.c, r.c, r.t);
  end loop; end $$;
`)
  console.log('Đã xuất vào', noi, ': cau-truc-1.sql → cau-truc-3.sql (dán lần lượt), sau-khi-nap.sql (chạy cuối cùng)')
  await thoat(0)
}

// ── Kết nối project đích ────────────────────────────────────────────────────────────────────────────────────────
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) await dung('Thiếu NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY (dùng --env-file=.env.khoiphuc)')
const ghi = co('--ghi'), buThieu = co('--bu-thieu') ? String(gt('--bu-thieu') || '').split(',').filter(Boolean) : null
const laThat = url.includes(REF_THAT)
console.log('Project đích:', url, laThat ? '(APP ĐANG DÙNG)' : '', '·', ghi ? 'GHI THẬT' : 'xem trước, không ghi gì')
if (laThat && !buThieu) await dung('Project đích là app đang dùng — khôi phục toàn bộ bị cấm. Chỉ được --bu-thieu <bảng>.')
if (buThieu && (!buThieu.length || buThieu.some(t => !bang.includes(t)))) await dung('--bu-thieu cần tên bảng có trong backup. Các bảng: ' + bang.join(' '))

const sb = createClient(url, key, { auth: { persistSession: false } })
const r = await fetch(url + '/rest/v1/', { headers: { apikey: key, Authorization: 'Bearer ' + key } })
if (!r.ok) await dung('Không đọc được cấu trúc project đích: HTTP ' + r.status)
const defs = (await r.json()).definitions || {}
const khoa = khoaChinhTuSpec(defs)
const thieuBang = bang.filter(t => !defs[t])
const thieuCot = bang.filter(t => defs[t] && b.tables[t].length).map(t => [t, Object.keys(b.tables[t][0]).filter(c => !defs[t].properties[c])]).filter(x => x[1].length)
const thieuCoDong = thieuBang.filter(t => b.tables[t].length)
if (thieuBang.length) console.log('Bảng không có ở đích:', thieuBang.map(t => t + ' (' + b.tables[t].length + ' dòng)').join(', '))
if (thieuCot.length) console.log('Cột không có ở đích:', thieuCot.map(x => x[0] + ': ' + x[1].join(',')).join(' | '))

async function docHet(t, cot = '*') {
  const ra = []
  for (let tu = 0; ; tu += 1000) {
    let q = sb.from(t).select(cot); for (const c of khoa[t] || []) q = q.order(c)
    const { data, error } = await q.range(tu, tu + 999)
    if (error) throw new Error(t + ': ' + error.message)
    ra.push(...data); if (data.length < 1000) return ra
  }
}
const khoaDong = (t, d) => khoa[t].map(c => d[c]).join('|')

// Nạp theo lô; lô lỗi thì thử từng dòng, dòng nào còn vướng khoá ngoại thì để lượt sau.
async function nap(thuTu, dongCua) {
  let cho = thuTu.map(t => [t, dongCua(t)]).filter(x => x[1].length), xong = 0
  const loi = new Map()
  for (let luot = 0; luot < 5 && cho.length; luot++) {
    const sau = []; let tien = 0
    for (const [t, ds] of cho) {
      const bo = new Set((thieuCot.find(x => x[0] === t) || [, []])[1])
      const gon = ds.map(d => (bo.size ? Object.fromEntries(Object.entries(d).filter(([c]) => !bo.has(c))) : d))
      const con = []
      for (let i = 0; i < gon.length; i += 500) {
        const lo = gon.slice(i, i + 500)
        const { error } = await sb.from(t).insert(lo)
        if (!error) { tien += lo.length; continue }
        for (const d of lo) { const { error: e } = await sb.from(t).insert(d); if (e) { con.push(d); loi.set(t, e.message) } else { tien++; } }
      }
      if (con.length) sau.push([t, con]); else loi.delete(t)
    }
    xong += tien; cho = sau
    if (!tien) break
  }
  return { xong, hong: cho.map(([t, ds]) => [t, ds.length, loi.get(t)]) }
}

// ── 3. Bù dòng thiếu ────────────────────────────────────────────────────────────────────────────────────────────
if (buThieu) {
  const thieu = {}
  for (const t of buThieu) {
    if (!defs[t] || !khoa[t]?.length) await dung('Bảng ' + t + ' không có ở đích hoặc không có khoá chính')
    const dangCo = new Set((await docHet(t, khoa[t].join(','))).map(d => khoaDong(t, d)))
    thieu[t] = b.tables[t].filter(d => !dangCo.has(khoaDong(t, d)))
    console.log('  ' + t + ': backup', b.tables[t].length, '· đang có', dangCo.size, '· THIẾU', thieu[t].length)
  }
  console.log('⚠ Dòng thiếu có thể do người dùng CỐ Ý xoá sau lúc chụp backup — xem kỹ trước khi ghi.')
  if (!ghi) { console.log('\nXem trước xong. Thêm --ghi để bù.'); await thoat(0) }
  const kq = await nap(thuTuNap(buThieu, khoaNgoaiTuSpec(defs)), t => thieu[t])
  console.log('Đã bù', kq.xong, 'dòng'); for (const [t, n, e] of kq.hong) console.log('  KHÔNG bù được', t, n, 'dòng:', e)
  await thoat(kq.hong.length ? 1 : 0)
}

// ── 2. Khôi phục toàn bộ vào project mới ────────────────────────────────────────────────────────────────────────
for (const t of ['clients', 'service_fees', 'task_records']) {
  if (!defs[t]) await dung('Project đích chưa có bảng ' + t + ' — chạy các file cau-truc-*.sql trước')
  const { count, error } = await sb.from(t).select('*', { count: 'exact' }).range(0, 0)
  if (error) await dung(t + ': ' + error.message)
  if (count) await dung('Project đích đã có ' + count + ' dòng ở ' + t + ' — không phải project trắng. Dừng, không xoá gì.')
}
if (thieuCoDong.some(t => !t.startsWith('zalo_')) || thieuCot.length) await dung('Cấu trúc project đích chưa đủ (xem trên) — nạp vào là mất dữ liệu. Chạy đủ các file cau-truc-*.sql.')
const tepDir = gt('--tep')
const mucLuc = b.tep || (b.client_files || []).map(f => ({ bucket: 'client-files', ...f }))
if (tepDir) {
  const co1 = new Set(fs.readdirSync(tepDir)); const mat = mucLuc.filter(f => !co1.has(tenTepDrive(f.bucket, f.path)))
  console.log('File đính kèm: mục lục', mucLuc.length, '· có trên máy', mucLuc.length - mat.length, mat.length ? '· THIẾU ' + mat.length : '')
} else console.log('Không truyền --tep: file đính kèm sẽ không được tải lên')
if (!ghi) { console.log('\nXem trước xong, project đích nhận được bản backup này. Thêm --ghi để khôi phục.'); await thoat(0) }

// a) Tài khoản đăng nhập: GIỮ NGUYÊN id (staff.id = auth.users.id)
const qt = gt('--quan-tri'), mk = process.env.KHOIPHUC_MAT_KHAU
if (qt && !mk) await dung('Có --quan-tri thì phải đặt biến KHOIPHUC_MAT_KHAU')
if (qt && !(b.auth_users || []).some(u => u.email === qt)) await dung('Không có tài khoản ' + qt + ' trong backup')
let tk = 0
for (const u of b.auth_users || []) {
  const { data, error } = await sb.auth.admin.createUser({ id: u.id, email: u.email, email_confirm: true, password: u.email === qt ? mk : randomBytes(24).toString('base64url') })
  if (error && !/already|registered|exists/i.test(error.message)) await dung('Tạo tài khoản ' + u.email + ': ' + error.message)
  if (!error && data.user.id !== u.id) await dung('Supabase không giữ id tài khoản — dừng, vì nhân viên sẽ không khớp tài khoản')
  if (!error) tk++
}
console.log('Tài khoản đăng nhập: tạo', tk + '/' + (b.auth_users || []).length)

// b) Xoá dữ liệu mẫu sql/ đã gieo, bảng con trước
const fk = khoaNgoaiTuSpec(defs), thuTu = thuTuNap(bang.filter(t => defs[t]), fk)
for (let luot = 0, con = [...thuTu].reverse(); luot < 4 && con.length; luot++) {
  const sau = []
  for (const t of con) { const { error } = await sb.from(t).delete().not(khoa[t][0], 'is', null); if (error) sau.push(t) }
  con = sau
}
// c) Nạp
const kq = await nap(thuTu, t => b.tables[t])
console.log('Nạp', kq.xong, 'dòng'); for (const [t, n, e] of kq.hong) console.log('  KHÔNG nạp được', t, n, 'dòng:', e)

// d) File đính kèm
let tepOk = 0, tepLoi = 0
for (const k of b.kho_tep || [{ id: 'client-files', public: false }]) await sb.storage.createBucket(k.id, { public: !!k.public, fileSizeLimit: k.file_size_limit || undefined })
await sb.storage.createBucket('db-backups', { public: false })
if (tepDir) for (const ten of fs.readdirSync(tepDir)) {
  const f = tachTenTep(ten); if (!f) continue
  const { error } = await sb.storage.from(f.bucket).upload(f.path, fs.readFileSync(path.join(tepDir, ten)), { upsert: true })
  if (error) { tepLoi++; console.log('  file lỗi:', ten.slice(0, 60), error.message) } else tepOk++
}
console.log('File đính kèm: tải lên', tepOk, 'lỗi', tepLoi)

// e) Đọc lại, so từng ô
let soO = 0, khac = 0
for (const t of thuTu) {
  const dangCo = await docHet(t)
  if (dangCo.length !== b.tables[t].length) { khac++; console.log('  lệch số dòng', t, dangCo.length, '≠', b.tables[t].length) }
  const ix = new Map(dangCo.map(d => [khoaDong(t, d), d]))
  for (const d of b.tables[t]) { const g = ix.get(khoaDong(t, d)); if (!g) continue; soO += Object.keys(d).length; const x = oKhac(d, g); if (x.length) { khac += x.length; if (khac < 20) console.log('  khác', t, x.join(',')) } }
}
console.log('So', soO, 'ô, khác', khac)
console.log(khac || kq.hong.length ? '\n⛔ CHƯA HOÀN CHỈNH — xem các dòng trên' : '\n✅ DỮ LIỆU KHỚP HOÀN TOÀN. Còn lại: chạy sau-khi-nap.sql, đặt biến môi trường, nhân viên đặt lại mật khẩu (docs/khoi-phuc-du-lieu.md)')
await thoat(khac || kq.hong.length ? 1 : 0)

// node scripts/test-sao-luu.mjs — hàm thuần của backup / khôi phục (offline)
import { readFileSync } from 'node:fs'
import { ngayVNCua, laThuBay, tenBackup, ngayTrongTen, conGiuSupabase, conGiuDrive, tenTepDrive, tachTenTep, khoaChinhTuSpec, khoaNgoaiTuSpec, thuTuNap, oKhac } from '../lib/saoLuu.js'
let dat = 0, hong = 0
const kiem = (ten, co, mong) => { const ok = JSON.stringify(co) === JSON.stringify(mong); ok ? dat++ : (hong++, console.log('HỎNG', ten, '→', JSON.stringify(co), '≠', JSON.stringify(mong))) }

kiem('2h sáng thứ Bảy VN = 19h thứ Sáu UTC', ngayVNCua('2026-12-04T19:00:00Z'), '2026-12-05')
kiem('05/12/2026 là thứ Bảy', [laThuBay('2026-12-05'), laThuBay('2026-12-04'), laThuBay('2026-12-06')], [true, false, false])
kiem('tên file', [tenBackup('2026-12-05'), ngayTrongTen('backup-2026-12-05.json.gz'), ngayTrongTen('backup-2026-11-27.json'), ngayTrongTen('files')], ['backup-2026-12-05.json.gz', '2026-12-05', '2026-11-27', null])
const nay = '2026-12-31'
kiem('Supabase: 14 đêm', [conGiuSupabase('backup-2026-12-17.json.gz', nay), conGiuSupabase('backup-2026-12-16.json.gz', nay)], [true, false])
kiem('Supabase: thứ Bảy 8 tuần', [conGiuSupabase('backup-2026-11-07.json.gz', nay), conGiuSupabase('backup-2026-10-31.json.gz', nay)], [true, false])
kiem('Supabase: bản cũ hằng tuần .json', [conGiuSupabase('backup-2026-11-06.json', nay), conGiuSupabase('backup-2026-10-30.json', nay)], [true, false])
kiem('Supabase: không đụng file / thư mục lạ', [conGiuSupabase('files', nay), conGiuSupabase('ghi-chu.txt', nay)], [true, true])
kiem('Drive: 30 đêm + ngày 01', ['backup-2026-12-01.json.gz', 'backup-2026-11-30.json.gz', 'backup-2026-11-01.json.gz', 'backup-2024-12-01.json.gz', 'anh-de.txt'].map(t => conGiuDrive(t, nay)), [true, false, true, false, true])
kiem('tên file đính kèm đi - về', tachTenTep(tenTepDrive('client-files', 'a1-b2/c_d-e.pdf')), { bucket: 'client-files', path: 'a1-b2/c_d-e.pdf' })
kiem('file lạ trong thư mục đính kèm', tachTenTep('desktop.ini'), null)
const defs = { con: { properties: { id: { description: 'Note:\nThis is a Primary Key.<pk/>' }, cha_id: { description: "x<fk table='cha' column='id'/>" }, me: { description: "<fk table='con' column='id'/>" } } }, cha: { properties: { ma: { description: '<pk/>' }, nam: { description: '<pk/>' }, ten: {} } }, a: { properties: { id: { description: '<pk/>' }, b: { description: "<fk table='b' column='id'/>" } } }, b: { properties: { id: { description: '<pk/>' }, a: { description: "<fk table='a' column='id'/>" } } } }
kiem('khoá chính', khoaChinhTuSpec(defs).cha, ['ma', 'nam'])
kiem('khoá ngoại bỏ tự trỏ', [...khoaNgoaiTuSpec(defs).con], ['cha'])
kiem('thứ tự: cha trước con, vòng để cuối', thuTuNap(['a', 'con', 'b', 'cha'], khoaNgoaiTuSpec(defs)), ['cha', 'con', 'a', 'b'])
kiem('so ô: thứ tự khoá jsonb + múi giờ không tính khác', oKhac({ j: { a: 1, b: { c: 2, d: 3 } }, t: '2026-11-01T00:00:00+00:00', n: null }, { j: { b: { d: 3, c: 2 }, a: 1 }, t: '2026-11-01T07:00:00+07:00', n: null }), [])
kiem('so ô: khác thật', oKhac({ x: 1, y: '2026-11-01', z: [1, 2] }, { x: 2, y: '2026-11-02', z: [2, 1] }), ['x', 'y', 'z'])
// Danh sách bảng của route: không trùng, không lẫn view
const s = readFileSync(new URL('../app/api/cron/backup/route.js', import.meta.url), 'utf8')
const lay = t => { const i = s.indexOf('const ' + t + ' = ['); return [...s.slice(i, s.indexOf(']', i)).replace(/\/\/.*/g, '').matchAll(/'([a-z_]+)'/g)].map(x => x[1]) }
const T = lay('TABLES'), V = lay('VIEWS')
kiem('TABLES không trùng, không lẫn VIEWS', [T.length - new Set(T).size, T.filter(x => V.includes(x))], [0, []])
kiem('bảng dựng trong sql/ đều có trong TABLES', ['bao_cao_khach', 'sales_quote_items', 'luong_ctv_phieu', 'clients'].filter(t => !T.includes(t)), [])
console.log(hong ? hong + ' HỎNG, ' + dat + ' đạt' : 'Đạt cả ' + dat)
process.exit(hong ? 1 : 0)

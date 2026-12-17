// Đóng gói tiện ích Chrome để PHÁT CHO NHÂN VIÊN — bản 1.5 trở đi.
//   node scripts/dong-goi-tien-ich.mjs
//
// Chép chrome-extension/ sang dist-tien-ich/savitax-cau-noi-<phiên bản>/ và GỠ localhost khỏi danh sách trang được ra lệnh
// (báo cáo rà soát mã nguồn 15/12/2026, mục II.5): trên máy nhân viên, một chương trình bất kỳ mở cổng localhost không
// được phép điều khiển tiện ích. Thư mục chrome-extension/ trong mã nguồn vẫn giữ localhost để chạy thử trên máy dev.
// Trường `key` giữ nguyên → mã tiện ích không đổi, nhân viên chép đè thư mục cũ rồi bấm tải lại là xong.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const GOC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const NGUON = path.join(GOC, 'chrome-extension')
const manifest = JSON.parse(fs.readFileSync(path.join(NGUON, 'manifest.json'), 'utf8'))
const DICH = path.join(GOC, 'dist-tien-ich', `savitax-cau-noi-${manifest.version}`)

fs.rmSync(DICH, { recursive: true, force: true })
fs.mkdirSync(DICH, { recursive: true })
for (const ten of fs.readdirSync(NGUON)) {
  if (fs.statSync(path.join(NGUON, ten)).isFile()) fs.copyFileSync(path.join(NGUON, ten), path.join(DICH, ten))
}

const mien = manifest.externally_connectable.matches.filter(m => !/localhost|127\.0\.0\.1/.test(m))
if (!mien.length) { console.error('Không còn trang nào được ra lệnh — dừng.'); process.exit(1) }
manifest.externally_connectable.matches = mien
fs.writeFileSync(path.join(DICH, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')

console.log(`Đã đóng gói bản ${manifest.version} → ${path.relative(GOC, DICH)}`)
console.log('Trang được ra lệnh:', mien.join(', '))
console.log('File:', fs.readdirSync(DICH).join(', '))

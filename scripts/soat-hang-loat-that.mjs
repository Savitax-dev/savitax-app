// Kiểm tra hàng loạt trên thư mục THẬT của một nhân sự / phòng — CHỈ ĐỌC (fs.readdir / readFile), giống màn
// Soát xét → Kiểm tra hàng loạt. Danh sách công ty đọc thẳng từ Supabase (chỉ đọc).
//   node --env-file=.env.local scripts/soat-hang-loat-that.mjs "<thư mục nhân sự hoặc phòng>" [năm] [song song]
// KHÔNG in số tiền của khách — chỉ tên công ty, cách ghép, ô thiếu.
import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { quetCongTy } from '../lib/phanTich/thuMuc.js'
import { docToKhaiCuaNam, docBangKeCuaNam } from '../lib/phanTich/docHoSo.js'
import { docExcel } from '../lib/phanTich/doc/excel.js'
import { kiemKeNam } from '../lib/phanTich/kiemKe.js'
import { timThuMucCongTy, ghepCongTy, tenTrongBoBaoCao, tomTatKiemKe, chayGioiHan } from '../lib/phanTich/hangLoat.js'

const [goc, namS, songS] = process.argv.slice(2)
const nam = Number(namS) || new Date().getFullYear(), song = Number(songS) || 4
if (!goc || !fs.existsSync(goc)) { console.log('Thiếu hoặc sai đường dẫn thư mục'); process.exit(1) }
const tayFile = p => ({ name: path.basename(p), kind: 'file', getFile: async () => { const st = fs.statSync(p); return { size: st.size, lastModified: st.mtimeMs, text: async () => fs.readFileSync(p, 'utf8'), arrayBuffer: async () => fs.readFileSync(p) } } })
const tayThuMuc = p => ({ name: path.basename(p), kind: 'directory', async *entries() { for (const d of fs.readdirSync(p, { withFileTypes: true })) { if (d.name === 'desktop.ini') continue; const con = path.join(p, d.name); yield [d.name, d.isDirectory() ? tayThuMuc(con) : tayFile(con)] } } })

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const { data: kh } = await sb.from('clients').select('id, name, client_code, tax_code, report_type, is_hkd, contract_start').order('id').range(0, 999)
const dsCty = kh.map(c => ({ id: c.id, ten: c.name, maKH: c.client_code || '', mst: c.tax_code || '', kyKhai: c.report_type === 'monthly' ? 'thang' : 'quy', laHkd: !!c.is_hkd, batDau: c.contract_start }))

const t0 = Date.now()
const { congTy, boQua } = await timThuMucCongTy(tayThuMuc(goc))
console.log(`Tìm thấy ${congTy.length} thư mục công ty (${((Date.now() - t0) / 1000).toFixed(1)} s)`, boQua.length ? `· bỏ qua ${boQua.length}: ${boQua.map(b => b.ten + ' — ' + b.lyDo).join(' | ')}` : '')
const kq = []
await chayGioiHan(congTy, song, async (tm, i) => {
  const t1 = Date.now()
  try {
    const q = await quetCongTy(tm.tay)
    const qn = q.nam[nam]
    if (!qn) { kq[i] = { tm, loi: `không có thư mục năm ${nam}` }; return }
    const dt = await docToKhaiCuaNam(qn, {})
    const g = ghepCongTy({ tenThuMuc: tm.ten, mstTk: dt.toKhai.map(t => t.mst), tenKy: tenTrongBoBaoCao(qn) }, dsCty)
    const bk = await docBangKeCuaNam(qn, { docExcelBuf: async b => docExcel(b), mstCty: g.cty?.mst || dt.toKhai[0]?.mst || '' })
    const kyTk = dt.toKhai.find(t => t.loai === '01/GTGT')?.ky?.loai
    const kk = kiemKeNam(qn, dt.toKhai, { kyKhai: g.cty?.kyKhai || (kyTk === 'T' ? 'thang' : 'quy'), laHkd: g.cty?.laHkd, batDau: g.cty?.batDau, mstCty: g.cty?.mst, loiDoc: dt.loi.length + bk.loi.length, bangKe: bk.bangKe })
    kq[i] = { tm, g, tt: tomTatKiemKe(kk), mstKhac: kk.canhBao.filter(c => c.includes('không phải công ty này')), giay: (Date.now() - t1) / 1000 }
  } catch (e) { kq[i] = { tm, loi: e.message } }
  process.stdout.write('.')
})
console.log(`\nXong ${((Date.now() - t0) / 1000).toFixed(1)} s`)
for (const r of kq) {
  const ten = r.tm.duongDan.slice(1).join(' \ ')
  if (r.loi) { console.log(`✗ ${ten} — ${r.loi}`); continue }
  console.log(`${r.g.cty ? '✓' : '?'} ${ten} → ${r.g.cty ? r.g.cty.maKH + ' (' + r.g.cach + ')' : 'CHƯA GHÉP được (MST ' + (r.g.mst || '—') + ')'} · thiếu ${r.tt.soThieu} ô · ${r.giay.toFixed(1)} s${r.tt.soThieu ? ' · ' + r.tt.thieu.slice(0, 4).join('; ') : ''}`)
  for (const c of r.mstKhac || []) console.log('    ⚠ ' + c)
}

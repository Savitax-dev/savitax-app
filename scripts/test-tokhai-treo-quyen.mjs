// Chốt chặn Chrome treo khi hỏi quyền thư mục (lib/tokhaiLuuDia.js): hạn 15 giây, tự gỡ khi Chrome trả lời muộn, nút Thử lại báo các màn đọc lại. Chạy ~15 giây.
import { hoiQuyenThuMuc, quyenThuMucTreo, boCoTreo, ngheHetTreo, boThuMucCuChonLai } from '../lib/tokhaiLuuDia.js'

let traLoi
const tayCham = { name: 'CHAM', queryPermission: () => new Promise(ok => { traLoi = ok }) }
const tayNhanh = { name: 'NHANH', queryPermission: async () => 'granted' }
let soLanNghe = 0
const bo = ngheHetTreo(() => { soLanNghe++ })
const kiem = (ten, a, b) => console.log((a === b ? 'OK  ' : 'SAI ') + ten, a === b ? '' : `(ra ${a}, mong ${b})`)

kiem('Chrome nhanh → granted', await hoiQuyenThuMuc(tayNhanh, { mode: 'read' }), 'granted')
const t0 = Date.now()
const kq = await hoiQuyenThuMuc(tayCham, { mode: 'read' })
const giay = Math.round((Date.now() - t0) / 1000)
kiem('Chrome không trả lời → treo', kq, 'treo')
kiem('chờ đúng ~15 giây', giay >= 14 && giay <= 16, true)
kiem('cờ treo bật', quyenThuMucTreo(), true)
const t1 = Date.now()
kiem('lần hỏi sau → treo ngay', await hoiQuyenThuMuc(tayNhanh, { mode: 'read' }), 'treo')
kiem('không chờ thêm', Date.now() - t1 < 100, true)
traLoi('granted'); await new Promise(r => setTimeout(r, 10))
kiem('Chrome trả lời muộn → cờ tự gỡ', quyenThuMucTreo(), false)
kiem('màn đang mở được báo 1 lần', soLanNghe, 1)
kiem('hỏi lại chạy bình thường', await hoiQuyenThuMuc(tayNhanh, { mode: 'read' }), 'granted')
boCoTreo()
kiem('bấm Thử lại → báo màn đọc lại', soLanNghe, 2)
bo(); boCoTreo()
kiem('màn đã đóng thì không bị gọi', soLanNghe, 2)

// ── Một thư mục treo không khoá các công ty khác + "Bỏ thư mục cũ, chọn lại" (30/11/2026) ──
boCoTreo()
const chet = ten => ({ name: ten, queryPermission: () => new Promise(() => {}) })
const doi = async f => { const t = Date.now(); const kq = await f(); return [kq, Math.round((Date.now() - t) / 1000)] }
const [a, aa] = await Promise.all([hoiQuyenThuMuc(chet('A'), {}, { khoa: '1' }), hoiQuyenThuMuc(chet('A'), {}, { khoa: '1' })])
kiem('công ty 1 treo (hỏi 2 lần song song)', a + aa, 'treotreo')
kiem('→ KHÔNG khoá cả phiên', quyenThuMucTreo(), false)
kiem('công ty 2 vẫn đọc được', await hoiQuyenThuMuc(tayNhanh, {}, { khoa: '2' }), 'granted')
const [l, gl] = await doi(() => hoiQuyenThuMuc(tayNhanh, {}, { khoa: '1' }))
kiem('công ty 1 trả "treo" ngay, không chờ lại', l + gl, 'treo0')
const [c, gc] = await doi(() => hoiQuyenThuMuc(chet('C'), {}, { khoa: '3' }))
kiem('công ty 3 treo sau khi có công ty trả lời → vẫn chỉ treo riêng', c + quyenThuMucTreo(), 'treofalse')
const [d, gd] = await doi(() => hoiQuyenThuMuc(chet('D'), {}, { khoa: '4' }))
kiem('công ty 4 treo LIÊN TIẾP sau công ty 3 → chờ ngắn (6 giây), khoá cả phiên', [d, gd <= 7, quyenThuMucTreo()].join(), 'treo,true,true')
let nghe2 = 0; const bo2 = ngheHetTreo(() => { nghe2++ })
const [kqChon] = await doi(() => boThuMucCuChonLai('4', async id => ({ tay: 'moi-' + id })))
kiem('Bỏ thư mục cũ, chọn lại → trả thư mục mới, gỡ khoá, các màn đọc lại', [kqChon.tay, quyenThuMucTreo(), nghe2].join(), 'moi-4,false,1')
kiem('công ty vừa chọn lại đọc được ngay', await hoiQuyenThuMuc(tayNhanh, {}, { khoa: '4' }), 'granted')
const huy = await boThuMucCuChonLai('5', async () => { const e = new Error('huỷ'); e.name = 'AbortError'; throw e }).catch(e => e.name)
kiem('bấm Huỷ ở hộp chọn → báo AbortError cho màn gọi', huy, 'AbortError')
boCoTreo()
const sg = await Promise.all([hoiQuyenThuMuc(chet('X'), {}, { khoa: '11' }), hoiQuyenThuMuc(tayNhanh, {}, { khoa: '12' }), hoiQuyenThuMuc(chet('Y'), {}, { khoa: '13' })])
kiem('hỏi song song: 2 thư mục treo, 1 trả lời → không khoá cả phiên', sg.join() + quyenThuMucTreo(), 'treo,granted,treofalse')
bo2()
process.exit(0)

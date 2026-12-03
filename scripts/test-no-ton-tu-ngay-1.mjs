// Bộ kiểm luật chuyển nợ tồn (anh chốt 05/11/2026) — hàm thuần, không đụng dữ liệu:
//   · hết tháng (qua ngày 01 tháng sau) là chuyển nợ tồn — isPastRolloverDeadline
//   · vẫn ghi thu VÀO KỲ tới hết ngày 10 tháng sau — isPastEditDeadline / kyTrongHan
//   · gia hạn N tháng: cả hai mốc lùi N tháng; công ty quý: chỉ tháng cuối quý mới chuyển
// Chạy: node scripts/test-no-ton-tu-ngay-1.mjs
import { isPastRolloverDeadline, isPastEditDeadline } from '../lib/feeDue.js'
import { kyTrongHan } from '../lib/debtRollover.js'
import { proposePlan, parseMemo, buildIndex } from '../lib/bankMatch.js'

let loi = 0
const kiem = (ten, thuc, mong) => {
  const ok = thuc === mong
  if (!ok) loi++
  console.log((ok ? '  OK   ' : '  SAI  ') + ten + (ok ? '' : ' → ' + thuc + ' ≠ ' + mong))
}
const ngay = (s) => new Date(s)   // giờ máy chạy — cùng cách app tính

console.log('Kỳ T10/2026, công ty tháng, không gia hạn:')
kiem('31/10 23:00 chưa chuyển', isPastRolloverDeadline('monthly', 2026, 10, ngay('2026-10-31T23:00:00')), false)
kiem('01/11 00:01 đã chuyển', isPastRolloverDeadline('monthly', 2026, 10, ngay('2026-11-01T00:01:00')), true)
kiem('05/11 còn ghi vào kỳ', kyTrongHan(2026, 10, ngay('2026-11-05T09:00:00')), true)
kiem('10/11 23:00 còn ghi vào kỳ', kyTrongHan(2026, 10, ngay('2026-11-10T23:00:00')), true)
kiem('11/11 00:01 hết hạn ghi vào kỳ', kyTrongHan(2026, 10, ngay('2026-11-11T00:01:00')), false)
kiem('isPastEditDeadline 11/11', isPastEditDeadline(2026, 10, ngay('2026-11-11T00:01:00')), true)

console.log('Gia hạn 1 tháng:')
kiem('30/11 23:00 chưa chuyển', isPastRolloverDeadline('monthly', 2026, 10, ngay('2026-11-30T23:00:00'), 1), false)
kiem('01/12 00:01 đã chuyển', isPastRolloverDeadline('monthly', 2026, 10, ngay('2026-12-01T00:01:00'), 1), true)
kiem('10/12 còn ghi vào kỳ', kyTrongHan(2026, 10, ngay('2026-12-10T22:00:00'), 1), true)
kiem('11/12 hết hạn ghi vào kỳ', kyTrongHan(2026, 10, ngay('2026-12-11T00:01:00'), 1), false)

console.log('Qua năm (kỳ T12):')
kiem('01/01 đã chuyển', isPastRolloverDeadline('monthly', 2026, 12, ngay('2027-01-01T00:01:00')), true)
kiem('10/01 còn ghi vào kỳ T12', kyTrongHan(2026, 12, ngay('2027-01-10T20:00:00')), true)

console.log('Công ty quý:')
kiem('tháng giữa quý (T11) không bao giờ chuyển', isPastRolloverDeadline('quarterly', 2026, 11, ngay('2027-03-01T00:00:00')), false)
kiem('quý 4 (T12) chuyển từ 01/01', isPastRolloverDeadline('quarterly', 2026, 12, ngay('2027-01-01T00:01:00')), true)
kiem('quý 4 chưa chuyển 31/12', isPastRolloverDeadline('quarterly', 2026, 12, ngay('2026-12-31T22:00:00')), false)

// Đối soát NH (03/12/2026, ca Phan Tuấn Kiệt): tiền về 27/11 "T10.11" 3.240.000, phí tháng 1.620.000. T10 đã quá hạn (nợ tồn
// thật 1.620.000), T11 chuyển nợ tồn từ 01/12 nhưng còn ghi vào kỳ tới hết 10/12 → nợ tồn 1.620.000 + kỳ T11 1.620.000.
console.log('\nĐối soát NH — tiền trả nợ tồn + kỳ còn trong hạn:')
{
  const k = (y, m) => y * 12 + m
  const cty = { id: 'c1', name: 'CTY THU', client_code: 'PTK', tax_code: '', monthly_fee: 1620000, fee_period: 'monthly', gia_han_thu_thang: 0, other_debt: 1620000 }
  const ctx = (now, noTon = 1620000) => ({ client: { ...cty, other_debt: noTon }, ktPlans: [], ktChg: [], ktPaid: new Map(), ktPaidAt: new Map(),
    rolled: new Set(['ketoan:' + k(2026, 10), 'ketoan:' + k(2026, 11)]), hc: null, now })
  const memo = parseMemo('IB PTK TTPHI DICH VU T10.11 SAVITAX', buildIndex([cty]), '2026-11-27T12:50:53Z')
  const r = proposePlan(3240000, memo, ctx(ngay('2026-12-03T16:00:00')), { txTime: '2026-11-27T12:50:53Z' })
  kiem('đọc kỳ T10', memo.period.month, 10)
  kiem('tách nợ tồn 1.620.000 + T11 1.620.000', JSON.stringify(r.plan), JSON.stringify([{ kind: 'no_ton', amount: 1620000 }, { kind: 'ketoan', year: 2026, month: 11, amount: 1620000 }]))
  kiem('vẫn "Cần xem" (có nợ tồn)', r.status, 'review')
  // Tiền về THÁNG 9 thì không được ăn vào kỳ chưa tới lúc tiền về → vẫn xử lý tay
  const r9 = proposePlan(3240000, memo, ctx(ngay('2026-12-03T16:00:00')), { txTime: '2026-09-25T08:37:22Z' })
  kiem('tiền về trước kỳ sau → không tách', r9.plan, null)
  // Phần dư không khớp trọn phí kỳ sau → vẫn xử lý tay
  const rLe = proposePlan(3000000, memo, ctx(ngay('2026-12-03T16:00:00')), { txTime: '2026-11-27T12:50:53Z' })
  kiem('dư lẻ → không tách', rLe.plan, null)
  // Sau 10/12 T11 hết hạn ghi vào kỳ → cả 3.240.000 là nợ tồn thật
  const rSau = proposePlan(3240000, memo, ctx(ngay('2026-12-11T09:00:00'), 3240000), { txTime: '2026-11-27T12:50:53Z' })
  kiem('sau 10/12: cả khoản vào nợ tồn', JSON.stringify(rSau.plan), JSON.stringify([{ kind: 'no_ton', amount: 3240000 }]))
}

console.log(loi ? '\n' + loi + ' CHỖ SAI' : '\nTẤT CẢ ĐẠT')
process.exitCode = loi ? 1 : 0

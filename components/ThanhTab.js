'use client'
// Thanh tab dùng chung giữa các màn con của một phân hệ (Tờ khai, Soát xét báo cáo, Rủi ro thuế…).
// Các tab CHIA ĐỀU trong một khung, cùng cao / cỡ chữ / đệm, mỗi tab một biểu tượng — anh chỉ 01/11/2026: tab to nhỏ
// không đều nhìn giãn nở (feedback giao diện: "tab chia đều 1 khung"). Trang dùng thanh này nên dàn đầy màn hình
// (khung `p-4 md:p-6 w-full`, KHÔNG max-w … mx-auto) để chuyển tab khung không nhảy.
//   muc: [{ key, href, icon, nhan, mo (chú thích khi rê chuột), dangMo }]
import Link from 'next/link'

// 8–9 tab (Tờ khai từ 17/12/2026 có 9): màn rộng xếp MỘT hàng (anh yêu cầu "cân đối lại trên 1 dòng"), màn vừa chia 2 hàng đều
// (4 + 4 / 5 + 4) thay vì 6 + 3 lệch.
const COT = {
  3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6', 7: 'lg:grid-cols-7',
  8: 'lg:grid-cols-4 xl:grid-cols-8', 9: 'lg:grid-cols-5 xl:grid-cols-9',
}

// onChon(key) có → nút đổi tab TẠI CHỖ (trang giữ tab bằng state, vd Báo cáo KPI); không có → liên kết href.
export default function ThanhTab({ muc, onChon }) {
  return (
    <div className={'grid grid-cols-2 sm:grid-cols-3 gap-1 p-1 mb-4 rounded-2xl border border-gray-200 bg-white shadow-sm ' + (COT[muc.length] || 'lg:grid-cols-6')}>
      {muc.map(m => {
        const lop = 'flex items-center justify-center gap-1.5 h-10 rounded-xl font-semibold whitespace-nowrap transition-colors '
          + (muc.length >= 8 ? 'px-1 text-[13px] ' : 'px-2 text-sm ') + (m.dangMo
          ? 'bg-[#8B1A1A] text-white shadow-sm'
          : 'text-gray-600 hover:bg-red-50 hover:text-[#8B1A1A]')
        const noiDung = <><span className="text-base leading-none">{m.icon}</span><span className="truncate min-w-0">{m.nhan}</span></>
        return onChon
          ? <button key={m.key} type="button" onClick={() => onChon(m.key)} title={m.mo} className={lop}>{noiDung}</button>
          : <Link key={m.key || m.href} href={m.href} title={m.mo} className={lop}>{noiDung}</Link>
      })}
    </div>
  )
}

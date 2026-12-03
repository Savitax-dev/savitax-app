// Ảnh "Thông báo cung cấp chứng từ" 1080×1350 cho trang /nhac-chung-tu — dựng bằng HTML rồi chụp bằng html2canvas.
// Chép theo bản Savitax đang gửi khách (ảnh Kiều Tiên 26/11/2026), viết gọn lại. Phông: biến --font-thong-bao (app/nhac-chung-tu/layout.js).
import { thangChecklist } from '@/lib/nhacChungTu'

export const RONG = 1080, CAO = 1350

const MUC = [
  ['Toàn bộ hóa đơn mua vào, bán ra', 'Đã cung cấp kết nối hóa đơn điện tử: chỉ cần xác nhận bảng kê mua vào / bán ra Savitax gửi.'],
  ['Sao kê tất cả tài khoản ngân hàng (file Excel)', 'Đã cung cấp thông tin đăng nhập ngân hàng: không cần gửi.'],
  ['Bảng lương nhân viên (nếu có), thông báo kết quả đóng BHXH', 'Đã cung cấp thông tin đăng nhập: không cần gửi.'],
  ['Giấy tờ khác (nếu có)', 'Hợp đồng, dự toán, nghiệm thu, quyết toán công trình, định mức nguyên vật liệu…'],
  ['Bộ hồ sơ khai hải quan (nếu có)', 'Tờ khai và chứng từ đi kèm.'],
  ['Giấy nộp tiền BHXH, giấy nộp tiền thuế', 'Nộp bằng tài khoản ngân hàng công ty: không cần gửi.'],
]

// Số trong vòng tròn vẽ bằng ảnh SVG: html2canvas đặt chữ trong ô tròn lệch xuống so với trình duyệt (cùng cách ảnh Báo cáo KH).
const soTron = n => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="46" height="46" viewBox="0 0 46 46"><circle cx="23" cy="23" r="23" fill="#8b1a1a"/>' +
  '<text x="23" y="24" text-anchor="middle" dominant-baseline="central" font-family="Arial, sans-serif" font-weight="700" font-size="23" fill="#fff">' + n + '</text></svg>')

// Bố cục (anh góp ý 03/12/2026 "chưa cân đối giữa ô, hàng"): khung dọc cố định — đầu 330, khung trắng giãn hết phần giữa với
// 6 hàng CAO BẰNG NHAU, hai ô dưới cùng chiều cao + cùng cỡ chữ, chân 118 — không còn khoảng trống thừa. Logo: ảnh logo-savitax-ngan
// (đã cắt viền trong suốt → logo-savitax-ngan-cat.png), không tự ghép biểu tượng + chữ nữa.
export default function AnhThongBao({ ky, kyKhai }) {
  const ck = thangChecklist(ky.nam, ky.thang)
  const han = `${'10'}/${String(ck.thang).padStart(2, '0')}/${ck.nam}`
  const kyBC = kyKhai === 'thang' ? `tháng ${ky.thang}/${ky.nam}` : `Quý ${Math.ceil(ky.thang / 3)}/${ky.nam}`
  const F = 'var(--font-thong-bao), "Be Vietnam Pro", Arial, sans-serif'
  const o = { flex: 1, height: 116, boxSizing: 'border-box', borderRadius: 20, padding: '0 26px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }
  return (
    <div style={{ width: RONG, height: CAO, position: 'relative', overflow: 'hidden', background: '#f7f1e7', color: '#2b1d1d', fontFamily: F, display: 'flex', flexDirection: 'column' }}>
      <div style={{ height: 330, flex: '0 0 330px', boxSizing: 'border-box', background: 'linear-gradient(135deg,#a10d0d 0%,#7a0d0d 55%,#4d0909 100%)', position: 'relative', padding: '40px 56px 0', color: '#fff', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', right: -120, top: -140, width: 460, height: 460, borderRadius: '50%', border: '60px solid rgba(227,189,102,.13)' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 396, height: 120, boxSizing: 'border-box', background: '#fff', borderRadius: 18, position: 'relative' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-savitax-ngan-cat.png" alt="SAVITAX" width={338} height={102} style={{ width: 338, height: 102, display: 'block' }} />
        </div>
        <div style={{ marginTop: 24, position: 'relative' }}>
          <div style={{ fontSize: 22, letterSpacing: '.32em', color: '#f3dfae', fontWeight: 600 }}>THÔNG BÁO</div>
          <div style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.1 }}>CUNG CẤP CHỨNG TỪ</div>
        </div>
        <div style={{ position: 'absolute', right: 56, top: 40, height: 120, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-end' }}>
          <div style={{ background: '#e3bd66', color: '#4d0909', fontWeight: 800, fontSize: 28, height: 54, lineHeight: '54px', padding: '0 26px', borderRadius: 27 }}>Tháng {ky.thang}/{ky.nam}</div>
          <div style={{ marginTop: 12, fontSize: 21, color: '#f3dfae', fontWeight: 500 }}>Báo cáo thuế {kyBC}</div>
        </div>
      </div>
      <div style={{ flex: 1, margin: '-34px 40px 0', background: '#fff', borderRadius: 26, border: '1px solid #ead9c0', padding: '30px 40px 14px', position: 'relative', display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontSize: 30, fontWeight: 700, color: '#8b1a1a' }}>Kính gửi Quý khách hàng,</div>
        <div style={{ marginTop: 8, fontSize: 23, lineHeight: 1.5, color: '#3d2b2b' }}>
          Chuẩn bị đến kỳ <b style={{ color: '#8b1a1a' }}>Báo cáo thuế {kyBC}</b>, Quý khách vui lòng tổng hợp các chứng từ <b style={{ color: '#8b1a1a' }}>tháng {ky.thang}/{ky.nam}</b> dưới đây gửi Savitax để làm căn cứ lập báo cáo:
        </div>
        <div style={{ flex: 1, marginTop: 10, display: 'flex', flexDirection: 'column' }}>
          {MUC.map(([t, g], i) => (
            <div key={i} style={{ flex: 1, display: 'flex', alignItems: 'center', borderTop: i ? '1px dashed #ead9c0' : 0 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={soTron(i + 1)} alt="" width={46} height={46} style={{ width: 46, height: 46, flex: '0 0 46px', display: 'block', marginRight: 18 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.3 }}>{t}</div>
                <div style={{ marginTop: 3, fontSize: 19, lineHeight: 1.4, color: '#7a6a63', fontStyle: 'italic' }}>{g}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ flex: '0 0 116px', margin: '24px 40px', display: 'flex', gap: 20 }}>
        <div style={{ ...o, background: '#8b1a1a', color: '#fff' }}>
          <div style={{ fontSize: 19, color: '#f3dfae', fontWeight: 500 }}>Hạn gửi chậm nhất</div>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 6 }}>Ngày {han}</div>
        </div>
        <div style={{ ...o, background: '#fff3d6', border: '2px solid #e3bd66', color: '#5a3a12' }}>
          <div style={{ fontSize: 19, color: '#8a6a3a', fontWeight: 500 }}>Không phát sinh chứng từ?</div>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 6 }}>Phản hồi “Không phát sinh”</div>
        </div>
      </div>
      <div style={{ flex: '0 0 118px', height: 118, boxSizing: 'border-box', background: '#4d0909', color: '#f3dfae', textAlign: 'center', paddingTop: 22, fontSize: 21, lineHeight: 1.55 }}>
        Gửi chứng từ qua <b style={{ color: '#fff' }}>link Google Drive</b> Savitax đã chia sẻ · Góp ý: <b style={{ color: '#fff' }}>0989.666.253 – 0916.084.266</b><br />
        Cảm ơn Quý khách đã tin dùng dịch vụ của Savitax!
      </div>
    </div>
  )
}

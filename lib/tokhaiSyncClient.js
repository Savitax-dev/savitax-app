'use client'
// Điều khiển một lượt đồng bộ ở phía trình duyệt — Phân hệ Tờ khai.
//
// Máy chủ dựng sẵn từng yêu cầu HTTP, hàm này nhờ tiện ích Chrome gọi hộ rồi mang phản hồi về.
// Tách ra đây để dùng chung cho cả đồng bộ MỘT công ty lẫn đồng bộ THEO LÔ — hai màn hình khác
// nhau nhưng luồng bên dưới phải giống hệt, nếu không sẽ lệch nhau lúc sửa.
//
// Bên gọi cung cấp:
//   onCaptcha({ anhCaptcha, nhan })  → trả về Promise<string> mã người gõ, hoặc null nếu bỏ qua
//   onTienDo(chu)                    → báo tiến độ để hiện lên màn hình
import { goiCong, moPhien, dongPhien } from './portalBridge'

const API = '/api/admin/tokhai/sync-ext'

const goiMayChu = body => fetch(API, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
}).then(r => r.json())

// Đoạn TRA NỢ THUẾ (các bước 'no_…', lib/noThueBuoc.js) chạy MỖI LÚC MỘT CÔNG TY trên cả trang: cổng thuế điện tử
// cũ đã từng trả số của công ty khác khi nhiều công ty tra cùng lúc. Phần đồng bộ tờ khai vẫn song song như cũ.
// Chờ bằng Promise nối đuôi (không đếm vòng, không hẹn giờ) nên tab bị ẩn cũng không sai thứ tự.
// Khoá dùng Web Locks của trình duyệt nên chung cho MỌI tab của app (Tự đồng bộ ở tab này, Nợ thuế ở tab kia vẫn chờ
// nhau); tab bị đóng giữa chừng thì trình duyệt tự nhả. Trình duyệt không có Web Locks → hàng đợi trong một tab.
// Trả Promise<hàm nhả> — gọi hàm nhả khi ra khỏi đoạn tra nợ (gọi hai lần vô hại).
let duoiHangNo = Promise.resolve()
export function xepHangNo() {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return new Promise(coKhoa => {
      navigator.locks.request('savitax-cong-thue-dien-tu-cu', () => new Promise(nha => coKhoa(nha)))
    })
  }
  let nha
  const truoc = duoiHangNo
  duoiHangNo = new Promise(r => { nha = r })
  return truoc.then(() => nha)
}

// chiTraNo: lượt CHỈ TRA NỢ THUẾ — đăng nhập (1 mã) → tra nợ → đăng xuất (xem sync-ext).
export async function chayDongBo({ clientId, tuNgay, denNgay, chiTraNo = false, onCaptcha, onTienDo }) {
  // Mỗi công ty MỘT phiên ảo riêng trong tiện ích (bản 1.1 trở lên): tiện ích tráo cookie trước
  // mỗi lượt gọi, nhờ vậy nhiều công ty sống song song mà không đá nhau ra khỏi cổng.
  //
  // Trước 01/10/2026 chỗ này gọi `donPhienCu()` — xoá sạch cookie — nên BẮT BUỘC chạy tuần tự:
  // nhân viên gõ xong mã công ty này phải ngồi chờ nó chạy hết mới tới công ty sau. Màn hình Tải
  // file đã bỏ cách đó từ 29/09.
  //
  // ⚠ Song song KHÔNG làm nhanh hơn: tiện ích vẫn giữ một hàng đợi chung, sàn 2,2 giây mỗi lượt
  // gọi cổng. Cái lợi là NGƯỜI gõ mã liên tục, không phải ngồi canh.
  const phien = 'dongbo-' + clientId + '-' + Date.now().toString(36)
  await moPhien(phien)

  let nhaNo = null
  const ketThuc = async kq => { if (nhaNo) { nhaNo(); nhaNo = null } await dongPhien(phien); return kq }

  // Lỗi bất ngờ giữa đoạn tra nợ (mất mạng, tiện ích tắt) cũng phải nhả hàng đợi, không thì cả trang kẹt.
  try {
    const kd = await goiMayChu({ clientId, tuNgay, denNgay, ...(chiTraNo ? { chiTraNo: true } : {}) })
    if (kd.error) return await ketThuc({ ket_qua: 'loi', moTa: kd.error })

    let buoc = kd
    const maPhien = kd.maPhien

    for (let vong = 0; vong < 500; vong++) {
      if (buoc.error) return await ketThuc({ ket_qua: 'loi', moTa: buoc.error })

      if (buoc.viec === 'xong') return await ketThuc({ ket_qua: 'xong', ...buoc })
      if (buoc.viec === 'loi') return await ketThuc({ ket_qua: 'loi', moTa: buoc.moTa })

      if (buoc.viec === 'go_captcha') {
        const ma = await onCaptcha({ anhCaptcha: buoc.anhCaptcha, nhan: buoc.nhan })
        if (!ma) {
          // Báo máy chủ đóng lượt ngay, nếu không công ty này bị khoá "đang chạy" cho tới khi
          // hết giờ, lần sau bấm lại là báo lỗi.
          await goiMayChu({ maPhien, huy: true })
          return await ketThuc({ ket_qua: 'bo_qua', moTa: 'Người dùng bỏ qua công ty này' })
        }
        buoc = await goiMayChu({ maPhien, captcha: ma })
        continue
      }

      // viec === 'goi'
      // Vào đoạn tra nợ thì xếp hàng; ra khỏi đoạn đó (sang đăng xuất) thì nhả cho công ty kế.
      const laNo = String(buoc.buoc || '').startsWith('no_')
      if (laNo && !nhaNo) {
        if (onTienDo) onTienDo('Chờ tới lượt tra nợ thuế')
        nhaNo = await xepHangNo()
      } else if (!laNo && nhaNo) { nhaNo(); nhaNo = null }
      if (buoc.tienDo && onTienDo) onTienDo(buoc.tienDo)

      // Nhịp nghỉ giao cho HÀNG ĐỢI của tiện ích chứ không `setTimeout` ở đây: chờ tại chỗ thì mỗi
      // công ty tự đếm giờ riêng, mở 3 công ty là cổng nhận 3 lượt sát nhau.
      const phanHoi = await goiCong(buoc.yeuCau, { phien, nhip: buoc.nghi || 0 })
      buoc = await goiMayChu({ maPhien, phanHoi })
    }

    return await ketThuc({ ket_qua: 'loi', moTa: 'Chạy quá nhiều vòng, đã dừng để an toàn' })
  } finally {
    if (nhaNo) { nhaNo(); nhaNo = null }
  }
}

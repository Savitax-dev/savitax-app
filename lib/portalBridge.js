'use client'
// Cầu nối phía trình duyệt: web app ↔ tiện ích Chrome "Savitax — Cầu nối cổng thuế".
//
// Máy chủ dựng sẵn yêu cầu HTTP (URL, tham số, cả phần thân), trang web chỉ chuyển cho tiện ích
// gọi hộ rồi mang phản hồi nguyên văn về cho máy chủ đọc. Trang web KHÔNG tự đọc hiểu gì.
//
// Mã tiện ích sinh ra khi cài; anh lấy ở chrome://extensions rồi đặt vào biến môi trường
// NEXT_PUBLIC_TOKHAI_EXT_ID. Chưa đặt thì hàm dò qua danh sách mã đã biết.

const MA_TIEN_ICH = process.env.NEXT_PUBLIC_TOKHAI_EXT_ID || ''

function coChrome() {
  return typeof chrome !== 'undefined' && chrome?.runtime?.sendMessage
}

function guiTin(maTienIch, tin) {
  return new Promise(giaiQuyet => {
    try {
      chrome.runtime.sendMessage(maTienIch, tin, kq => {
        // Không cài tiện ích thì Chrome đặt lastError và gọi lại với kq = undefined.
        if (chrome.runtime.lastError || !kq) {
          giaiQuyet({ ok: false, loi: chrome.runtime.lastError?.message || 'Tiện ích không phản hồi' })
          return
        }
        giaiQuyet(kq)
      })
    } catch (e) {
      giaiQuyet({ ok: false, loi: String(e.message || e) })
    }
  })
}

// Có tiện ích không, bản mấy.
export async function kiemTraTienIch() {
  if (!coChrome()) {
    return { co: false, loi: 'Trình duyệt không phải Chrome/Edge, hoặc chưa bật tiện ích' }
  }
  if (!MA_TIEN_ICH) {
    return { co: false, loi: 'Chưa cấu hình NEXT_PUBLIC_TOKHAI_EXT_ID' }
  }
  const kq = await guiTin(MA_TIEN_ICH, { viec: 'ping' })
  // `coPhienAo` có từ bản 1.1 — bản cũ hơn chỉ chạy được MỘT công ty một lúc.
  // `traNnt` có từ bản 1.3 (tra tracuunnt.gdt.gov.vn — Rủi ro thuế → Tra cứu NCC). Chép thêm trường mới vào đây, không thì
  // trang không bao giờ thấy (20/11/2026: tiện ích 1.3.0 rồi mà nút "Tra chính xác" vẫn báo cần 1.3).
  return kq.ok
    // `coLich` có từ bản 1.5 — bản cũ hơn không biết hẹn giờ nhắc Tự đồng bộ (vẫn chạy, chỉ không có thông báo Chrome).
    ? { co: true, phienBan: kq.phienBan, coPhienAo: !!kq.coPhienAo, theoChuyenHuong: !!kq.theoChuyenHuong, traNnt: !!kq.traNnt, coLich: !!kq.coLich }
    : { co: false, loi: kq.loi }
}

// Xóa cookie cổng thuế trước mỗi lượt: cổng khóa mỗi tài khoản vào một phiên, dính phiên cũ của
// công ty khác là bị đá ra giữa chừng. Dùng cho các màn hình chạy một phiên như cũ.
export async function donPhienCu() {
  if (!MA_TIEN_ICH) return { ok: false }
  return guiTin(MA_TIEN_ICH, { viec: 'xoaCookie' })
}

// ── Phiên ảo (tiện ích từ bản 1.1) ──────────────────────────────────────────
//
// Mỗi công ty một mã phiên riêng; tiện ích tự tráo cookie trước mỗi lượt gọi nên nhiều công ty
// sống song song được. Nhờ vậy nhân viên gõ mã cho công ty kế tiếp NGAY TRONG LÚC công ty này
// đang tải file, thay vì ngồi chờ từng công ty một.

export async function moPhien(phien) {
  if (!MA_TIEN_ICH) return { ok: false, loi: 'Chưa cấu hình mã tiện ích' }
  return guiTin(MA_TIEN_ICH, { viec: 'moPhien', phien })
}

export async function dongPhien(phien) {
  if (!MA_TIEN_ICH) return { ok: false }
  return guiTin(MA_TIEN_ICH, { viec: 'dongPhien', phien })
}

// Nhờ tiện ích gọi một yêu cầu tới cổng thuế.
//   phien — mã phiên ảo; bỏ trống thì dùng cookie chung của trình duyệt như trước.
//   nhip  — xin giãn thêm bao nhiêu mili-giây trước khi gọi. Tiện ích có nhịp sàn riêng, xin
//           nhanh hơn cũng không được — chốt chặn để chạy nhiều công ty không làm cổng nhận
//           gấp đôi số lượt gọi.
export async function goiCong(yeuCau, { phien = null, nhip = 0 } = {}) {
  if (!MA_TIEN_ICH) return { ok: false, loi: 'Chưa cấu hình mã tiện ích' }
  return guiTin(MA_TIEN_ICH, { viec: 'goiCong', yeuCau, phien, nhip })
}

// Gửi lịch Tự đồng bộ cho tiện ích (bản 1.5) để nó tự hẹn giờ nhắc — kể cả khi không mở trang app nào.
// Gọi mỗi lần mở app là đủ: tiện ích nhớ lịch vào bộ nhớ của nó. Tiện ích cũ hơn trả lỗi "Không hiểu yêu cầu" — bỏ qua.
export async function datLichTienIch(lich) {
  if (!coChrome() || !MA_TIEN_ICH) return { ok: false }
  try { return await guiTin(MA_TIEN_ICH, { viec: 'datLich', lich }) } catch { return { ok: false } }
}

// Cầu nối giữa app.savitax.vn và cổng thuế — Phân hệ Tờ khai.
//
// VÌ SAO CẦN: cổng dichvucong.gdt.gov.vn chặn máy chủ nước ngoài (đo thật 21/09/2026 — Vercel ở
// Singapore bị nuốt gói tin). Máy nhân viên ở Việt Nam thì vào bình thường, nên tiện ích này gọi
// hộ máy chủ, rồi trả nguyên văn phản hồi về.
//
// TIỆN ÍCH KHÔNG BIẾT GÌ VỀ NGHIỆP VỤ THUẾ. Nó chỉ chuyển tiếp đúng một yêu cầu HTTP mà máy chủ
// đã dựng sẵn. Mọi việc đọc bảng, khớp danh mục, tính đúng hạn đều nằm trong web app — nhờ vậy
// sửa nghiệp vụ chỉ cần deploy app, không phải đi cài lại tiện ích trên từng máy.
//
// BẢN 1.1: thêm PHIÊN ẢO. Yêu cầu nào kèm `phien` thì tiện ích nạp đúng bộ cookie của phiên đó
// trước khi gọi, gọi xong cất lại. Nhờ vậy nhiều công ty sống song song trên cùng một trình duyệt,
// và nhân viên gõ được mã cho công ty kế tiếp NGAY TRONG LÚC công ty này đang tải file, thay vì
// ngồi chờ từng công ty một. Xem chrome-extension/phien.js.
//
// BẢN 1.2: yêu cầu có `theoChuyenHuong: true` thì đi theo chuyển hướng (bước SSO sang eTax của giấy nộp tiền)
// và trả kèm `urlCuoi`. Trang đích vẫn phải thuộc 2 tên miền thuế. Mọi yêu cầu khác giữ redirect manual như cũ.
// Cookie phiên cổng chỉ nằm trong bộ nhớ (chrome.storage.session), không ghi ra đĩa.
//
// BẢN 1.3 (19/11/2026): thêm tracuunnt.gdt.gov.vn — trang tra cứu thông tin người nộp thuế của Cục Thuế. App gửi yêu cầu mở
// trang / lấy ảnh mã xác nhận / gửi form (MST + mã NHÂN VIÊN TỰ GÕ); tiện ích không đọc mã, không tự tra hàng loạt.
//
// BẢN 1.5 (17/12/2026):
//   · DANH SÁCH THAO TÁC (duocGoi.js — báo cáo rà soát mã nguồn 15/12/2026, mục II.5): không còn "miền thuế nào cũng gọi",
//     chỉ đúng các địa chỉ + phương thức app đang dùng. Trang được ra lệnh lấy từ manifest; bản phát hành không có localhost.
//   · NHẮC GIỜ TỰ ĐỒNG BỘ (lich.js, docs/spec/tu-dong-bo.md): app gửi lịch xuống (lệnh 'datLich'), tới giờ tiện ích hiện
//     thông báo, bấm vào là mở trang Tự đồng bộ. CHỈ NHẮC — không bao giờ tự gọi cổng khi không có người ngồi máy.
//   (Số 1.4 đã dùng cho bản thử Hóa đơn điện tử trên demo, đang gác — nên bản này là 1.5.)

import {
  docCookieCong, xoaCookieCong, datCookieCong, khoPhien, taoHangDoi,
} from './phien.js'
import { duocGoi, thuocMienThue, nguonDuocPhep } from './duocGoi.js'
import { chuanHoaLich, lanNhacKeTiep } from './lich.js'

// Chỉ cho gọi đúng các thao tác trong duocGoi.js. Thiếu chặn này thì bất kỳ trang nào trên app.savitax.vn (kể cả trang
// bị chèn mã độc) cũng mượn được phiên cổng thuế của khách để gọi chức năng tuỳ ý bằng máy của nhân viên.
const NGUON = chrome.runtime.getManifest().externally_connectable?.matches || []

const kho = khoPhien(chrome.storage.session)
// MỘT hàng đợi cho cả tiện ích: mỗi lúc đúng một lượt gọi cổng, và giữ khoảng cách giữa các lượt.
const xepHang = taoHangDoi()

async function goiMotLuot(req, phien) {
  // Phiên ảo: dọn cookie đang có rồi nạp cookie của đúng phiên này.
  if (phien) {
    await xoaCookieCong(chrome.cookies)
    await datCookieCong(chrome.cookies, await kho.doc(phien))
  }

  const kiemSoat = new AbortController()
  const henGio = setTimeout(() => kiemSoat.abort(), Math.min(req.hanGio || 25000, 60000))

  try {
    const res = await fetch(req.url, {
      method: req.method || 'GET',
      headers: req.headers || {},
      body: req.body ?? undefined,
      credentials: 'include',      // cookie phiên cổng do trình duyệt giữ
      // Mặc định KHÔNG đi theo chuyển hướng. Bản 1.2: yêu cầu nào ghi rõ theoChuyenHuong thì mới đi theo
      // (bước SSO sang eTax trả 302 liên tiếp, chế độ manual chỉ thấy status 0 và không biết địa chỉ đích).
      redirect: req.theoChuyenHuong ? 'follow' : 'manual',
      signal: kiemSoat.signal,
    })

    // Đi theo chuyển hướng mà dừng ở tên miền khác → không trả nội dung về
    if (req.theoChuyenHuong && res.url && !thuocMienThue(res.url)) {
      return { ok: false, loi: 'Cổng chuyển hướng ra ngoài tên miền thuế: ' + res.url.split('?')[0] }
    }

    const kieu = res.headers.get('content-type') || ''
    // Ảnh captcha và file tải về phải giữ nguyên dạng nhị phân → mã hóa base64 để đi qua tin nhắn.
    const laNhiPhan = /image|pdf|zip|octet-stream/i.test(kieu)

    let noiDung
    if (laNhiPhan) {
      const buf = new Uint8Array(await res.arrayBuffer())
      let chuoi = ''
      for (let i = 0; i < buf.length; i += 8192) {
        chuoi += String.fromCharCode.apply(null, buf.subarray(i, i + 8192))
      }
      noiDung = btoa(chuoi)
    } else {
      noiDung = await res.text()
    }

    return { ok: true, status: res.status, kieu, laNhiPhan, noiDung, urlCuoi: res.url || req.url }
  } catch (e) {
    return { ok: false, loi: e.name === 'AbortError' ? 'Cổng thuế không phản hồi kịp' : String(e.message || e) }
  } finally {
    clearTimeout(henGio)
    // Cất cookie SAU MỌI TRƯỜNG HỢP, kể cả khi gọi lỗi: cổng có thể đã đổi mã phiên trước khi hỏng,
    // mất bước này là phiên đó coi như chết.
    if (phien) {
      try { await kho.ghi(phien, await docCookieCong(chrome.cookies)) } catch { /* bỏ qua */ }
    }
  }
}

function goiCong(tin) {
  const req = tin?.yeuCau
  const xet = duocGoi(req)
  if (!xet.ok) return Promise.resolve({ ok: false, loi: xet.lyDo })
  return xepHang(() => goiMotLuot(req, tin.phien || null), tin.nhip)
}

// Xoá sạch cookie cổng đang có trên trình duyệt. Giữ lại cho các màn hình chạy một phiên như cũ.
async function donCookie() {
  const daXoa = await xepHang(() => xoaCookieCong(chrome.cookies))
  return { ok: true, daXoa }
}

// Mở một phiên ảo rỗng (bắt đầu lượt mới cho một công ty).
async function moPhien(phien) {
  if (!phien) return { ok: false, loi: 'Thiếu mã phiên' }
  await kho.ghi(phien, [])
  return { ok: true }
}

// Đóng phiên ảo: bỏ cookie đã cất, và nếu cookie của nó đang nằm trên trình duyệt thì dọn luôn.
async function dongPhien(phien) {
  if (!phien) return { ok: false, loi: 'Thiếu mã phiên' }
  await kho.xoa(phien)
  await xepHang(() => xoaCookieCong(chrome.cookies))
  return { ok: true }
}

chrome.runtime.onMessageExternal.addListener((tin, nguoiGui, traLoi) => {
  // Chỉ nhận tin từ đúng trang đã khai trong externally_connectable của manifest (kiểm lại cho chắc).
  const goc = nguoiGui?.origin || ''
  if (!nguonDuocPhep(goc, NGUON)) {
    traLoi({ ok: false, loi: 'Nguồn gọi không được phép: ' + goc })
    return false
  }

  if (tin?.viec === 'ping') {
    traLoi({ ok: true, phienBan: chrome.runtime.getManifest().version, coPhienAo: true, theoChuyenHuong: true, traNnt: true, coLich: true, coDanhSachThaoTac: true })
    return false
  }
  if (tin?.viec === 'datLich') { datLich(tin.lich, goc).then(traLoi); return true }
  if (tin?.viec === 'xoaCookie') { donCookie().then(traLoi); return true }
  if (tin?.viec === 'moPhien') { moPhien(tin.phien).then(traLoi); return true }
  if (tin?.viec === 'dongPhien') { dongPhien(tin.phien).then(traLoi); return true }
  if (tin?.viec === 'goiCong') { goiCong(tin).then(traLoi); return true }

  traLoi({ ok: false, loi: 'Không hiểu yêu cầu' })
  return false
})

// ── NHẮC GIỜ TỰ ĐỒNG BỘ (bản 1.5) ────────────────────────────────────────────
//
// Trang app gửi lịch xuống mỗi lần mở (lệnh 'datLich'); tiện ích cất vào chrome.storage.local rồi
// hẹn MỘT báo thức cho lần nhắc kế tiếp. Tới giờ: hiện thông báo, bấm vào là mở trang Tự đồng bộ.
//
// ⚠ CHỈ NHẮC, KHÔNG TỰ GỌI CỔNG. Đồng bộ cần người gõ captcha, nên báo thức chỉ mở trang cho
// người ngồi máy — tiện ích không bao giờ tự đăng nhập cổng thuế lúc không ai ngồi đó.
//
// Cách tính giờ nằm ở lich.js, DÙNG CHUNG với web app (lib/tuDongBoLich.js) để hai bên khỏi lệch.
// Dùng chrome.alarms chứ không setTimeout: service worker MV3 bị Chrome tắt bật liên tục, hẹn giờ thường là mất.

const TEN_BAO_THUC = 'tu-dong-bo'
const TEN_THONG_BAO = 'tu-dong-bo'
// Máy tắt suốt buổi rồi mới mở Chrome thì báo thức cũ nổ muộn — quá chừng này thì thôi, không
// nhắc giờ đã qua lâu (8h30 sáng mà 17h mới bật máy thì nhắc làm gì). Cùng giá trị với lib/tuDongBoLich.js.
const TRE_TOI_DA = 2 * 3600 * 1000

async function henGio() {
  const { lich, goc } = await chrome.storage.local.get(['lich', 'goc'])
  await chrome.alarms.clear(TEN_BAO_THUC)
  if (!lich || !goc) return null
  const keTiep = lanNhacKeTiep(chuanHoaLich(lich), new Date())
  if (!keTiep) { await chrome.storage.local.remove('keTiep'); return null }
  await chrome.alarms.create(TEN_BAO_THUC, { when: keTiep.getTime() })
  await chrome.storage.local.set({ keTiep: keTiep.toISOString() })
  return keTiep
}

async function datLich(lich, goc) {
  if (!lich || typeof lich !== 'object') return { ok: false, loi: 'Thiếu lịch' }
  // Chỉ cất đúng các trường của lịch (đã chuẩn hoá) — không cất nguyên thứ trang gửi.
  const l = chuanHoaLich(lich)
  await chrome.storage.local.set({ lich: l, goc })
  const keTiep = await henGio()
  return { ok: true, keTiep: keTiep ? keTiep.toISOString() : null }
}

chrome.alarms.onAlarm.addListener(async bt => {
  if (bt.name !== TEN_BAO_THUC) return
  try {
    if (Date.now() - bt.scheduledTime <= TRE_TOI_DA) {
      await chrome.notifications.create(TEN_THONG_BAO, {
        type: 'basic', iconUrl: 'icon128.png', priority: 2, requireInteraction: true,
        title: 'Đến giờ đồng bộ tờ khai',
        message: 'Bấm vào đây để mở danh sách công ty cần quét. Bạn chỉ cần gõ mã captcha, phần còn lại máy tự làm.',
      })
    }
  } finally {
    await henGio()
  }
})

chrome.notifications.onClicked.addListener(async ten => {
  if (ten !== TEN_THONG_BAO) return
  chrome.notifications.clear(ten)
  const { goc } = await chrome.storage.local.get('goc')
  // goc do tiện ích tự ghi từ nguồn gửi lệnh (đã qua kiểm nguonDuocPhep) — kiểm lại trước khi mở.
  if (goc && nguonDuocPhep(goc, NGUON)) chrome.tabs.create({ url: goc + '/tokhai/tu-dong?tu-lich=1' })
})

// Mở lại trình duyệt / cập nhật tiện ích thì hẹn lại cho chắc.
chrome.runtime.onStartup.addListener(() => { henGio() })
chrome.runtime.onInstalled.addListener(() => { henGio() })

// Các BƯỚC tra nợ thuế ghép vào cuối lượt đồng bộ — dùng chung cho 2 route:
//   app/api/admin/tokhai/sync-ext   (Đồng bộ, Đồng bộ theo lô)
//   app/api/admin/tokhai/tai-file   (chế độ dongBo — Tự đồng bộ)
// Hai route đó đã đăng nhập dichvucong xong; khối này đi tiếp 7 bước sang cổng cũ (xem đầu
// lib/noThue.js) rồi trả quyền lại cho route để đăng xuất. KHÔNG tốn captcha.
//
// Hỏng ở bước nào cũng CHỈ bỏ phần nợ thuế — lượt đồng bộ tờ khai vẫn thành công.
//
//   if (await nenTraNo(supabase, clientId)) p.canTraNo = true          // lúc mở lượt
//   const yc = batDauTraNo(p)                                         // thay cho bước đăng xuất
//   if (p.buoc.startsWith('no_')) { const r = tiepTraNo(p, ph); … }   // mỗi phản hồi
//   if (r.xong) await ghiTraNo(supabase, p, r)                        // rồi đăng xuất
import {
  docNghiaVuThue, tomTatNo, docTruongAn, docPageId, yeuCauFormEtax, laDiaChiEtax, chanDoanTrang,
} from './noThue.js'
import { docTrangThaiNo } from './noThueDuLieu.js'
import { cungMst, soDuocMst } from './noThueLich.js'

const BASE = 'https://dichvucong.gdt.gov.vn/tthc/'
const ORIGIN = 'https://dichvucong.gdt.gov.vn'

// Tới lượt tra nợ chưa — theo quy tắc ở lib/noThueLich.js (đang nợ quá hạn: mỗi ngày; không nợ:
// sau mỗi hạn nộp tờ khai; lỗi: 4 giờ). Bảng chưa tạo (chưa chạy sql/71) → không tra, KHÔNG làm
// hỏng đồng bộ tờ khai.
export async function nenTraNo(supabase, clientId) {
  try {
    return (await docTrangThaiNo(supabase, [clientId])).get(clientId)?.canTra === true
  } catch {
    return false
  }
}

const docCsrf = html => html.match(/name="csrf-token" content="([^"]+)"/)?.[1]
  || html.match(/name="_csrf"\s+value="([^"]+)"/)?.[1]

const TIEN_DO = 'Tra cứu nợ thuế'

// Xin mã chuyển phiên sang cổng cũ — cổng trả THẲNG một địa chỉ dạng chữ. Mã chỉ dùng một lần.
const yeuCauSso = p => ({
  url: BASE + 'sso/redirect-to-service?module=360106', method: 'POST',
  headers: {
    'X-XSRF-TOKEN': p.csrf || '', 'X-Requested-With': 'XMLHttpRequest',
    Referer: BASE + 'dich-vu-khac', Origin: ORIGIN,
  },
})

// Bước 1: mở trang Dịch vụ khác (lấy mã bảo vệ mới nhất).
export function batDauTraNo(p) {
  p.buoc = 'no_dich_vu_khac'
  return { yeuCau: { url: BASE + 'dich-vu-khac', method: 'GET', headers: { Referer: BASE + 'home' } }, tienDo: TIEN_DO }
}

const xong = (ok, them) => ({ xong: true, ok, ...them })

// Nạp phản hồi của bước hiện tại → { yeuCau, tienDo } để gọi tiếp, hoặc { xong, ok, … }.
export function tiepTraNo(p, ph) {
  // Hỏng thì ghi kèm mã HTTP, địa chỉ cuối và đoạn đầu trang cổng trả về — cổng cũ hay trả trang
  // lỗi bằng HTML thường (mã 200), thiếu mấy thứ này là không biết hỏng vì đâu.
  const hong = (lyDo, them = {}) => xong(false, {
    lyDo: `${lyDo} [HTTP ${ph?.status ?? '?'}${ph?.urlCuoi ? ' · ' + ph.urlCuoi.replace(/(dse_sessionId|code)=[^&]+/g, '$1=…').slice(0, 160) : ''}`
      // Giữ cả script: cổng cũ hay chuyển trang bằng JS, lỗi kiểu đó chỉ thấy trong script.
      + ` · ${String(ph?.noiDung || '').replace(/dse_sessionId=[^&"']+/g, 'dse_sessionId=…').replace(/\s+/g, ' ').trim().slice(0, 300)}]`,
    ...them,
  })
  if (!ph?.ok) return xong(false, { lyDo: ph?.loi || 'Tiện ích gọi cổng thất bại' })
  const noiDung = ph.noiDung || ''

  switch (p.buoc) {
    case 'no_dich_vu_khac': {
      p.csrf = docCsrf(noiDung) || p.csrf
      p.buoc = 'no_sso'
      return {
        tienDo: TIEN_DO,
        yeuCau: yeuCauSso(p),
      }
    }

    case 'no_sso': {
      // Cổng trả THẲNG một địa chỉ dạng chữ.
      const diaChi = noiDung.trim()
      // Hộ kinh doanh / cá nhân: cổng chuyển sang cổng CÁ NHÂN (canhan.gdt.gov.vn) — trang khác hẳn, tiện ích cũng không
      // có quyền vào miền đó. Gặp thật 17/12/2026 ở lượt tra đầu tiên của một hộ. Chưa hỗ trợ → báo rõ, không thử lại.
      if (/^https:\/\/canhan\.gdt\.gov\.vn\//.test(diaChi)) {
        return xong(false, { khongHoTro: true, lyDo: 'Hộ kinh doanh / cá nhân: cổng chuyển sang cổng thuế cá nhân (canhan.gdt.gov.vn) — app chưa tra được nợ thuế của nhóm này' })
      }
      // Địa chỉ có mã chuyển phiên dùng một lần → không chép nguyên vào dòng lỗi.
      if (!laDiaChiEtax(diaChi)) return xong(false, { lyDo: 'Cổng không trả địa chỉ sang trang nghĩa vụ thuế: ' + diaChi.split('?')[0].slice(0, 120) })
      p.buoc = 'no_vao_cong_cu'
      return {
        tienDo: TIEN_DO + ' — vào cổng thuế điện tử',
        // Mã phiên cổng cũ chỉ nằm trong địa chỉ chuyển hướng → nhờ tiện ích ĐI THEO (bản 1.3).
        yeuCau: { url: diaChi, method: 'GET', theoChuyenHuong: true, headers: { Referer: ORIGIN + '/' } },
      }
    }

    case 'no_vao_cong_cu': {
      const f = docTruongAn(noiDung)
      // Cổng cũ chưa thấy cookie phiên thì vòng qua /etaxnnt/EstablishSession (đặt cookie) rồi mới
      // cho vào — gặp thật 30/10/2026: trang đó trả RỖNG, không có mã phiên; lúc có lúc không.
      // Trang có ghi địa chỉ quay lại thì đi theo; không thì xin mã chuyển phiên MỚI một lần nữa —
      // lúc này cookie đã có nên lần hai vào thẳng. Mã SSO dùng một lần nên không gửi lại mã cũ.
      if (!f?.dse_sessionId && /EstablishSession/i.test(ph.urlCuoi || '') && (p.soLanVongPhien || 0) < 2) {
        p.soLanVongPhien = (p.soLanVongPhien || 0) + 1
        const diaChiVe = noiDung.match(/(\/etaxnnt\/Request\?[^"'\s<>]*dse_sessionId=[^"'\s<>]+)/)?.[1]
        if (diaChiVe) {
          return {
            tienDo: TIEN_DO + ' — vào cổng thuế điện tử',
            yeuCau: {
              url: 'https://thuedientu.gdt.gov.vn' + diaChiVe.replace(/&amp;/g, '&'), method: 'GET',
              theoChuyenHuong: true, headers: { Referer: 'https://thuedientu.gdt.gov.vn/etaxnnt/' },
            },
          }
        }
        p.buoc = 'no_sso'
        return {
          tienDo: TIEN_DO + ' — cổng yêu cầu tạo phiên, vào lại',
          yeuCau: yeuCauSso(p),
        }
      }
      if (!f?.dse_sessionId) {
        // Tiện ích bản cũ không đi theo chuyển hướng → phản hồi bị che, không có urlCuoi.
        const cu = !ph.urlCuoi
        return hong(cu ? 'Tiện ích Chrome cần cập nhật lên bản 1.3 để tra nợ thuế'
          : 'Không đọc được mã phiên cổng thuế điện tử', { tienIchCu: cu })
      }
      p.maPhienEtax = f.dse_sessionId
      p.buoc = 'no_dang_nhap_sso'
      return { tienDo: TIEN_DO, yeuCau: yeuCauFormEtax(f) }
    }

    case 'no_dang_nhap_sso': {
      // Trang sau đăng nhập SSO tự gọi goProc('corporateHomeProc','startTTHC') bằng JS — làm hộ.
      const pageId = docPageId(noiDung)
      if (!pageId) return hong('Cổng thuế điện tử không nhận đăng nhập chuyển tiếp')
      p.buoc = 'no_trang_chu'
      return {
        tienDo: TIEN_DO,
        yeuCau: yeuCauFormEtax({
          dse_sessionId: p.maPhienEtax, dse_applicationId: '-1', dse_pageId: pageId,
          dse_operationName: 'corporateHomeProc', dse_errorPage: 'error_page.jsp',
          dse_processorState: 'initial', dse_nextEventName: 'startTTHC',
        }),
      }
    }

    case 'no_trang_chu': {
      // Form trả về mang operationName 'retailIndexProc'; JS của cổng đổi sang trang nghĩa vụ.
      const f = docTruongAn(noiDung)
      if (!f?.dse_sessionId) return hong('Không mở được trang chủ cổng thuế điện tử')
      p.buoc = 'no_trang_nghia_vu'
      return { tienDo: TIEN_DO, yeuCau: yeuCauFormEtax({ ...f, dse_operationName: 'corpQueryNVTProc' }) }
    }

    case 'no_trang_nghia_vu': {
      const f = docTruongAn(noiDung, 'corpQueryNVTFrom')
      if (!f?.dse_processorId) return hong('Không mở được trang Thông tin nghĩa vụ')
      p.buoc = 'no_truy_van'
      p.truongDaGui = Object.keys(f)       // tên ô đã gửi (không giá trị) — ghi kèm dòng lỗi nếu cổng báo không tìm thấy
      return { tienDo: TIEN_DO + ' — truy vấn', yeuCau: yeuCauFormEtax({ ...f, dse_nextEventName: 'query' }) }
    }

    case 'no_truy_van': {
      const kq = docNghiaVuThue(noiDung)
      if (!kq.docDuoc) {
        return xong(false, { lyDo: 'Không đọc được bảng nghĩa vụ thuế — cổng có thể đã đổi giao diện [HTTP ' + (ph?.status ?? '?') + ' · '
          + JSON.stringify({ ...chanDoanTrang(noiDung), daGui: p.truongDaGui }) + ']' })
      }
      return xong(true, { kq })
    }

    default:
      return hong('Bước tra nợ không hợp lệ: ' + p.buoc)
  }
}

// Ghi kết quả (thành công hay hỏng) vào tax_debt_checks; trả tóm tắt gắn vào kết quả lượt đồng bộ.
export async function ghiTraNo(supabase, p, r) {
  let dong, tomTat, ghiChu = null
  // Cổng trả trang của MST khác (đã gặp khi tra song song) → không lưu số của công ty khác vào đây.
  if (r.ok) {
    const { data: cty } = await supabase.from('clients').select('tax_code').eq('id', p.clientId).maybeSingle()
    if (!cungMst(r.kq.mst, cty?.tax_code)) {
      r = { ok: false, lyDo: `Cổng trả dữ liệu của MST ${r.kq.mst}, không phải công ty này — đã bỏ kết quả, cần tra lại` }
    } else if (!soDuocMst(r.kq.mst, cty?.tax_code)) {
      // Hộ kinh doanh lưu CCCD 12 số, cổng không ghi MST… → không đối chiếu được. Vẫn lưu (tra nợ chạy từng công ty
      // một nên không còn cảnh trả lẫn), ghi chú lại để người xem biết (docs/spec/no-thue.md ví dụ D5).
      ghiChu = 'Không đối chiếu được MST'
    }
    if (r.ok && r.kq.khongCoDuLieu) ghiChu = [ghiChu, 'Cổng báo: không tìm thấy thông tin nghĩa vụ thuế'].filter(Boolean).join(' · ')
  }
  if (r.ok) {
    const homNayVN = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    tomTat = tomTatNo(r.kq, homNayVN)
    dong = {
      client_id: p.clientId, checked_by: p.staffId, ok: true, mst: r.kq.mst,
      tong_con_phai_nop: tomTat.tongConPhaiNop, tong_nop_thua: tomTat.tongNopThua,
      tong_qua_han: tomTat.tongQuaHan, co_gia_han: tomTat.coGiaHan,
      muc1: r.kq.muc1, muc2: r.kq.muc2, ghi_chu: ghiChu,
    }
  } else {
    console.log(`[NỢ THUẾ] ${p.clientId} bỏ qua ở bước ${p.buoc}: ${r.lyDo}`)
    dong = { client_id: p.clientId, checked_by: p.staffId, ok: false, error_detail: `(${p.buoc}) ${r.lyDo}`.slice(0, 2500) }
  }
  const { error } = await supabase.from('tax_debt_checks').insert(dong)
  if (error) console.log('[NỢ THUẾ] ghi lỗi:', error.message)
  p.traNo = r.ok ? { ok: !error, ...tomTat } : { ok: false, lyDo: r.lyDo, tienIchCu: !!r.tienIchCu }
  return p.traNo
}

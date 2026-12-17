// DANH SÁCH THAO TÁC tiện ích chịu gọi hộ — bản 1.5 (báo cáo rà soát mã nguồn 15/12/2026, mục II.5).
//
// Trước bản 1.5 tiện ích chỉ kiểm TÊN MIỀN: trang app gửi yêu cầu nào tới 3 miền cơ quan thuế nó cũng chuyển. Nếu một
// trang của app bị chèn mã độc, mã đó mượn được phiên cổng Dịch vụ công đang đăng nhập của khách để gọi BẤT KỲ chức năng
// nào của cổng (kể cả chức năng app không hề dùng). Từ 1.5: chỉ đúng các địa chỉ + phương thức app đang dùng mới đi qua.
//
// File THUẦN (không đụng chrome.*) — kiểm bằng scripts/test-tokhai-tienich.mjs.
//
// ⚠ App thêm một lượt gọi cổng MỚI (địa chỉ chưa có dưới đây) thì phải thêm vào đây VÀ phát hành lại tiện ích cho mọi máy.
//   Bộ kiểm dò mọi địa chỉ dichvucong viết trong mã nguồn app và báo cái nào chưa có trong danh sách.

const MIEN = {
  dvc: 'dichvucong.gdt.gov.vn',
  etax: 'thuedientu.gdt.gov.vn',
  tcnnt: 'tracuunnt.gdt.gov.vn',
}

// Cổng Dịch vụ công (nơi nộp hồ sơ): khớp ĐÚNG đường dẫn. Mục có '/' cuối = tiền tố (kèm mã hồ sơ phía sau).
const DVC = {
  GET: [
    '/tthc/login', '/tthc/login/getCaptcha', '/tthc/home',
    '/tthc/tchs', '/tthc/checkCaptcha', '/tthc/ho-so/search',
    '/tthc/tchs/files/detail/', '/tthc/tchs/validateIdTkhai',
    '/tthc/dich-vu-khac',
  ],
  POST: [
    '/tthc/loginLDAP', '/tthc/logout',
    '/tthc/tchs/thuedientu',
    '/tthc/tchs/downloadhoso', '/tthc/tchs/downloadhoso-tdt',
    '/tthc/tchs/downloadthongbao', '/tthc/tchs/downloadthongbao-tdt',
    '/tthc/sso/redirect-to-service',
  ],
}

// Cổng Thuế điện tử cũ (tra giấy nộp tiền, tra nợ thuế): khung dse_* chỉ có MỘT địa chỉ /etaxnnt/Request cho mọi chức năng,
// chức năng nằm trong thân yêu cầu do chính trang cổng dựng → chỉ khoá được tới thư mục /etaxnnt/.
const TIEN_TO = {
  [MIEN.etax]: { GET: ['/etaxnnt/'], POST: ['/etaxnnt/'] },
  // Tra cứu thông tin người nộp thuế (Rủi ro thuế → Tra cứu tình trạng MST).
  [MIEN.tcnnt]: { GET: ['/tcnnt/'], POST: ['/tcnnt/mstdn.jsp'] },
}

const khop = (duongDan, mau) => (mau.endsWith('/') ? duongDan.startsWith(mau) : duongDan === mau)

// Chỉ xét TÊN MIỀN — dùng cho địa chỉ ĐÍCH sau khi đi theo chuyển hướng (bước SSO sang cổng cũ nhảy qua vài trang).
export function thuocMienThue(url) {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && Object.values(MIEN).includes(u.hostname)
  } catch { return false }
}

// Yêu cầu { url, method } có nằm trong danh sách không → { ok, lyDo }.
export function duocGoi(req) {
  let u
  try { u = new URL(req?.url) } catch { return { ok: false, lyDo: 'Địa chỉ không hợp lệ' } }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return { ok: false, lyDo: 'Địa chỉ không hợp lệ' }
  const pt = String(req.method || 'GET').toUpperCase()
  if (pt !== 'GET' && pt !== 'POST') return { ok: false, lyDo: 'Phương thức không được phép: ' + pt }
  // Đường dẫn có '..' hay ký tự mã hoá dấu gạch chéo → từ chối luôn, khỏi phải đoán máy chủ cổng hiểu thế nào.
  if (/\.\.|%2f|%5c|\\/i.test(u.pathname)) return { ok: false, lyDo: 'Đường dẫn không hợp lệ' }

  const ds = u.hostname === MIEN.dvc ? DVC[pt] : TIEN_TO[u.hostname]?.[pt]
  if (!ds) return { ok: false, lyDo: 'Tên miền không nằm trong danh sách cho phép: ' + u.hostname }
  if (!ds.some(m => khop(u.pathname, m))) {
    return { ok: false, lyDo: `Thao tác không nằm trong danh sách cho phép: ${pt} ${u.hostname}${u.pathname}` }
  }
  return { ok: true }
}

// Trang nào được ra lệnh cho tiện ích: lấy từ chính manifest (externally_connectable) — bản phát hành cho nhân viên
// KHÔNG có localhost (scripts/dong-goi-tien-ich.mjs gỡ), bản trong mã nguồn có để chạy thử trên máy dev.
export function nguonDuocPhep(goc, mauManifest = []) {
  return mauManifest.some(m => {
    const g = String(m).replace(/\/\*$/, '')
    if (g === 'http://localhost') return /^http:\/\/localhost(:\d+)?$/.test(goc)
    return goc === g
  })
}

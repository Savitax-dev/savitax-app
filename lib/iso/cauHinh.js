// Cấu hình trang "📘 Quy trình ISO" (/quy-trinh): sơ đồ vòng đời, chữ phụ trên từng thẻ, link "Làm ở đâu" sang trang app,
// và ghi chú "ĐANG ÁP DỤNG" khi app đổi luật mà bản Word chưa kịp sửa. NỘI DUNG quy trình KHÔNG viết ở đây — nằm ở
// lib/iso/noiDung.json, sinh từ file Word gốc bằng `node scripts/iso-nap-noi-dung.mjs`.

// Sơ đồ vòng đời một khách hàng (theo sơ đồ mục 2.1 Sổ tay V3). Chữ phụ ngắn để nhân viên biết bấm vào đâu.
export const SO_DO = {
  truoc: [
    { ma: 'QT.01', phu: 'Khách tiềm năng · phiếu khảo sát' },
    { ma: 'QT.02', phu: 'Phí tự tính · duyệt · số báo giá' },
    { ma: 'QT.03', phu: 'Hợp đồng · thêm công ty lên app' },
  ],
  vong: [
    { ma: 'QT.05', phu: 'Hạch toán · soát kỳ · nộp tờ khai' },
    { ma: 'QT.06', phu: 'Phí · ĐNTT · đối soát ngân hàng' },
    { ma: 'QT.04', phu: 'Thư mục MB09 · mail báo cáo KH' },
  ],
  ketThuc: [{ ma: 'QT.08', phu: 'Khách ngưng · đổi người phụ trách · nhân sự nghỉ' }],
  xuyenSuot: { ma: 'QT.07', phu: 'Tick Checklist mỗi ngày · Trưởng phòng kiểm tra · KPI phòng / nhân viên vào bảng lương' },
  chatLuong: [
    { ma: 'QT.09', phu: 'Hằng kỳ · trước BCTC năm' },
    { ma: 'QT.10', phu: 'Ít nhất 01 lần / năm' },
    { ma: 'QT.11', phu: 'Khi có nhu cầu nhân sự' },
  ],
}

// Ghi chú hiện ĐẦU quy trình khi luật trên app khác chữ trong bản Word đã ban hành. Sửa Word + nạp lại thì xoá dòng ở đây.
export const DANG_AP_DUNG = {
  'QT.06': [
    'Từ 03/12/2026: nhân viên / trưởng phòng KHÔNG ghi thu tay (phí kế toán, nợ tồn cũ, HCNS, dịch vụ khác) — tiền chỉ ghi qua 🏦 Đối soát ngân hàng. Quản trị vẫn ghi tay cho tiền mặt / ngân hàng app chưa đọc.',
  ],
  'QT.09': [
    'Bảng 20 mục kiểm tra dữ liệu trước BCTC năm làm TRÊN APP (anh chốt 14/12/2026): thẻ công ty → tab 🧾 Kiểm tra cuối năm; nhân viên đánh trạng thái từng mục, trưởng phòng nghiệm thu. Tiến độ xem ở menu 📑 Kiểm tra cuối năm. Không dùng sheet "Check các báo cáo trên phần mềm" của SVT.MB14 nữa.',
    'Mục 1 — lệ phí môn bài đã bãi bỏ từ 01/01/2026: năm 2026 không còn hạch toán môn bài; chỉ kiểm số môn bài năm 2025 còn treo đã tất toán.',
    'Mục 18 — mốc thanh toán không dùng tiền mặt là 5 triệu đồng (từ 01/07/2025), năm 2026 áp cả năm; không còn mốc 20 triệu.',
  ],
}

// Tên công cụ trong cột "Mẫu biểu / Công cụ" → trang app. Xét theo THỨ TỰ (cụm dài trước cụm ngắn: "Checklist mẫu" trước "Checklist").
const LINK = [
  [/khách tiềm năng/i, '/sales', '🎯'],
  [/báo cáo kd|báo cáo kinh doanh|doanh số & thưởng/i, '/sales/report', '📈'],
  [/bảng khoản phí|duyệt báo giá|báo giá|tình trạng|theo dõi hđ/i, '/sales/quotes', '🧾'],
  [/công nợ toàn công ty/i, '/debt', '💵'],
  [/báo cáo kpi|báo cáo phòng/i, '/report', '📊'],
  [/công nợ phòng|^phòng$/i, '/rooms', '🏛️'],
  [/đối soát/i, '/bank', '🏦'],
  [/công nợ đặc thù|đntt|danh sách công ty|hồ sơ công ty|thông tin đăng nhập|báo cáo kh/i, '/clients', '🏢'],
  [/công nợ/i, '/my-debt', '💰'],
  [/tờ khai/i, '/tokhai', '🧾'],
  [/checklist mẫu/i, '/admin/checklist', '📋'],
  [/checklist|tp kiểm tra|bỏ tick/i, '/checklist', '📋'],
  [/mẫu nhắc chứng từ/i, '/nhac-chung-tu', '📣'],
  [/soát xét|soát kỳ/i, '/soatbaocao', '🔎'],
  [/rủi ro thuế/i, '/ruirothue', '⚖️'],
  [/nhật ký mail/i, '/mail-log', '📧'],
  [/quản lý nhân viên/i, '/admin/staff', '👤'],
  [/lương/i, '/luong', '🗓️'],
]

// Một ô "Mẫu biểu / Công cụ" → các mảnh: { loai: 'app', chu, href, icon } | { loai: 'mau', chu } | { loai: 'qt', ma } | { loai: 'chu', chu }
export function tachCongCu(chu) {
  const out = []
  // "App: Checklist, Công nợ" → hai link; "SVT.MB02/03/22, MB04" → bốn chip mẫu
  for (let manh of String(chu).split(/\s*(?:\/|,|;)\s*(?=App\b|SVT\.|MB\d|QT\.)|\s*,\s*(?=[A-ZĐ])/)) {
    manh = manh.trim(); if (!manh || manh === '–') continue
    const qt = manh.match(/^(?:SVT\.)?(QT\.\d+)(?:,\s*(QT\.\d+))?$/)
    if (qt) { out.push({ loai: 'qt', ma: qt[1] }); if (qt[2]) out.push({ loai: 'qt', ma: qt[2] }); continue }
    if (/^(SVT\.)?MB/i.test(manh)) {
      const goc = manh.replace(/^SVT\./i, '')
      const [dau, ...con] = goc.split(/\s*\/\s*/)
      out.push({ loai: 'mau', chu: 'SVT.' + dau })
      for (const c of con) out.push({ loai: 'mau', chu: 'SVT.' + (/^MB/i.test(c) ? c : 'MB' + c) })
      continue
    }
    const app = manh.replace(/^App:\s*/i, '')
    const danhSach = /^App:/i.test(manh) ? app.split(/\s*,\s*/) : [app]
    for (const ten of danhSach) {
      const l = LINK.find(([re]) => re.test(ten.replace(/\s*→.*$/, '').trim()) || re.test(ten))
      if (l && ten !== 'App' && !/^Quyền/.test(ten)) out.push({ loai: 'app', chu: ten, href: l[1], icon: l[2] })
      else out.push({ loai: 'chu', chu: ten })
    }
  }
  return out
}

// Cột nào là cột công cụ trong bảng bước
export const laCotCongCu = tieuDe => /Mẫu biểu|Công cụ|Xem ở đâu/i.test(tieuDe)

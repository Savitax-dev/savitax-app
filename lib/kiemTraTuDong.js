// APP TỰ CHẤM 20 mục kiểm tra cuối năm (QT.09) từ kết quả đọc thư mục của Soát xét năm — anh chỉ đạo 18/12/2026:
// "phần tự động của app phải trên hết; các mục app không làm được khi đọc dữ liệu nhân viên xuất ra mới phải kiểm tra trực tiếp".
// Quy tắc + bảng ví dụ: docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md mục 9. Bộ kiểm: scripts/test-kiem-tra-tu-dong.mjs.
//
// Hàm THUẦN. Đầu vào là thứ bộ máy Soát xét năm (lib/soatbaocao) đã tính xong cho MỘT năm:
//   C  = tinhNamSoat(X, nam)      → C.Rk (vấn đề), C.RC (đối chiếu), C.C (cân đối) — đã gồm phép kiểm sổ phụ (soPhuNam.js)
//   S  = X.getS()                 → S.tb (bảng cân đối tài khoản), S.bk (nkc, quy, tgnh, sk, cn131, cn331, nxt, gt, hdv, luong…),
//                                   S.tk (tờ khai GTGT), S.years[nam − 1].tb (bảng cân đối năm trước)
//   soPhu = X.soPhu?.[nam]        → sổ CCDC, TSCĐ, bán hàng, công trình, giá thành đã đọc
// Đầu ra: { [số mục]: { nhom, kq, n, phep, thieu, conTay, lyDo } } — KHÔNG có nội dung file của khách, chỉ kết quả + số đếm + tên phép kiểm.
//
//   kq = 'dat'      app kiểm đủ, 0 cảnh báo                      → bảng ghi Đạt
//        'phan'     phần app kiểm 0 cảnh báo, còn phần kiểm tay   → Đang xử lý
//        'canh_bao' có cảnh báo                                   → Không đạt
//        'thieu'    thiếu báo cáo để đọc                          → giữ Chưa kiểm
//        'kad'      công ty không có nghiệp vụ của mục            → Không áp dụng
//        'tay'      app không chấm                                → không đụng

export const TEN_BAO_CAO = {
  cdps: 'Bảng cân đối tài khoản',
  cdpsTruoc: 'Bảng cân đối tài khoản năm trước',
  nkc: 'Sổ nhật ký chung',
  quy: 'Sổ quỹ tiền mặt (hoặc Sổ nhật ký chung)',
  tgnh: 'Sổ tiền gửi ngân hàng (hoặc Sổ nhật ký chung)',
  sk: 'Sao kê ngân hàng (file Excel)',
  cn131: 'Tổng hợp công nợ phải thu',
  cn331: 'Tổng hợp công nợ phải trả',
  nxt: 'Tổng hợp tồn kho',
  giaThanh: 'Bảng tính giá thành / Lãi lỗ theo công trình',
  ccdc: 'Sổ theo dõi CCDC / Bảng phân bổ CCDC, chi phí trả trước',
  tscd: 'Sổ tài sản cố định / Bảng tính khấu hao',
  toKhaiGtgt: 'Tờ khai GTGT (file XML)',
  hdv: 'Bảng kê hóa đơn mua vào',
  luong: 'Bảng lương',
}

const SO0 = { dnd: 0, dcd: 0, psn: 0, psc: 0, dnc: 0, dcc: 0 }
// Một tài khoản trên bảng cân đối: có dòng đúng mã thì lấy; không thì cộng các dòng con NGẮN nhất (khỏi cộng đôi cha + con).
export function tkCua(tb, ma) {
  const ds = (tb || []).filter(r => String(r.tk || '').startsWith(ma))
  if (!ds.length) return null
  const dung = ds.find(r => r.tk === ma)
  if (dung) return dung
  const ngan = Math.min(...ds.map(r => r.tk.length))
  return ds.filter(r => r.tk.length === ngan).reduce((a, r) => { for (const k of Object.keys(SO0)) a[k] += r[k] || 0; return a }, { tk: ma, ...SO0 })
}
const coSo = r => !!r && Object.keys(SO0).some(k => Math.abs(r[k] || 0) > 0.5)
const coTk = (tb, ...ma) => ma.some(m => coSo(tkCua(tb, m)))
const duCuoi = (tb, ma) => { const r = tkCua(tb, ma); return r ? { no: r.dnc || 0, co: r.dcc || 0 } : { no: 0, co: 0 } }
const fm = v => Math.round(v).toLocaleString('vi-VN')

// Gom cảnh báo của bộ máy theo mã / theo tên. Trả mảng tên phép kiểm có cảnh báo (mỗi tên một lần).
function tuBoMay(ctx, { ma = [], rc = [], rcTen = null, tieuDe = null }) {
  const ra = []
  for (const r of ctx.Rk) {
    if (ma.includes(r.code) || (tieuDe && tieuDe.test(String(r.t || '')))) ra.push(String(r.t || r.code).slice(0, 90))
  }
  for (const r of ctx.RC) {
    if (r.st !== 'fail') continue
    if (rc.includes(r.code) || (rcTen && rcTen.test(String(r.n || '')))) ra.push('Lệch ' + String(r.n || r.code).slice(0, 80))
  }
  return [...new Set(ra)]
}

// ── 20 mục ────────────────────────────────────────────────────────────────────
// can(ctx)    → tên các báo cáo còn THIẾU để app kiểm được mục này
// kad(ctx)    → chuỗi lý do "không áp dụng" hoặc null
// canhBao(ctx)→ mảng tên phép kiểm có cảnh báo
// conTay(ctx) → chuỗi phần còn phải kiểm tay, hoặc null (không còn gì → Đạt)
const thieu = (ctx, ...ks) => ks.filter(k => !ctx.co[k]).map(k => TEN_BAO_CAO[k])

const MUC_TU_DONG = {
  1: {
    tay: ctx => ctx.nam < 2026,       // môn bài bãi bỏ từ 01/01/2026 — năm cũ kiểm theo luật cũ, làm tay
    can: ctx => thieu(ctx, 'cdps', 'nkc'),
    canhBao: ctx => {
      const ra = []
      const mb = ctx.bk.nkc.filter(r => String(r.d || '').startsWith(String(ctx.nam)) && /môn bài|mon bai/i.test(String(r.dg || '')) && !/2025|năm trước|nam truoc/i.test(String(r.dg || '')))
      if (mb.length) ra.push(`${mb.length} bút toán môn bài trong năm ${ctx.nam} (lệ phí môn bài đã bãi bỏ từ 01/01/2026)`)
      for (const m of ['3339', '33382']) { const d = duCuoi(ctx.tb, m); if (d.no > 0.5 || d.co > 0.5) ra.push(`TK ${m} còn dư cuối năm ${fm(d.no || d.co)}`) }
      return ra
    },
  },
  2: {
    can: ctx => thieu(ctx, 'cdps', 'cdpsTruoc', 'nkc'),
    canhBao: ctx => {
      const ra = tuBoMay(ctx, { rc: ['LK_421'] })
      const r = tkCua(ctx.tb, '4212')
      const dau = r ? (r.dcd || 0) - (r.dnd || 0) : 0          // > 0: năm trước lãi (dư Có), < 0: lỗ
      if (Math.abs(dau) > 0.5) {
        // Bút toán kết chuyển đầu năm: lãi Nợ 4212 / Có 4211, lỗ Nợ 4211 / Có 4212 → ròng Nợ 4212 đối ứng 4211 phải bằng dư Có đầu năm
        const kc = ctx.bk.nkc.filter(x => String(x.tk || '').startsWith('4212') && String(x.du || '').startsWith('4211')).reduce((s, x) => s + (x.n || 0) - (x.c || 0), 0)
        if (Math.abs(kc - dau) > 1) ra.push(Math.abs(kc) < 0.5
          ? `Chưa có bút toán kết chuyển 4212 → 4211 đầu năm (dư đầu 4212: ${fm(Math.abs(dau))} ${dau > 0 ? 'lãi' : 'lỗ'})`
          : `Bút toán kết chuyển 4212 ↔ 4211 (${fm(kc)}) không khớp dư đầu năm 4212 (${fm(dau)}) hoặc sai chiều`)
      }
      return ra
    },
  },
  3: {
    kad: ctx => (!coTk(ctx.tb, '111') ? 'không có TK 111' : null),
    can: ctx => [...thieu(ctx, 'cdps'), ...(ctx.co.quyRieng || ctx.co.nkc ? [] : [TEN_BAO_CAO.quy])],
    canhBao: ctx => tuBoMay(ctx, { ma: ['QUY_AM', 'RUT_KHONG_NHAP_QUY'], rcTen: /Sổ quỹ/i }),
  },
  4: {
    kad: ctx => (!coTk(ctx.tb, '112') ? 'không có TK 112' : null),
    can: ctx => [...thieu(ctx, 'cdps'), ...(ctx.co.tgnhRieng || ctx.co.nkc ? [] : [TEN_BAO_CAO.tgnh]), ...thieu(ctx, 'sk')],
    canhBao: ctx => tuBoMay(ctx, { ma: ['SK_SO_DU', 'SK_CHUA_GHI', 'SK_LECH_KY', 'SO_KHONG_CO_SK', 'SK_CDPS'], rcTen: /Sổ TGNH/i }),
  },
  5: {
    kad: ctx => (!coTk(ctx.tb, '141') ? 'không có TK 141' : null),
    can: ctx => thieu(ctx, 'cdps'),
    canhBao: ctx => (duCuoi(ctx.tb, '141').co > 0.5 ? [`TK 141 dư Có cuối năm ${fm(duCuoi(ctx.tb, '141').co)} (hoàn ứng vượt số đã ứng)`] : []),
    conTay: ctx => (duCuoi(ctx.tb, '141').no > 0.5
      ? `Tạm ứng còn dư ${fm(duCuoi(ctx.tb, '141').no)}: lập danh sách theo từng người + lý do; người nhận phải có tên trên bảng lương` : null),
  },
  6: {
    kad: ctx => (!coTk(ctx.tb, '131', '1388') ? 'không có TK 131, 1388' : null),
    can: ctx => thieu(ctx, 'cdps', 'cn131'),
    canhBao: ctx => tuBoMay(ctx, { rcTen: /\((131|312)\)/ }),
    conTay: ctx => {
      const ungTruoc = ctx.bk.cn131.filter(r => (r.dcc || 0) > 0.5).length
      const d1388 = duCuoi(ctx.tb, '1388').no
      const viec = [ungTruoc ? `${ungTruoc} khách ứng trước (131 dư Có): đối chiếu hợp đồng, việc đã xong thì đã xuất hóa đơn` : null,
        d1388 > 0.5 ? `1388 còn dư ${fm(d1388)}: giải trình từng khoản` : null].filter(Boolean)
      return viec.length ? viec.join('; ') : null
    },
  },
  7: {
    kad: ctx => (!coTk(ctx.tb, '331') ? 'không có TK 331' : null),
    can: ctx => thieu(ctx, 'cdps', 'cn331'),
    canhBao: ctx => tuBoMay(ctx, { ma: ['CN_TREO'], rcTen: /\((311|132)\)/, tieuDe: /nhà cung cấp.*(hai bên dư|nhiều mã)|(hai bên dư|nhiều mã).*nhà cung cấp/i }),
  },
  8: {
    kad: ctx => (!coTk(ctx.tb, '244', '344', '1386', '3386') ? 'không có TK 244 / 344 (1386 / 3386)' : null),
    can: ctx => thieu(ctx, 'cdps'),
    canhBao: ctx => {
      const ra = []
      for (const m of ['244', '1386']) if (duCuoi(ctx.tb, m).co > 0.5) ra.push(`TK ${m} dư Có ${fm(duCuoi(ctx.tb, m).co)} (sai bên)`)
      for (const m of ['344', '3386']) if (duCuoi(ctx.tb, m).no > 0.5) ra.push(`TK ${m} dư Nợ ${fm(duCuoi(ctx.tb, m).no)} (sai bên)`)
      return ra
    },
    conTay: ctx => {
      const du = ['244', '1386'].reduce((s, m) => s + duCuoi(ctx.tb, m).no, 0) + ['344', '3386'].reduce((s, m) => s + duCuoi(ctx.tb, m).co, 0)
      return du > 0.5 ? `Ký quỹ còn dư ${fm(du)}: đối chiếu từng đối tượng với hợp đồng ký quỹ` : null
    },
  },
  9: {
    kad: ctx => (!coTk(ctx.tb, '152', '153', '155', '156') ? 'không có TK 152 – 156' : null),
    can: ctx => thieu(ctx, 'cdps', 'nxt'),
    canhBao: ctx => tuBoMay(ctx, { ma: ['NXT_AM'], rcTen: /NXT|tồn kho/i, tieuDe: /\(NXT\)|mã hàng.*(số lượng 0|giá trị âm)|tồn kho âm/i }),
  },
  10: {
    kad: ctx => (!coTk(ctx.tb, '155', '156') ? 'không có hàng hóa, thành phẩm (TK 155, 156)' : null),
    can: ctx => thieu(ctx, 'cdps', 'nxt'),
    canhBao: ctx => tuBoMay(ctx, { ma: ['DT_KHONG_GV', 'NXT_DON_GIA', 'BH_KHONG_GV', 'BH_LO'], rc: ['BH_511', 'BH_632'], tieuDe: /giá vốn Nợ 632/i }),
    conTay: ctx => (ctx.soPhu.ban_hang ? null : 'Chưa có Sổ chi tiết bán hàng: kiểm từng dòng bán hàng hóa đã có giá vốn, mặt hàng bán dưới giá vốn'),
  },
  11: {
    kad: ctx => (!coTk(ctx.tb, '154', '621', '622', '627') ? 'không có TK 154, 621, 622, 627' : null),
    can: ctx => [...thieu(ctx, 'cdps'), ...(ctx.co.giaThanh ? [] : [TEN_BAO_CAO.giaThanh])],
    canhBao: ctx => {
      const ra = tuBoMay(ctx, { ma: ['GT_ROLL', 'CT_TON_DONG', 'GT_THIEU_KY', 'CT_DT_DD', 'CT_DT_GV0', 'CT_TREO'], rc: ['GT_LECH_SO', 'CT_154'] })
      for (const m of ['621', '622', '623', '627']) { const d = duCuoi(ctx.tb, m); if (d.no > 0.5 || d.co > 0.5) ra.push(`TK ${m} cuối năm chưa kết chuyển hết (còn ${fm(d.no || d.co)})`) }
      return ra
    },
  },
  12: {
    kad: ctx => (!coTk(ctx.tb, '242', '153') ? 'không có TK 242, 153' : null),
    can: ctx => [...thieu(ctx, 'cdps'), ...(ctx.co.ccdc ? [] : [TEN_BAO_CAO.ccdc])],
    canhBao: ctx => tuBoMay(ctx, { ma: ['CCDC_36T', 'CCDC_30TR', 'CCDC_THANG', 'THIEU_CPTT'], rc: ['CCDC_242_DU', 'CCDC_242_PB'] }),
  },
  13: {
    kad: ctx => (!coTk(ctx.tb, '211', '213') ? 'không có TK 211, 213' : null),
    can: ctx => [...thieu(ctx, 'cdps'), ...(ctx.co.tscd ? [] : [TEN_BAO_CAO.tscd])],
    canhBao: ctx => tuBoMay(ctx, { ma: ['TSCD_30TR', 'TSCD_OTO', 'TSCD_THANG', 'THANG_THIEU_KH'], rc: ['TSCD_NG', 'TSCD_HM', 'TSCD_GTCL', 'TSCD_KH'], tieuDe: /hao mòn.*lớn hơn nguyên giá/i }),
  },
  14: {
    can: ctx => thieu(ctx, 'cdps', 'nkc', 'toKhaiGtgt'),
    canhBao: ctx => tuBoMay(ctx, { ma: ['TK_LECH_KY', 'HDR_CHUA_GHI'], rc: ['LK_CT22', 'TK_LECH_KY', 'HDR_CHUA_GHI'], rcTen: /\[4[03]\]/, tieuDe: /GTGT.*lệch tờ khai|1331.*\[43\]|33311.*\[40\]/i }),
  },
  15: {
    kad: ctx => (!coTk(ctx.tb, '334') ? 'không có TK 334' : null),
    can: ctx => thieu(ctx, 'cdps', 'luong'),
    canhBao: ctx => tuBoMay(ctx, {
      ma: ['BL_THANG_KHONG_BH', 'THANG_THIEU_BH', 'TNCN_QT_KK', 'TNCN_QT_THIEU_NGUOI', 'TNCN_TK_BL', 'TNCN_TK_SO', 'LUONG_NGOAI_334', 'TNCN_KHONG_BH'],
      rc: ['TNCN_QT_BL', 'TNCN_QT_KK', 'TNCN_QT_SO', 'TNCN_TK_334', 'TNCN_TK_BL', 'TNCN_TK_SO', 'TNCN_BL_SO', 'BH_BL_SO', 'TNCN_314'],
    }),
    conTay: () => 'Còn kiểm tay: 3383 / 3384 / 3386 khớp thông báo C12 tháng 12; đủ bảng chấm công, hợp đồng lao động',
  },
  16: {
    can: ctx => thieu(ctx, 'nkc'),
    canhBao: ctx => tuBoMay(ctx, { ma: ['TU_KHOA', 'DU_BAT_THUONG', 'TNDN_CHUA_LOAI'] }),
    conTay: () => 'Còn kiểm tay: chi phí bán hàng, quản lý, giá vốn hạch toán đúng tài khoản 641 / 642 / 632',
  },
  17: {
    kad: ctx => (!coTk(ctx.tb, '341', '635', '413') ? 'không có TK 341, 635, 413' : null),
    can: ctx => thieu(ctx, 'cdps'),
    canhBao: ctx => {
      const ra = []
      const laiVay = (tkCua(ctx.tb, '635')?.psn || 0) > 0.5, coVay = coTk(ctx.tb, '341')
      if (laiVay && !coVay && ctx.bk.nkc.some(r => String(r.tk || '').startsWith('635') && /lãi vay|lai vay/i.test(String(r.dg || '')))) ra.push('Có chi phí lãi vay (635) nhưng không có khoản vay 341')
      const d413 = duCuoi(ctx.tb, '413'); if (d413.no > 0.5 || d413.co > 0.5) ra.push(`TK 413 cuối năm còn dư ${fm(d413.no || d413.co)}`)
      return ra
    },
    conTay: ctx => (duCuoi(ctx.tb, '341').co > 0.5
      ? `Vay còn dư ${fm(duCuoi(ctx.tb, '341').co)}: đối chiếu hợp đồng / khế ước, tách ngắn – dài hạn; xét vốn góp thiếu, vay bên liên kết` : null),
  },
  18: {
    can: ctx => thieu(ctx, 'hdv', 'nkc'),
    canhBao: ctx => tuBoMay(ctx, { ma: ['TM_5TR'] }),
  },
  19: {
    kad: ctx => (ctx.co.cdps && !coTk(ctx.tb, '334') ? 'không có TK 334' : null),
    can: ctx => thieu(ctx, 'luong'),
    canhBao: ctx => tuBoMay(ctx, { ma: ['TNCN_KHONG_MST'] }),
    conTay: () => 'Còn kiểm tay: số người phụ thuộc trên bảng lương khớp danh sách đã đăng ký với cơ quan thuế',
  },
  20: { tay: () => true },          // chỉ làm được trên phần mềm kế toán
}

// Mục app CHẤM HẲN được (không có phần kiểm tay cố định) — để màn hình ghi nhãn; mục khác là "một phần" hoặc "tay".
export const nhomCuaMuc = so => {
  const d = MUC_TU_DONG[so]
  if (!d || (d.tay && !d.can)) return 'tay'
  return d.conTay && d.conTay.length === 0 ? 'mot_phan' : 'tu_dong'
}

export function chamTuDong({ C, S, soPhu, nam }) {
  const bk = S?.bk || {}
  const mang = k => (Array.isArray(bk[k]) ? bk[k] : [])
  const sp = soPhu || {}
  const tbTruoc = S?.years?.[nam - 1]?.tb || []
  const ctx = {
    nam, tb: S?.tb || [], tbTruoc,
    bk: { nkc: [...mang('nkc'), ...mang('sct')], cn131: mang('cn131'), cn331: mang('cn331') },
    Rk: C?.Rk || [], RC: C?.RC || [], soPhu: sp,
    co: {
      cdps: (S?.tb || []).length > 0, cdpsTruoc: tbTruoc.length > 0,
      nkc: mang('nkc').length > 0, quyRieng: mang('quy').length > 0, tgnhRieng: mang('tgnh').length > 0,
      sk: mang('sk').length > 0, cn131: mang('cn131').length > 0, cn331: mang('cn331').length > 0, nxt: mang('nxt').length > 0,
      giaThanh: mang('gt').length > 0 || !!sp.cong_trinh || !!sp.gia_thanh,
      ccdc: !!(sp.ccdc_so || sp.ccdc_th || sp.ccdc_pb || sp.cptt_pb || sp.cptt_th),
      tscd: !!(sp.tscd_so || sp.tscd_kh),
      toKhaiGtgt: (S?.tk || []).length > 0, hdv: mang('hdv').length > 0, luong: mang('luong').length > 0,
    },
  }
  const ra = {}
  for (let so = 1; so <= 20; so++) {
    const d = MUC_TU_DONG[so]
    if (!d || (d.tay && d.tay(ctx))) { ra[so] = { kq: 'tay' }; continue }
    const lyDo = ctx.co.cdps && d.kad ? d.kad(ctx) : null
    if (lyDo) { ra[so] = { kq: 'kad', lyDo }; continue }
    const cb = d.canhBao ? d.canhBao(ctx) : []
    const th = d.can ? [...new Set(d.can(ctx))] : []
    if (cb.length) { ra[so] = { kq: 'canh_bao', n: cb.length, phep: cb.slice(0, 6), ...(th.length ? { thieu: th } : {}) }; continue }
    if (th.length) { ra[so] = { kq: 'thieu', thieu: th }; continue }
    const tay = d.conTay ? d.conTay(ctx) : null
    ra[so] = tay ? { kq: 'phan', conTay: tay } : { kq: 'dat' }
  }
  return ra
}

// ── Ghi kết quả app vào bảng 20 mục (máy chủ gọi — docs/spec mục 9.1, 9.2) ─────
const KQ_HOP_LE = new Set(['dat', 'phan', 'canh_bao', 'thieu', 'kad', 'tay'])
const cat = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

// Làm sạch thứ trình duyệt gửi lên: chỉ giữ đúng các trường, cắt độ dài. Trả null nếu hỏng khuôn.
export function chuanHoaKetQuaApp(ketQua) {
  if (!ketQua || typeof ketQua !== 'object') return null
  const ra = {}
  for (let so = 1; so <= 20; so++) {
    const k = ketQua[so]
    if (!k || !KQ_HOP_LE.has(k.kq)) return null
    const m = { kq: k.kq }
    if (k.kq === 'canh_bao') {
      m.phep = (Array.isArray(k.phep) ? k.phep : []).slice(0, 6).map(x => cat(x, 110)).filter(Boolean)
      m.n = Math.max(1, Math.min(999, Number.isInteger(k.n) ? k.n : m.phep.length))
    }
    if (Array.isArray(k.thieu) && k.thieu.length) m.thieu = k.thieu.slice(0, 6).map(x => cat(x, 70)).filter(Boolean)
    if (k.kq === 'phan') m.conTay = cat(k.conTay, 220)
    if (k.kq === 'kad') m.lyDo = cat(k.lyDo, 80)
    ra[so] = m
  }
  return ra
}

const gioNgan = iso => new Date(new Date(iso).getTime() + 7 * 3600e3).toISOString().replace(/^(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d).*/, '$3/$2 $4')
const TT_THEO_KQ = { dat: 'dat', phan: 'dang_xl', canh_bao: 'khong_dat', thieu: 'chua', kad: 'kad' }

export function ghiChuApp(k, luc) {
  const g = `App kiểm ${gioNgan(luc)}: `
  if (k.kq === 'dat') return g + '0 cảnh báo'
  if (k.kq === 'canh_bao') return g + `${k.n} cảnh báo — ${(k.phep || []).join('; ')}`.slice(0, 380)
  if (k.kq === 'thieu') return 'Thiếu: ' + (k.thieu || []).join('; ')
  if (k.kq === 'phan') return g + `0 cảnh báo ở phần app kiểm. ${k.conTay || ''}`.trim()
  if (k.kq === 'kad') return `App: bảng cân đối ${k.lyDo || 'không có tài khoản liên quan'}`
  return ''
}

// Áp kết quả một lượt đọc vào cột `muc`. `nguoi` = { ai, ten } người bấm đọc. Trả { muc, doi: [{ so, tu, den }] }.
//   • Mục do APP đặt lần trước (hoặc chưa ai đụng): ghi đè theo kết quả mới.
//   • Mục NGƯỜI đã chốt tay: giữ nguyên trạng thái + ghi chú; chỉ khi lượt đọc mới ra cảnh báo thì chuyển Không đạt (giữ ghi chú cũ).
//   • Mục trưởng phòng đã CHẤP NHẬN dù có cảnh báo: giữ Đạt khi số cảnh báo không tăng; tăng thì về Không đạt.
export function apKetQuaApp(mucCu, ketQua, { luc, ai, ten }) {
  const muc = { ...(mucCu || {}) }
  const doi = []
  for (let so = 1; so <= 20; so++) {
    const k = ketQua[so]
    if (!k || k.kq === 'tay') continue
    const cu = muc[so] || null
    const ttCu = cu?.tt || 'chua'
    const app = { ...k, luc, ai, ten }
    const cuaApp = !cu || cu.boiApp === true || ttCu === 'chua'
    let moi
    if (cu?.chapNhan && k.kq === 'canh_bao' && k.n <= (cu.chapNhan.n || 0)) moi = { ...cu, app }
    else if (cuaApp) moi = { tt: TT_THEO_KQ[k.kq], ghiChu: cat(ghiChuApp(k, luc) + (cu?.nv ? ' · ' + cu.nv : ''), 500), ai, ten: 'App · ' + (ten || ''), luc, boiApp: true, app, ...(cu?.nv ? { nv: cu.nv } : {}) }
    else if (k.kq === 'canh_bao') moi = { tt: 'khong_dat', ghiChu: cat(`${cu.ghiChu || ''} · ${ghiChuApp(k, luc)}`.replace(/^ · /, ''), 500), ai, ten: 'App · ' + (ten || ''), luc, boiApp: true, app }
    else moi = { ...cu, app }
    if (moi.chapNhan && moi.tt !== 'dat') delete moi.chapNhan
    muc[so] = moi
    if (moi.tt !== ttCu) doi.push({ so, tu: ttCu, den: moi.tt })
  }
  return { muc, doi }
}

// Ban ISO đọc đối chứng: so kết quả vừa đọc với kết quả app của nhân viên đang lưu. Trả { khop, lech: [số mục] }.
export function soDoiChung(muc, ketQua) {
  const lech = []
  for (let so = 1; so <= 20; so++) {
    const k = ketQua[so]
    if (!k || k.kq === 'tay') continue
    const cu = muc?.[so]?.app
    if (!cu || cu.kq !== k.kq || (k.kq === 'canh_bao' && (cu.n || 0) !== (k.n || 0))) lech.push(so)
  }
  return { khop: lech.length === 0, lech }
}

'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { isPastEditDeadline } from '@/lib/feeDue'
import { noTonChoDntt, vatPhieu } from '@/lib/noTonDntt'
import { loadPermissionData, can } from '@/lib/permissions'
import DichVuKhac from './DichVuKhac'
import BaoCaoKhachHang from './BaoCaoKhachHang'
import { kyMacDinh as kyBcMacDinh, kyTuTenViec } from '@/lib/baoCaoKh'
import KiemTraCuoiNam from './KiemTraCuoiNam'
import { laViecBctcNam, namBctcCuaChecklist } from '@/lib/kiemTraCuoiNam'
import { layMe } from '@/lib/khoiDong'
import { laViecKhoaTickMail, lyDoHoTro, LY_DO_TOI_THIEU } from '@/lib/khoaTickMail'
import { KHOA_GHI_TAY_CONG_NO, biKhoaGhiTay } from '@/lib/khoaGhiTay'

const fmt    = (n) => Number(n || 0).toLocaleString('vi-VN')
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('vi-VN') : ''
const pctClr = (v) => v >= 90 ? 'text-green-600' : v >= 70 ? 'text-yellow-500' : 'text-red-500'
const barClr = (v) => v >= 90 ? 'bg-green-500'   : v >= 70 ? 'bg-yellow-400'   : 'bg-red-400'

const STATUS_STYLE = {
  done_ontime: { bg: 'bg-green-500',  border: 'border-green-500',  text: 'text-green-700',  label: 'Đúng hạn' },
  done_late1:  { bg: 'bg-yellow-400', border: 'border-yellow-400', text: 'text-yellow-700', label: 'Trễ 1-2 ngày' },
  done_late3:  { bg: 'bg-red-400',    border: 'border-red-400',    text: 'text-red-600',    label: 'Trễ ≥3 ngày' },
  overdue:     { bg: 'bg-red-200',    border: 'border-red-300',    text: 'text-red-500',    label: 'Quá hạn' },
  pending:     { bg: 'bg-gray-200',   border: 'border-gray-300',   text: 'text-gray-400',   label: 'Chưa làm' },
}

const CRED_CATS = [
  { key: 'hoadon',       label: 'Hóa đơn điện tử' },
  { key: 'thue',         label: 'Thuế điện tử' },
  { key: 'pmxhd',        label: 'Pmxhđ' },
  { key: 'cks_pass',     label: 'Mật khẩu CKS' },
  { key: 'cks_expire',   label: 'Hạn chữ ký số' },
  { key: 'tknh',         label: 'TK ngân hàng' },
  { key: 'bhxh',         label: 'BHXH' },
  { key: 'ketoan',       label: 'Phần mềm kế toán' },
  { key: 'dien',         label: 'TK điện lực' },
  { key: 'email_report', label: 'Email báo cáo' },
  { key: 'vneid',        label: 'VNeID' },
  { key: 'email_kh',     label: 'Email khách' },
  { key: 'khac',         label: 'Thông tin khác' },
]

// hcnsClient: bản ghi hcns_clients (loại "thời kỳ") gắn với công ty này, hoặc null nếu công ty
// chưa tick "Có sử dụng DV HCNS" — hoặc bản clone chưa cài module HCNS. Null thì mục "Dịch vụ
// HCNS" và dòng B2 trên ĐNTT tự ẩn, mọi thứ còn lại giữ nguyên như cũ.
// context='hcns' — component đang được mở TỪ trang Phòng HCNS. Khi đó ẩn hẳn phần nghiệp vụ kế
// toán (tab "Công việc" và 3 mục công nợ kế toán) để nhân viên HCNS không tick/ghi nhầm. Server
// vẫn chặn độc lập ở lib/debtScope.js — đây chỉ là lớp giao diện cho đỡ nhầm.
// `canUncheck` = được bỏ tick việc đã hoàn thành (quyền `uncheck_task`, xem lib/checklistScope.js).
// Tách khỏi `isTrueAdmin` vì từ 01/10/2026 trưởng phòng cũng có thể được cấp quyền này; còn
// `isTrueAdmin` vẫn giữ riêng cho việc nặng hơn là sửa "trễ hạn" thành "đúng hạn".
// `canReview` = được đóng/gỡ dấu "TP đã kiểm tra" (quyền `review_checklist` + đang làm trưởng
// đúng phòng của công ty này, xem lib/checklistScope.js). Người không có quyền vẫn THẤY dấu —
// nhân viên biết tháng của mình đã được soát chưa — chỉ là bấm không được.
// `onReviewed` = báo trang cha nạp lại, để huy hiệu "✔ TP" ngoài danh sách công ty đổi theo ngay.
// `reviewInit` = dấu kiểm tra trang cha đã nạp sẵn (undefined = không có, component tự đi hỏi).
// Phải kèm `reviewMonth`/`reviewYear` là kỳ mà dấu đó thuộc về — người dùng đổi tháng ngay trong
// component này được, lúc đó dấu truyền xuống không còn đúng kỳ nữa.
export default function ClientChecklist({ client, clientMonth, onMonthChange, onDebtSaved, defaultPanel = 'work', isAdmin = false, isTrueAdmin = false, canUncheck = false, canReview = false, onReviewed = null, reviewInit = undefined, reviewMonth = null, reviewYear = null, hcnsClient: hcnsClientProp = null, context = 'ketoan', toolbarExtra = null }) {
  const hcnsOnly = context === 'hcns'
  // Công ty thu phí KHÔNG VAT (lib/ctyDacThu.js, sql/45): phiếu ĐNTT không tách VAT 1,08
  const khongVat = client?.khong_vat === true
  const heSoVat = khongVat ? 1 : 1.08
  const hauToVat = khongVat ? ' (không VAT)' : ' (chưa VAT)'
  // Tab "Công việc HCNS" chỉ dành cho người làm HCNS. Kế toán mở hồ sơ công ty có tick DV HCNS
  // mà thấy tab này thì rất dễ tick nhầm việc của phòng khác.
  // MẶC ĐỊNH ẨN cho tới khi biết chắc có quyền — hiện ra rồi mới ẩn thì cái nhấp nháy đó cũng đủ
  // để ai đó bấm vào, mà đó đúng là thứ đang muốn tránh.
  const [canHcnsWork, setCanHcnsWork] = useState(hcnsOnly)
  // Tạm khóa ghi công nợ tay (lib/khoaGhiTay.js, anh chốt 03/12/2026): chưa biết vai trò thì coi như khóa — máy chủ cũng chặn
  const [khoaTay, setKhoaTay] = useState(KHOA_GHI_TAY_CONG_NO)
  // Khoá tick tay việc "Gửi mail bộ báo cáo thuế" (lib/khoaTickMail.js, anh chốt 14/12/2026): app tự tick theo mail;
  // hoTro = quản trị / trưởng phòng của công ty này được tick hỗ trợ kèm lý do. Máy chủ chặn thật, đây chỉ làm mờ.
  const [khoaMail, setKhoaMail] = useState({ khoaMail: false, hoTro: false })
  useEffect(() => {
    let alive = true
    fetch('/api/admin/task-toggle?clientId=' + client.id).then(r => r.json())
      .then(j => { if (alive && j && !j.error) setKhoaMail({ khoaMail: !!j.khoaMail, hoTro: !!j.hoTro }) }).catch(() => {})
    return () => { alive = false }
  }, [client.id])
  useEffect(() => {
    if (!KHOA_GHI_TAY_CONG_NO) return
    let alive = true
    layMe().then(me => { if (alive && me && !me.error) setKhoaTay(biKhoaGhiTay(me)) }).catch(() => {})
    return () => { alive = false }
  }, [])
  const now = new Date()
  const [tasks,        setTasks]        = useState([])
  const [loading,      setLoading]      = useState(false)
  const [toggling,     setToggling]     = useState(null)
  const [panel,        setPanel]        = useState(defaultPanel)
  // Kỳ mở sẵn của tab "📊 Báo cáo KH" — nút "📊 Lập BC" cạnh việc gửi báo cáo thuế truyền kỳ suy từ tên việc
  const [bcKy,         setBcKy]         = useState(null)
  // Bảng 20 mục kiểm tra cuối năm (QT.09): năm mở sẵn của tab + tình trạng nghiệm thu để NHẮC ở việc Gửi / Nộp BCTC năm
  // (chỉ cảnh báo, không chặn — anh chốt 14/12/2026). undefined = chưa hỏi / không cần hỏi.
  const [ktNam,        setKtNam]        = useState(null)
  const [ntBctc,       setNtBctc]       = useState(undefined)
  const [extraRows,    setExtraRows]    = useState([])
  const [b1Label,      setB1Label]      = useState('')
  const [b1Amount,     setB1Amount]     = useState('')
  // Dòng B2 cố định cho phí DV HCNS — chỉ dựng khi công ty có tick "Có sử dụng DV HCNS", để
  // khách nhìn phiếu là tách bạch được phí kế toán với phí HCNS.
  const [hcnsLabel,    setHcnsLabel]    = useState('')
  const [hcnsAmount,   setHcnsAmount]   = useState('')
  const [hcnsTasks,        setHcnsTasks]        = useState(null)
  const [hcnsTasksLoading, setHcnsTasksLoading] = useState(false)
  const [hcnsToggling,     setHcnsToggling]     = useState(null)
  const [qrContent,    setQrContent]    = useState('')
  // Trang cha có thể truyền sẵn (trang Phòng HCNS); các trang kế toán không truyền thì component
  // tự lấy khi mở panel công nợ/ĐNTT — một chỗ xử lý, khỏi phải sửa cả 3 trang gọi tới.
  const [hcnsClient,   setHcnsClient]   = useState(hcnsClientProp)
  const [debtType,     setDebtType]     = useState(hcnsOnly ? 'hcns' : 'ketoan')
  const [debtAmount,   setDebtAmount]   = useState('')
  const [debtNote,     setDebtNote]     = useState('')
  const [savingDebt,   setSavingDebt]   = useState(false)
  const [debtHistory,  setDebtHistory]  = useState(null)
  // Tổng CÒN PHẢI THU của các hồ sơ Dịch vụ khác đang mở — hiện ngay trên tiêu đề tab để không phải
  // bấm vào mới biết công ty còn nợ khoản dịch vụ khác. null = chưa nạp.
  const [dvkConLai, setDvkConLai] = useState(null)
  // Phí ĐÚNG của từng tháng (từ /api/admin/debt-history) — panel công nợ phải theo tháng đang
  // chọn trên thẻ công ty, không được dùng monthly_fee sống.
  const [feeByPeriod,  setFeeByPeriod]  = useState({})
  const [hcnsFeeByPeriod, setHcnsFeeByPeriod] = useState({})
  // Kỳ nào đã chuyển thành "nợ tồn" — { 'ketoan:2026-8': { rolled, remaining } }. Phần chưa thu
  // của kỳ đó KHÔNG còn nằm ở kỳ gốc nữa, thu tiếp phải thu ở tab "Nợ tồn cũ" (xem AGENTS.md).
  const [rolloverByPeriod, setRolloverByPeriod] = useState({})
  const [oldDebtAmount, setOldDebtAmount] = useState('')
  const [oldDebtNote,   setOldDebtNote]   = useState('')
  const [savingOldDebt, setSavingOldDebt] = useState(false)
  const [creds,        setCreds]        = useState([])
  const [credsLoading, setCredsLoading] = useState(false)
  const [editCred,     setEditCred]     = useState(null)
  const [savingCred,   setSavingCred]   = useState(false)
  const [showPass,     setShowPass]     = useState({})
  const [files,        setFiles]        = useState([])
  const [filesLoading, setFilesLoading] = useState(false)
  const [uploading,    setUploading]    = useState(false)
  const [fileError,    setFileError]    = useState('')
  const [history,      setHistory]      = useState([])
  const [showHistory,  setShowHistory]  = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)

  const monthOpts = []
  let y = now.getFullYear(), m = now.getMonth() + 1
  for (let i = 0; i < 12; i++) {
    monthOpts.push({ y, m, label: 'T' + m + '/' + y })
    m--; if (m === 0) { m = 12; y-- }
  }
  const selOpt = monthOpts.find(o => o.m === clientMonth) || monthOpts[0]
  const selYear = selOpt.y

  useEffect(() => { loadTasks() }, [clientMonth, client.id])

  // Checklist tháng này có việc Gửi / Nộp BCTC năm → hỏi bảng 20 mục của năm tài chính trước đã nghiệm thu chưa.
  const coViecBctcNam = !hcnsOnly && tasks.some(t => laViecBctcNam(t.name))
  useEffect(() => {
    if (!coViecBctcNam) { setNtBctc(undefined); return }
    let huy = false
    fetch(`/api/admin/kiem-tra-cuoi-nam?clientId=${client.id}&nam=${namBctcCuaChecklist(selYear)}`).then(r => r.json()).then(j => {
      if (huy) return
      setNtBctc(j.error || j.ngoaiDot ? undefined : !!j.bang?.nghiemThu)
    }).catch(() => {})
    return () => { huy = true }
  }, [coViecBctcNam, client.id, selYear])

  // Dấu "TP đã kiểm tra" của ĐÚNG (công ty, tháng) đang mở. null = chưa ai soát; undefined = chưa
  // đọc xong.
  //
  // Trang phòng đã nạp sẵn dấu của cả phòng trong /api/admin/room và truyền xuống `reviewInit`,
  // nên nút hiện ra NGAY cùng lúc với các nút khác. Chỉ khi không có sẵn (trang khác), hoặc khi
  // người dùng tự đổi tháng trong ô chọn ở đây, mới phải đi hỏi riêng.
  const initDungKy = reviewInit !== undefined && reviewMonth === clientMonth && reviewYear === selYear
  const [review, setReview] = useState(initDungKy ? reviewInit : undefined)
  const [reviewBusy, setReviewBusy] = useState(false)
  // So sánh theo GIÁ TRỊ, không theo định danh object: trang cha dựng lại object mới mỗi lần
  // render, nếu phụ thuộc vào định danh thì mỗi lần cha render lại là dấu vừa bấm xong bị ghi đè
  // ngược về giá trị cũ cho tới khi cha tải lại xong.
  const initKey = JSON.stringify(reviewInit ?? null)
  useEffect(() => {
    if (initDungKy) { setReview(reviewInit); return }
    let alive = true
    setReview(undefined)
    fetch('/api/admin/checklist-review?clientId=' + client.id + '&year=' + selYear + '&month=' + clientMonth,
      { cache: 'no-store' })
      .then(r => r.json())
      .then(j => { if (alive) setReview(j.data || null) })
      .catch(() => { if (alive) setReview(null) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client.id, clientMonth, selYear, initDungKy, initKey])

  const toggleReview = async () => {
    if (!canReview || reviewBusy) return

    // Hộp thoại xác nhận — anh chốt 14/10/2026: dấu này phải có tính RÀNG BUỘC với trưởng phòng,
    // không phải một cú bấm cho xong. Nên nói rõ đang xác nhận điều gì, trên công ty nào, kỳ nào,
    // và lúc này đang có mấy việc xong — bấm nhầm công ty hay nhầm tháng là lộ ra ngay ở dòng đó.
    // Đếm y như chỗ hiển thị trong chính bảng checklist bên dưới (status 'done_*'), để con số
    // trong hộp thoại khớp với cái trưởng phòng đang nhìn thấy.
    const soXong = tasks.filter(t => t.status && t.status.startsWith('done')).length
    if (!review) {
      // Checklist chưa tải xong thì BỎ HẲN dòng "Hiện có" — thà thiếu một dòng còn hơn bắt trưởng
      // phòng ký vào "0/0 việc" trong khi công ty đang có 4/14 (anh gặp thật 14/10/2026).
      const dongSoViec = tasks.length
        ? 'Hiện có : ' + soXong + '/' + tasks.length + ' việc được đánh dấu hoàn thành\n'
        : ''
      const dongY = window.confirm(
        'XÁC NHẬN KIỂM TRA CÔNG VIỆC\n'
        + 'Công ty : ' + (client.name || '') + '\n'
        + 'Kỳ      : T' + clientMonth + '/' + selYear + '\n'
        + dongSoViec
        + '\n'
        + 'Xác nhận ĐÃ KIỂM TRA checklist công việc của công ty trong kỳ này, và các việc đang'
        + ' được đánh dấu hoàn thành là chính xác.\n'
        + 'Hệ thống sẽ ghi lại tên và thời điểm xác nhận của bạn.')
      if (!dongY) return
    } else {
      // Gỡ dấu thì nhẹ hơn, nhưng vẫn hỏi: gỡ xong là mất tên và thời điểm của lần xác nhận trước,
      // không xem lại được.
      if (!window.confirm('Gỡ dấu đã kiểm tra của T' + clientMonth + '/' + selYear + '?\n'
        + '\nTên và thời điểm của lần xác nhận trước sẽ bị xoá.')) return
    }

    setReviewBusy(true)
    try {
      const res = await fetch('/api/admin/checklist-review', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: client.id, year: selYear, month: clientMonth, reviewed: !review }),
      })
      const json = await res.json()
      if (json.error) { alert(json.error); return }
      setReview(json.data || null)
      if (onReviewed) onReviewed()
    } catch (_) {
      alert('Không lưu được dấu kiểm tra. Kiểm tra lại đường truyền rồi bấm lại.')
    } finally { setReviewBusy(false) }
  }

  // Quyền xem tab "Công việc HCNS". Hỏi ngay trong component thay vì bắt 3 trang gọi nó (Checklist
  // công việc, Công nợ của tôi, Phòng nghiệp vụ) cùng nạp dữ liệu phân quyền — ba chỗ là ba chỗ
  // có thể quên. Cả hai nguồn đều có bộ đệm nên không tốn thêm request.
  useEffect(() => {
    if (hcnsOnly) return
    let alive = true
    ;(async () => {
      try {
        const [me, perm] = await Promise.all([
          layMe().catch(() => ({})),
          loadPermissionData(),
        ])
        if (alive) setCanHcnsWork(can(me?.roles || [], 'view_hcns', perm))
      } catch { /* không đọc được quyền -> giữ nguyên trạng thái ẩn */ }
    })()
    return () => { alive = false }
  }, [hcnsOnly])

  // Mất quyền trong lúc đang mở tab HCNS (đổi vai trò ở tab khác) -> đưa về tab Công việc.
  useEffect(() => {
    if (panel === 'hcns_work' && !canHcnsWork) setPanel('work')
  }, [panel, canHcnsWork])

  // Đổi tháng khi đang mở tab "Công việc HCNS" thì phải tải lại checklist của đúng tháng đó.
  useEffect(() => {
    if (panel === 'hcns_work' && canHcnsWork) loadHcnsTasks()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientMonth, selYear])

  useEffect(() => {
    if (defaultPanel === 'debt') {
      setDebtType(hcnsOnly ? 'hcns' : 'ketoan')
      loadDebtHistory()
    }
    if (defaultPanel === 'info') loadCreds()
    if (defaultPanel === 'files') loadFiles()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client.id])

  // Tự điền sẵn số tiền ĐÃ ghi nhận cho đúng tháng/loại đang xem (lấy từ lịch sử thu) — giúp
  // nhân viên thấy ngay số hiện tại để sửa lại khi phát hiện cập nhật nhầm công ty, thay vì
  // phải tự nhớ/đoán số cũ. Nếu tháng này chưa có ghi nhận gì, gợi ý mặc định = phí tháng (ketoan).
  useEffect(() => {
    if (panel !== 'debt' || debtType === 'no_ton' || !debtHistory) return
    const amt = recordedAmount(debtType)
    if (amt > 0) setDebtAmount(String(amt))
    else if (debtType === 'ketoan') setDebtAmount(String(feeForSelected('ketoan') || ''))
    else if (debtType === 'hcns') setDebtAmount(String(feeForSelected('hcns') || ''))
    else setDebtAmount('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debtHistory, debtType, clientMonth, selYear, panel])

  const loadTasks = async () => {
    setLoading(true)
    try {
      const res = await fetch(
        '/api/admin/room/client-tasks?clientId=' + client.id +
        '&month=' + clientMonth + '&year=' + selYear +
        '&reportType=' + (client.report_type || 'monthly')
      )
      const json = await res.json()
      setTasks(json.tasks || [])
    } catch (_) {}
    setLoading(false)
  }

  // Điền dòng B2 (phí HCNS) trên phiếu ĐNTT. Tách hàm riêng vì cần gọi từ 2 chỗ: lúc mở panel
  // (đã có sẵn dữ liệu) và lúc dữ liệu HCNS về sau (mở thẳng ĐNTT).
  const seedHcnsRow = (hc) => {
    if (!hc) return
    const periodLabel = hc.fee_period === 'quarterly'
      ? 'Q' + Math.ceil(clientMonth / 3) + '/' + selYear
      : 'T' + clientMonth + '/' + selYear
    setHcnsLabel('Phí dịch vụ HCNS ' + periodLabel + hauToVat)
    // hcns_fee đã gồm VAT (cùng quy ước clients.monthly_fee) — tách ra để B2 là số chưa VAT.
    setHcnsAmount(hc.hcns_fee ? String(Math.round(Number(hc.hcns_fee) / heSoVat)) : '')
  }

  const ensureHcnsClient = async () => {
    if (hcnsClient) return hcnsClient
    try {
      const res = await fetch('/api/admin/hcns/debt-history?clientId=' + client.id)
      const json = await res.json()
      if (json.hcnsClient) { setHcnsClient(json.hcnsClient); seedHcnsRow(json.hcnsClient) }
      return json.hcnsClient || null
    } catch (_) { return null }
  }

  const loadDebtHistory = async () => {
    // Chạy riêng, không chờ: lỗi/chậm ở đây không được chặn lịch sử công nợ bên dưới.
    fetch('/api/admin/other-services?clientId=' + client.id, { cache: 'no-store' })
      .then(r => r.json())
      .then(j => setDvkConLai((j.data || []).filter(x => x.status !== 'done').reduce((a, x) => a + (Number(x.remain) || 0), 0)))
      .catch(() => {})
    try {
      // Chỉ bỏ qua khi CHẮC CHẮN công ty không dùng HCNS. Field undefined (trang chưa trả về
      // uses_hcns) thì vẫn hỏi — route trả hcnsClient=null rất nhẹ nếu không có.
      const askHcns = client.uses_hcns !== false || !!hcnsClient
      const [main, hcns] = await Promise.all([
        fetch('/api/admin/debt-history?clientId=' + client.id).then(r => r.json()).catch(() => ({})),
        askHcns
          ? fetch('/api/admin/hcns/debt-history?clientId=' + client.id).then(r => r.json()).catch(() => ({}))
          : Promise.resolve({}),
      ])
      // Lịch sử thu HCNS nằm ở bảng riêng — gộp vào cùng danh sách, phân biệt bằng type='hcns'.
      setDebtHistory([...(main.data || []), ...(hcns.data || [])])
      setFeeByPeriod(main.feeByPeriod || {})
      setHcnsFeeByPeriod(hcns.feeByPeriod || {})
      setRolloverByPeriod(main.rolloverByPeriod || {})
      if (hcns.hcnsClient) setHcnsClient(hcns.hcnsClient)
    } catch (_) {
      setDebtHistory([])
    }
  }

  const loadCreds = async () => {
    setCredsLoading(true)
    try {
      const res = await fetch('/api/admin/credentials?clientId=' + client.id)
      const json = await res.json()
      setCreds(json.creds || [])
    } catch (_) {}
    setCredsLoading(false)
  }

  const loadHistory = async () => {
    setHistoryLoading(true)
    try {
      const res = await fetch('/api/admin/client-history?clientId=' + client.id)
      const json = await res.json()
      setHistory(json.log || [])
    } catch (_) {}
    setHistoryLoading(false)
  }

  const loadFiles = async () => {
    setFilesLoading(true)
    try {
      const res = await fetch('/api/admin/client-files?clientId=' + client.id)
      const json = await res.json()
      setFiles(json.files || [])
    } catch (_) {}
    setFilesLoading(false)
  }

  const uploadFile = async (fileList) => {
    if (!fileList || fileList.length === 0) return
    setUploading(true); setFileError('')
    try {
      for (const file of fileList) {
        const fd = new FormData()
        fd.append('file', file)
        fd.append('clientId', client.id)
        const res = await fetch('/api/admin/client-files', { method: 'POST', body: fd })
        const json = await res.json()
        if (json.error) { setFileError(json.error); break }
      }
      await loadFiles()
    } catch (_) {
      setFileError('Tải file thất bại, vui lòng thử lại')
    }
    setUploading(false)
  }

  const deleteFile = async (path) => {
    if (!window.confirm('Xóa file này?')) return
    await fetch('/api/admin/client-files?path=' + encodeURIComponent(path), { method: 'DELETE' })
    await loadFiles()
  }

  // Checklist định kỳ HÀNG THÁNG của khách "thời kỳ" — danh sách công việc suy ra từ mẫu
  // "DV HCNS Thời Kỳ" đang active, nên sửa mẫu là mọi công ty cập nhật theo ngay.
  const loadHcnsTasks = async () => {
    setHcnsTasksLoading(true)
    try {
      const res = await fetch('/api/admin/hcns/recurring-tasks?clientId=' + client.id +
        '&year=' + selYear + '&month=' + clientMonth)
      setHcnsTasks(await res.json())
    } catch (_) { setHcnsTasks(null) }
    setHcnsTasksLoading(false)
  }

  // Việc "Cập nhật số lượng nhân sự" — mở ô nhập thay vì tick thẳng (xem HeadcountForm).
  const [hcFormFor, setHcFormFor] = useState(null)
  const toggleHcnsTask = async (templateTaskId, done, extra = {}) => {
    const hc = hcnsClient || await ensureHcnsClient()
    if (!hc) return
    setHcnsToggling(templateTaskId)
    try {
      const supabase = createClient()
      const { data: sd } = await supabase.auth.getSession()
      const res = await fetch('/api/admin/hcns/task-toggle', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'recurring', hcnsClientId: hc.id, templateTaskId,
          year: selYear, month: clientMonth, done,
          staffId: sd.session ? sd.session.user.id : null,
          ...extra,
        }),
      })
      const json = await res.json()
      if (json.error) alert('Không lưu được: ' + json.error)
      else { setHcFormFor(null); await loadHcnsTasks() }
    } catch (_) { alert('Không lưu được, vui lòng thử lại') }
    setHcnsToggling(null)
  }

  const openPanel = (p) => {
    if (panel === p) { setPanel(null); return }
    setPanel(p)
    if (p === 'debt') {
      setDebtType(hcnsOnly ? 'hcns' : 'ketoan')
      setDebtNote('')
      loadDebtHistory()
    }
    if (p === 'dntt') {
      setExtraRows([])
      loadDebtHistory()   // cần dòng chốt nợ tồn để tính đúng dòng A của phiếu tháng đang chọn
      // Hồ sơ "Dịch vụ khác" còn phải thu tự thành dòng trên phiếu — trước đây nhân viên phải tự gõ
      // lại, dễ quên hẳn một dịch vụ đã làm. Số trên phiếu là số CHƯA VAT (như B1/B2) nên chia 1.08;
      // nhân viên vẫn sửa/xoá dòng được trước khi mở PDF.
      fetch('/api/admin/other-services?clientId=' + client.id, { cache: 'no-store' })
        .then(r => r.json())
        .then(j => {
          const con = (j.data || []).filter(s => s.status !== 'done' && s.remain > 0)
          if (con.length) {
            setExtraRows(con.map(s => ({
              desc: s.name + hauToVat,
              amount: String(Math.round(s.remain / heSoVat)),
            })))
          }
        })
        .catch(() => {})
      const periodLabel = client.fee_period === 'quarterly'
        ? 'Q' + Math.ceil(clientMonth / 3) + '/' + selYear
        : 'T' + clientMonth + '/' + selYear
      setB1Label('Phí dịch vụ kế toán ' + periodLabel + hauToVat)
      // client.monthly_fee đã bao gồm VAT (nhập ở "Thêm công ty") — tách VAT ngay khi mở panel để
      // B1 hiển thị/tính toán đúng số "chưa VAT" xuyên suốt (khớp label + khớp file ĐNTT in ra)
      setB1Amount(client.monthly_fee ? String(Math.round(Number(client.monthly_fee) / heSoVat)) : '')
      // B2 — phí HCNS. Nếu chưa có dữ liệu HCNS (mở thẳng ĐNTT mà chưa mở tab Công nợ) thì lấy
      // về đã, effect bên dưới sẽ tự điền vào B2 khi có.
      setHcnsLabel(''); setHcnsAmount('')
      if (hcnsClient) seedHcnsRow(hcnsClient)
      else if (client.uses_hcns !== false) ensureHcnsClient()
      // Nội dung QR mặc định — nhân viên sửa được trước khi "Mở PDF" nếu cần (vd đổi cách viết
      // mã khách hàng, thêm ghi chú riêng...). Chỉ đặt lại mặc định khi MỞ panel, không tự
      // đồng bộ lại nếu đổi tháng/quý trong lúc panel đang mở (giống hệt b1Label/b1Amount).
      const periodCodeQr = client.fee_period === 'quarterly' ? 'Q' + Math.ceil(clientMonth / 3) : 'T' + String(clientMonth).padStart(2, '0')
      const clientCodeQr = client.client_code || client.tax_code || ''
      setQrContent(clientCodeQr + '_TTPhiDichVu_' + periodCodeQr + '_Savitax')
    }
    if (p === 'hcns_work') loadHcnsTasks()
    if (p === 'info') { setEditCred(null); setShowHistory(false); loadCreds() }
    if (p === 'files') { setFileError(''); loadFiles() }
    if (p === 'bckh') setBcKy(null)
  }

  const saveCred = async () => {
    if (!editCred?.category) return
    setSavingCred(true)
    try {
      const supabase = createClient()
      const { data: sd } = await supabase.auth.getSession()
      const userId = sd.session?.user?.id || null
      await fetch('/api/admin/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...editCred, clientId: client.id, updatedBy: userId }),
      })
      setEditCred(null)
      await loadCreds()
    } catch (_) {}
    setSavingCred(false)
  }

  const deleteCred = async (id) => {
    if (!window.confirm('Xóa thông tin này?')) return
    const supabase = createClient()
    const { data: sd } = await supabase.auth.getSession()
    const userId = sd.session?.user?.id || ''
    await fetch('/api/admin/credentials?id=' + id + '&updatedBy=' + userId, { method: 'DELETE' })
    await loadCreds()
  }

  // Số tiền đã ghi nhận cho đúng tháng/loại đang xem (dùng để phát hiện sửa giảm + cảnh báo)
  // Phí ĐÚNG của tháng đang chọn trên thẻ công ty, theo từng mục công nợ. Mọi chỗ cần "phí của
  // kỳ này" phải đi qua đây — dùng thẳng client.monthly_fee sẽ ra phí SỐNG hiện tại và hiển thị
  // sai khi xem lại tháng cũ của công ty đã đổi phí.
  // Tháng GHI phí kế toán: công ty thu theo QUÝ thì mọi tháng trong quý đều ghi / đọc ở THÁNG CUỐI QUÝ (kỳ thu) — tiền
  // ghi vào tháng giữa quý không được tính cho quý nào và máy chủ đã chặn (save-debt, anh duyệt 01/11/2026). Xem T10
  // thì đã thu = số ghi ở T12 (vd khách trả trước phần T10), lưu cũng vào T12.
  const thangGhi = (type) => (type === 'ketoan' && client.fee_period === 'quarterly' ? Math.ceil(clientMonth / 3) * 3 : clientMonth)

  const feeForSelected = (type) => type === 'hcns'
    ? (hcnsFeeByPeriod[selYear + '-' + clientMonth] ?? (Number(hcnsClient?.hcns_fee) || 0))
    : (feeByPeriod[selYear + '-' + thangGhi(type)] ?? feeByPeriod[selYear + '-' + clientMonth] ?? (Number(client.monthly_fee) || 0))

  const recordedAmount = (type) => {
    if (!debtHistory) return 0
    const m = thangGhi(type)
    const rec = debtHistory.find(h => h.year === selYear && h.month === m && (h.type || 'ketoan') === type)
    return rec ? Number(rec.amount) || 0 : 0
  }

  const saveDebt = async () => {
    if (!debtAmount) return
    // Quá hạn thì kỳ đó ĐÃ chuyển thành nợ tồn — ghi tiếp vào ô của kỳ đó là ghi trùng một khoản
    // tiền hai lần (một ở kỳ gốc, một ở nợ tồn). Áp cho CẢ phí HCNS: từ khi phí HCNS cũng chuyển
    // nợ tồn (lib/hcnsRollover.js) thì mục này có đúng rủi ro như phí kế toán.
    // Gia hạn thu (lib/ctyDacThu.js) chỉ áp phí kế toán: hạn sửa lùi thêm N tháng
    if ((debtType === 'ketoan' || debtType === 'hcns') && !isTrueAdmin && isPastEditDeadline(selYear, thangGhi(debtType), new Date(), 10, debtType === 'ketoan' ? (client?.gia_han_thu_thang || 0) : 0)) {
      alert([
        'Đã quá hạn cập nhật công nợ ' + (debtType === 'hcns' ? 'DV HCNS ' : '') +
          'của Tháng ' + clientMonth + '/' + selYear + '.',
        '',
        'Khoản chưa thu của kỳ này đã chuyển sang "Nợ tồn cũ" — vui lòng thu ở mục đó.',
      ].join('\n'))
      return
    }
    const paid = Number(String(debtAmount).replace(/\D/g, ''))
    // Khách chuyển khoản GỘP phí kế toán + phí HCNS mà nhân viên ghi nguyên cục vào phí kế toán →
    // %-công nợ vượt 100% và phí HCNS treo thành nợ oan (ca NĂM SAO, NGÂN KHIÊM PHÁT T9/2026).
    if (debtType === 'ketoan' && hcnsClient) {
      const feeKt = feeForSelected('ketoan')
      const feeHc = feeForSelected('hcns')
      if (feeHc > 0 && feeKt > 0 && paid > feeKt) {
        const dungBangTong = paid === feeKt + feeHc
        const ok = window.confirm(
          'Số tiền ' + fmt(paid) + 'đ LỚN HƠN phí kế toán kỳ này (' + fmt(feeKt) + 'đ).\n\n' +
          (dungBangTong
            ? 'Số này ĐÚNG BẰNG phí kế toán ' + fmt(feeKt) + 'đ + phí HCNS ' + fmt(feeHc) + 'đ — '
            : 'Công ty này có cả phí HCNS ' + fmt(feeHc) + 'đ — ') +
          'nếu khách chuyển gộp cả hai thì phải tách ra:\n' +
          '  • Phí kế toán: ' + fmt(feeKt) + 'đ\n' +
          '  • Phí HCNS: ' + fmt(feeHc) + 'đ (chọn mục "🏢 Dịch vụ HCNS" để ghi)\n\n' +
          'Bấm OK nếu đây ĐÚNG LÀ toàn bộ tiền phí kế toán.\n' +
          'Bấm Hủy để sửa lại (app điền sẵn ' + fmt(feeKt) + 'đ cho phí kế toán).'
        )
        if (!ok) { setDebtAmount(String(feeKt)); return }
      }
    }
    const prevAmt = recordedAmount(debtType)
    // Sửa GIẢM số tiền đã ghi nhận (vd nhập nhầm công ty) — cảnh báo rõ trước khi lưu
    if (paid < prevAmt) {
      const fee = feeForSelected(debtType)
      const remainAfter = debtType === 'ketoan' ? Math.max(0, fee - paid) : 0
      const statusMsg = debtType === 'ketoan'
        ? '\nTrạng thái công ty sẽ chuyển từ "Đã thu đủ" về "Còn phải thu" (còn thiếu ' + fmt(remainAfter) + 'đ).'
        : ''
      const ok = window.confirm(
        'Bạn đang SỬA GIẢM số tiền đã thu từ ' + fmt(prevAmt) + 'đ xuống ' + fmt(paid) + 'đ cho ' + client.name + ' — tháng ' + clientMonth + '/' + selYear + '.' +
        statusMsg + '\n\nXác nhận sửa lại?'
      )
      if (!ok) return
    }
    setSavingDebt(true)
    try {
      const supabase = createClient()
      const { data: sd } = await supabase.auth.getSession()
      const userId = sd.session ? sd.session.user.id : null

      const endpoint = debtType === 'hcns' ? '/api/admin/hcns/save-debt' : '/api/admin/save-debt'
      const basePayload = {
        clientId:  client.id,
        year:      selYear,
        month:     thangGhi(debtType),   // công ty quý: lưu vào tháng cuối quý (kỳ thu)
        amount:    paid,
        note:      debtNote || null,
        createdBy: userId,
      }
      if (debtType !== 'hcns') basePayload.type = debtType

      const post = (extra) => fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...basePayload, ...extra }),
      }).then(r => r.json().then(j => ({ status: r.status, json: j })))

      let { status, json } = await post({})

      // 409 + prevUnpaid = tháng trước chưa thu mà vẫn còn hạn ghi nhận. Khách hay trả tiền tháng
      // trước vào đầu tháng sau, ghi nhầm vào tháng đang mở thì tháng trước vĩnh viễn là "chưa
      // thu" -> KPI tụt oan và qua ngày 10 hệ thống ghi nó thành nợ tồn ảo.
      // CỐ Ý vẫn cho ghi vào tháng hiện tại: có khách thật sự bỏ tháng trước rồi trả tháng này,
      // ép cứng sẽ đẻ ra lỗi ngược chiều mà lúc đó tháng cũ sắp đóng sổ, không sửa được nữa.
      if (status === 409 && json.prevUnpaid) {
        const p = json.prevUnpaid
        const toPrev = window.confirm(
          p.message + '\n\n' +
          'Bấm OK để ghi vào ' + p.targetLabel + ' (thường là đúng).\n' +
          'Bấm Hủy nếu khoản này thật sự là tiền của ' + p.currentLabel + '.'
        )
        if (toPrev) {
          // Sửa thẳng vào basePayload chứ không chỉ truyền thêm cho lần gọi này: nếu số tiền còn
          // vượt trần thì các lần gọi tiếp theo (rải kỳ / ghi đúng phí kỳ) phải nhắm ĐÚNG tháng
          // vừa dời sang, không phải tháng đang mở trên màn hình.
          basePayload.year = p.year
          basePayload.month = p.month
          basePayload.monthConfirmed = true
          ;({ status, json } = await post({}))
        } else {
          const keep = window.confirm(
            'Ghi ' + fmt(paid) + 'đ vào ' + p.currentLabel + ' dù ' + p.targetLabel +
            ' còn thiếu ' + fmt(p.remain) + 'đ?\n\n' +
            p.targetLabel + ' sẽ bị tính là chưa thu (%-công nợ của kỳ đó tụt) và nằm ở nợ tồn.'
          )
          if (!keep) { setSavingDebt(false); return }
          basePayload.monthConfirmed = true
          ;({ status, json } = await post({}))
        }
      }

      // 409 = số tiền vượt phí kỳ. Hỏi lại người dùng theo đúng tình huống thay vì chặn cứng —
      // xem lib/feeCap.js để hiểu vì sao không được ghi dồn nhiều kỳ vào một tháng.
      if (status === 409 && json.cap) {
        const cap = json.cap
        if (cap.kind === 'split') {
          const list = cap.suggestedPeriods.map(p => 'T' + p.month + '/' + p.year).join(', ')
          const agree = window.confirm(
            cap.message + '\n\nGhi thành ' + cap.periods + ' kỳ, mỗi kỳ ' + fmt(cap.perPeriod) + 'đ:\n' +
            list + '\n\nĐồng ý ghi thành ' + cap.periods + ' kỳ?'
          )
          if (!agree) { setSavingDebt(false); return }
          const periods = cap.suggestedPeriods.map(p => ({ ...p, amount: cap.perPeriod }))
          ;({ status, json } = await post({ periods }))
        } else if (cap.kind === 'excess') {
          const debtNow = Number(cap.otherDebt) || 0
          // Phần dư được TỰ ĐỘNG trừ vào nợ tồn (chốt 2026-09-09) — trước đây chỉ nhắc nhân viên
          // tự vào mục "Nợ tồn cũ" ghi tay, rất dễ quên nên tiền đã thu vẫn treo thành nợ.
          const willApply = Math.min(cap.excess, debtNow)
          const leftOver  = cap.excess - willApply
          const agree = window.confirm(
            cap.message + '\n\nBấm OK để ghi ' + fmt(cap.feeForPeriod) + 'đ cho kỳ này' +
            (willApply > 0 ? ', và tự động trừ ' + fmt(willApply) + 'đ vào nợ tồn' : '') + '.' +
            (leftOver > 0
              ? '\n\nLƯU Ý: còn thừa ' + fmt(leftOver) + 'đ vượt quá nợ tồn hiện có — phần này ' +
                'app KHÔNG tự ghi, anh/chị kiểm tra lại rồi ghi cho kỳ phù hợp.'
              : '')
          )
          if (!agree) { setSavingDebt(false); return }
          ;({ status, json } = await post({ amount: cap.feeForPeriod, force: true }))

          // Chỉ trừ nợ tồn khi dòng phí kỳ đã lưu xong — tránh trừ nợ tồn cho khoản chưa ghi được.
          if (!json.error && willApply > 0) {
            const oldRes = await fetch('/api/admin/save-old-debt', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                clientId: client.id, amount: willApply, createdBy: userId,
                note: debtNote || ('Phần dư khi thu phí T' + basePayload.month + '/' + basePayload.year),
              }),
            }).then(r => r.json()).catch(() => ({ error: 'Không gọi được' }))
            if (oldRes.error) {
              alert('Đã ghi phí kỳ, NHƯNG trừ nợ tồn thất bại: ' + oldRes.error +
                '\n\nVui lòng vào mục "Nợ tồn cũ" ghi tay ' + fmt(willApply) + 'đ.')
            } else {
              alert('Đã ghi ' + fmt(cap.feeForPeriod) + 'đ cho kỳ này và trừ ' + fmt(oldRes.paid) +
                'đ vào nợ tồn. Nợ tồn còn lại: ' + fmt(oldRes.remainingOtherDebt) + 'đ.' +
                (leftOver > 0 ? '\n\nCòn thừa ' + fmt(leftOver) + 'đ chưa ghi — kiểm tra lại giúp.' : ''))
            }
          }
        }
      }

      if (json.error) {
        alert('Lưu thất bại: ' + json.error)
        setSavingDebt(false)
        return
      }
      if (json.warning) alert(json.warning)
      setDebtAmount(''); setDebtNote('')
      await loadDebtHistory()
      if (onDebtSaved) onDebtSaved()
    } catch (e) {
      alert('Lưu thất bại, vui lòng thử lại')
    }
    setSavingDebt(false)
  }

  const saveOldDebt = async () => {
    if (!oldDebtAmount) return
    setSavingOldDebt(true)
    try {
      const supabase = createClient()
      const { data: sd } = await supabase.auth.getSession()
      const userId = sd.session ? sd.session.user.id : null
      const paid = Number(String(oldDebtAmount).replace(/\D/g, ''))

      const res = await fetch('/api/admin/save-old-debt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: client.id, amount: paid, note: oldDebtNote || null, createdBy: userId }),
      })
      const json = await res.json()
      if (json.error) {
        alert('Lưu thất bại: ' + json.error)
        setSavingOldDebt(false)
        return
      }
      setOldDebtAmount(''); setOldDebtNote('')
      await loadDebtHistory()
      if (onDebtSaved) onDebtSaved()
    } catch (e) {
      alert('Lưu thất bại, vui lòng thử lại')
    }
    setSavingOldDebt(false)
  }

  const toggleTask = async (task) => {
    const isDone = task.status.startsWith('done')
    // Bỏ tick làm MẤT DẤU "hoàn thành đúng hạn" gốc mà KPI chấm theo, nên phải có quyền
    // `uncheck_task` và công ty phải trong phạm vi của mình. Hỏi lại một câu để khỏi bấm nhầm.
    // Server chặn độc lập ở lib/checklistScope.js — đây chỉ là lớp giao diện.
    if (isDone) {
      if (!canUncheck) return
      if (!confirm('Bỏ đánh dấu hoàn thành việc này?')) return
    } else if (ntBctc === false && laViecBctcNam(task.name)) {
      // QT.09: công ty đã nghiệm thu 20 mục mới gửi / nộp BCTC năm. Năm đầu chỉ nhắc, không chặn.
      if (!confirm(`Công ty chưa được trưởng phòng nghiệm thu 20 mục kiểm tra dữ liệu năm ${namBctcCuaChecklist(selYear)} (QT.09).\n\nVẫn đánh dấu hoàn thành việc này?`)) return
    }

    // Việc gửi mail bộ báo cáo thuế: app tự tick theo mail. Nhân viên không tick tay; trưởng phòng / quản trị tick hỗ trợ có lý do.
    let lyDo
    if (!isDone && khoaMail.khoaMail && laViecKhoaTickMail(task.name)) {
      if (!khoaMail.hoTro) {
        alert('Việc này app tự tick khi mail gửi khách về hộp công nợ (nhớ CC hộp công nợ, tiêu đề đúng tên công ty + kỳ).\n\nMail đã gửi mà chưa được tick thì báo trưởng phòng tick hỗ trợ.')
        return
      }
      lyDo = prompt('Tick hỗ trợ việc gửi mail cho ' + client.name + '.\nGiờ hoàn thành tính theo lúc này. Ghi lý do (vì sao mail không tự tick):')
      if (lyDo === null) return
      if (lyDo.trim().length < LY_DO_TOI_THIEU) { alert('Cần ghi lý do, ít nhất ' + LY_DO_TOI_THIEU + ' ký tự.'); return }
    }

    setToggling(task.id)
    const supabase = createClient()
    const { data: sd } = await supabase.auth.getSession()
    const userId = sd.session ? sd.session.user.id : null

    const res = await fetch('/api/admin/task-toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId:  client.id,
        taskDefId: task.id,
        year:      selYear,
        month:     clientMonth,
        isDone,
        userId,
        recordId:  task.rec ? task.rec.id : null,
        ...(lyDo !== undefined ? { lyDo } : {}),
      }),
    })
    const json = await res.json()
    if (json.error) { console.error('Toggle error:', json.error); if (res.status === 403 || res.status === 400) alert(json.error) }
    setToggling(null)
    await loadTasks()
  }

  // Quản trị sửa 1 task "Hoàn thành trễ hạn" → "Hoàn thành đúng hạn" (chỉnh done_at về đúng ngày hạn)
  const overrideToOnTime = async (task) => {
    if (!task.rec) return
    setToggling(task.id)
    try {
      const res = await fetch('/api/admin/task-override', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recordId: task.rec.id, year: selYear, month: clientMonth, deadlineDay: task.deadline_day }),
      })
      const json = await res.json()
      if (json.error) alert('Sửa thất bại: ' + json.error)
      await loadTasks()
    } catch (_) {
      alert('Sửa thất bại, vui lòng thử lại')
    }
    setToggling(null)
  }

  const doneTasks  = tasks.filter(t => t.status === 'done_ontime').length
  const totalTasks = tasks.length
  const pct = totalTasks === 0 ? 0 : Math.round(doneTasks / totalTasks * 100)
  const days = Array.from(new Set(tasks.map(t => t.deadline_day))).sort((a,b)=>a-b)
  // Ngày hạn của checklist HCNS. Việc chưa đặt hạn (null) xếp cuối, không lẫn vào các ngày thật.
  const hcnsDays = Array.from(new Set((hcnsTasks?.tasks || []).map(t => t.deadlineDay || null)))
    .sort((a, b) => (a === null ? 99 : a) - (b === null ? 99 : b))

  const extraTotal = extraRows.reduce((s, r) => s + (Number(r.amount)||0), 0)
  // b1Amount đã được tách VAT sẵn khi mở panel (xem openPanel) — đây là số "chưa VAT" thật
  const b1AmountNum = Number(b1Amount) || 0
  const hcnsAmountNum = hcnsClient ? (Number(hcnsAmount) || 0) : 0
  // Số dòng B CỐ ĐỊNH còn lại trên phiếu (phí dịch vụ + phí HCNS) — nhân viên xoá dòng nào thì các
  // dòng dịch vụ khác tự dịch số lên, khớp với phiếu PDF (app/api/admin/dntt).
  const soDongCoDinh = ((b1Label || b1Amount) ? 1 : 0) + ((hcnsClient && (hcnsLabel || hcnsAmount)) ? 1 : 0)
  const subTotal   = b1AmountNum + hcnsAmountNum + extraTotal
  // Nợ tồn trên phiếu tháng đang chọn: bỏ phần đã chuyển nợ tồn của chính kỳ đó trở về sau — trùng với dòng B (lib/noTonDntt.js)
  const prevBal    = noTonChoDntt(client.other_debt, Object.entries(rolloverByPeriod || {}).map(([k, v]) => {
    const [y, m] = k.split(':')[1].split('-').map(Number)
    return { year: y, month: m, remaining: v.remaining }
  }), selYear, clientMonth)
  // "Tồn" (A) đã là số gồm VAT sẵn — lấy thẳng, không nhân 1.08 nữa
  const prevBalVat = prevBal
  // Sai số làm tròn ÷1,08 kéo về số tròn nghìn — cùng hàm với phiếu PDF (lib/noTonDntt.js vatPhieu)
  const vatAmt     = vatPhieu(subTotal, [b1AmountNum, hcnsAmountNum, ...extraRows.map(r => Number(r.amount) || 0)].filter(v => v > 0).length, khongVat ? 0 : 0.08)
  const totalB     = subTotal + vatAmt
  const totalC     = prevBalVat + totalB
  const credsByCat = {}
  for (const c of creds) {
    if (!credsByCat[c.category]) credsByCat[c.category] = []
    credsByCat[c.category].push(c)
  }

  const btn = (p, icon, label, active, inactive) =>
    <button key={p} onClick={() => openPanel(p)}
      className={'text-xs px-2.5 py-1.5 border rounded-lg font-medium flex-shrink-0 transition-colors ' +
        (panel === p ? active : inactive)}>
      {icon} {label}
    </button>

  return (
    <div className="border-t border-gray-100 bg-gray-50">
      {/* ── Header: Fee + buttons + month + progress ── */}
      <div className="px-3 pt-2.5 pb-2 flex items-center gap-2 bg-white border-b border-gray-100 flex-wrap">
        {/* Trong Phòng HCNS: phí HCNS đứng trước, phí kế toán lùi về sau và ghi rõ nhãn — trước đây
            chỉ hiện mỗi phí kế toán nên dễ tưởng đó là phí HCNS. */}
        {hcnsOnly && (
          <div className="bg-sky-600 text-white text-sm font-bold px-3 py-1.5 rounded-lg leading-none flex-shrink-0">
            HCNS: {fmt(hcnsClient?.hcns_fee || 0)}đ
            <span className="font-normal opacity-90">
              /{(hcnsClient?.fee_period || client.fee_period) === 'quarterly' ? 'Quý' : 'Tháng'}
            </span>
          </div>
        )}
        <div className={'text-sm font-bold px-3 py-1.5 rounded-lg leading-none flex-shrink-0 ' +
          (hcnsOnly ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-blue-600 text-white')}>
          {hcnsOnly && <span className="font-normal">Kế toán: </span>}{fmt(client.monthly_fee)}đ
        </div>
        {client.other_debt > 0 && (
          <div className={'text-xs font-bold px-2 py-1.5 rounded-lg leading-none flex-shrink-0 ' +
            (hcnsOnly ? 'bg-orange-50 text-orange-700 border border-orange-200' : 'bg-orange-500 text-white')}>
            Tồn{hcnsOnly ? ' (KT+HCNS)' : ''}: {fmt(client.other_debt)}đ
          </div>
        )}
        {btn('info', '🔐', 'Thông tin',
          'bg-purple-600 text-white border-purple-600',
          'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100')}
        {!hcnsOnly && btn('work', '✅', 'Công việc',
          'bg-blue-600 text-white border-blue-600',
          'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100')}
        {hcnsClient && canHcnsWork && btn('hcns_work', '🏢', 'Công việc HCNS',
          'bg-sky-600 text-white border-sky-600',
          'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100')}
        {btn('dntt', '📄', 'ĐNTT',
          'bg-indigo-600 text-white border-indigo-600',
          'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100')}
        {btn('debt', '💰', 'Công nợ',
          'bg-green-600 text-white border-green-600',
          'bg-green-50 text-green-700 border-green-200 hover:bg-green-100')}
        {!hcnsOnly && btn('bckh', '📊', 'Báo cáo KH',
          'bg-[#8B1A1A] text-white border-[#8B1A1A]',
          'bg-[#FBF5EA] text-[#8B1A1A] border-[#E8D3A9] hover:bg-[#F6EAD2]')}
        {!hcnsOnly && client.is_hkd !== true && btn('ktcn', '🧾', 'Kiểm tra cuối năm',
          'bg-teal-600 text-white border-teal-600',
          'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100')}
        {btn('files', '📁', 'Tài liệu',
          'bg-amber-600 text-white border-amber-600',
          'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100')}
        {/* Dấu "TP đã kiểm tra" của tháng đang xem — anh chốt 14/10/2026: "công ty nào trưởng
            phòng kiểm tra sẽ có nút tick để admin biết và kiểm tra lại".
            Ba trạng thái phân biệt bằng CẢ viền lẫn màu (viền đứt = chưa kiểm), không chỉ bằng
            màu — nhìn lướt qua hàng nút nhiều màu này vẫn đọc ra ngay.
            Ẩn trong Phòng HCNS: dấu nói về checklist KẾ TOÁN, hiện ở đó chỉ gây nhầm. */}
        {!hcnsOnly && (
          <button type="button" onClick={toggleReview}
            disabled={!canReview || reviewBusy || review === undefined || loading}
            title={review
              ? 'TP đã kiểm tra' + (review.reviewedName ? ': ' + review.reviewedName : '')
                + ' lúc ' + fmtDate(review.reviewedAt)
                + (review.changed
                  ? '\nLúc kiểm có ' + review.doneCount + ' việc xong, hiện là ' + review.currentCount
                    + ' — checklist đã đổi sau khi kiểm.'
                  : '')
                + (canReview ? '\nBấm để gỡ dấu.' : '')
              : (canReview ? 'Bấm để đóng dấu đã kiểm tra tháng này' : 'Trưởng phòng của phòng này chưa kiểm tra tháng này')}
            className={'text-xs font-bold px-2.5 py-1.5 rounded-lg leading-none flex-shrink-0 border transition-colors '
              + (!canReview ? 'cursor-default ' : 'hover:opacity-90 ')
              // Lúc còn chờ đọc thì vẫn CHIẾM ĐÚNG CHỖ với màu nhạt, không ẩn đi rồi hiện ra —
              // ẩn/hiện làm cả hàng nút nhảy một nhịp (anh báo 14/10/2026).
              + (review === undefined
                ? 'bg-gray-50 text-gray-400 border-gray-200 border-dashed'
                : !review
                  ? 'bg-white text-[#8B1A1A] border-[#D9B978] border-dashed'
                  : review.changed
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : 'bg-[#8B1A1A] text-white border-[#8B1A1A]')}>
            {review === undefined
              ? '🔎 TP kiểm tra'
              : !review
                ? '🔎 TP kiểm tra'
                : review.changed
                  ? '⚠ TP kiểm ' + fmtDate(review.reviewedAt) + ' · đã đổi sau đó'
                  : '✔ TP đã kiểm' + (review.reviewedName ? ' · ' + review.reviewedName : '') + ' ' + fmtDate(review.reviewedAt)}
          </button>
        )}
        {/* Nút do trang cha gắn thêm (Phòng HCNS: Sửa phí HCNS / Ngưng DV HCNS). */}
        {toolbarExtra}
        <div className="flex-1" />
        {/* Trong Phòng HCNS: kỳ đã chọn ở bộ lọc đầu trang nên bỏ ô chọn tháng ở đây, và thanh %
            hiện %-công việc HCNS (không phải % checklist kế toán — hai số khác nhau, dễ nhầm). */}
        {!hcnsOnly && (
          <>
            <select value={clientMonth} onChange={e => onMonthChange(Number(e.target.value))}
              className="text-xs px-2 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white font-medium flex-shrink-0">
              {monthOpts.map(mo => <option key={mo.label} value={mo.m}>{mo.label}</option>)}
            </select>
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <div className="w-16 h-2 bg-gray-100 rounded-full overflow-hidden">
                <div className={'h-full rounded-full transition-all ' + barClr(pct)} style={{ width: pct + '%' }} />
              </div>
              <span className={'text-xs font-bold ' + pctClr(pct)}>{pct}%</span>
              <span className="text-xs text-gray-400">{doneTasks}/{totalTasks}</span>
            </div>
          </>
        )}
        {hcnsOnly && hcnsTasks?.totalCount > 0 && (
          <span className="flex items-center gap-1.5 flex-shrink-0">
            <span className={'text-xs font-bold ' + pctClr(hcnsTasks.percent)}>{hcnsTasks.percent}%</span>
            <span className="text-xs text-gray-400">{hcnsTasks.doneCount}/{hcnsTasks.totalCount} việc HCNS</span>
          </span>
        )}
      </div>

      {/* ── Panel: Thông tin ── */}
      {panel === 'info' && (
        <div className="mx-3 my-2 bg-white border border-purple-200 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-purple-50 border-b border-purple-100 flex items-center justify-between">
            <p className="text-xs font-bold text-purple-800">🔐 Thông tin đăng nhập — {client.name}</p>
            <button onClick={() => setEditCred({ category: '', label: '', username: '', password: '', extra: '', note: '' })}
              className="text-xs px-3 py-1 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium transition-colors">
              + Thêm
            </button>
          </div>
          {editCred !== null && (
            <div className="p-3 border-b border-purple-100 bg-purple-50 space-y-2">
              <p className="text-xs font-semibold text-purple-800">{editCred.id ? '✎ Sửa thông tin' : '+ Thêm thông tin'}</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-gray-500 mb-0.5 block">Loại thông tin *</label>
                  <select value={editCred.category}
                    onChange={e => setEditCred(p => ({ ...p, category: e.target.value }))}
                    className="w-full px-2 py-1.5 border border-purple-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-400 bg-white">
                    <option value="">-- Chọn loại --</option>
                    {CRED_CATS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-0.5 block">Nhãn (VD: Vietcombank)</label>
                  <input value={editCred.label || ''} onChange={e => setEditCred(p => ({ ...p, label: e.target.value }))}
                    placeholder="Để trống nếu không cần"
                    className="w-full px-2 py-1.5 border border-purple-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-400" />
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-0.5 block">Tên đăng nhập / Email</label>
                  <input value={editCred.username || ''} onChange={e => setEditCred(p => ({ ...p, username: e.target.value }))}
                    placeholder="username / email / MST..."
                    className="w-full px-2 py-1.5 border border-purple-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-400" />
                </div>
                <div>
                  <label className="text-xs text-gray-500 mb-0.5 block">Mật khẩu / PIN</label>
                  {/* Sửa dòng đã có mật khẩu mà người sửa không được xem chuỗi: để trống nghĩa là
                      GIỮ NGUYÊN mật khẩu cũ (server không ghi đè khi không nhận chuỗi mới). */}
                  <input value={editCred.password || ''} onChange={e => setEditCred(p => ({ ...p, password: e.target.value }))}
                    placeholder={editCred.id && !editCred.password && editCred.hasPassword
                      ? 'Để trống = giữ nguyên mật khẩu cũ' : 'Mật khẩu...'}
                    className="w-full px-2 py-1.5 border border-purple-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-400" />
                </div>
                <div className="col-span-2">
                  <label className="text-xs text-gray-500 mb-0.5 block">Thông tin thêm (hạn, số TK, OTP...)</label>
                  <input value={editCred.extra || ''} onChange={e => setEditCred(p => ({ ...p, extra: e.target.value }))}
                    placeholder="VD: Hạn 31/12/2025, Số TK: 1234567..."
                    className="w-full px-2 py-1.5 border border-purple-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-400" />
                </div>
                <div className="col-span-2">
                  <label className="text-xs text-gray-500 mb-0.5 block">Ghi chú</label>
                  <input value={editCred.note || ''} onChange={e => setEditCred(p => ({ ...p, note: e.target.value }))}
                    placeholder="Ghi chú thêm..."
                    className="w-full px-2 py-1.5 border border-purple-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-purple-400" />
                </div>
              </div>
              <div className="flex gap-2 justify-end">
                <button onClick={() => setEditCred(null)}
                  className="text-xs px-3 py-1.5 border border-gray-200 rounded-lg text-gray-500 hover:bg-gray-50 transition-colors">
                  Hủy
                </button>
                <button onClick={saveCred} disabled={savingCred || !editCred.category}
                  className="text-xs px-4 py-1.5 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 font-medium transition-colors">
                  {savingCred ? '...' : '✓ Lưu'}
                </button>
              </div>
            </div>
          )}
          {credsLoading ? (
            <div className="flex justify-center py-4">
              <div className="w-4 h-4 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : creds.length === 0 && editCred === null ? (
            <p className="text-xs text-gray-400 text-center py-5">Chưa có thông tin đăng nhập nào<br/><span className="text-purple-400">Nhấn &quot;+ Thêm&quot; để bắt đầu</span></p>
          ) : (
            <div className="divide-y divide-gray-50">
              {CRED_CATS.filter(cat => credsByCat[cat.key]?.length > 0).map(cat => (
                <div key={cat.key} className="px-3 py-2.5">
                  <p className="text-xs font-semibold text-purple-700 mb-1.5">{cat.label}</p>
                  <div className="space-y-1.5">
                    {credsByCat[cat.key].map(cr => (
                      <div key={cr.id} className="bg-gray-50 rounded-lg px-2.5 py-2 flex items-start gap-2">
                        <div className="flex-1 min-w-0 space-y-0.5">
                          {cr.label && <p className="text-xs font-semibold text-purple-700">{cr.label}</p>}
                          {cr.username && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs text-gray-400 w-9 flex-shrink-0">User:</span>
                              <span className="text-xs font-mono text-gray-800 select-all break-all">{cr.username}</span>
                            </div>
                          )}
                          {/* Không có quyền xem chuỗi: API không gửi cr.password về nữa, chỉ báo
                              hasPassword để biết là CÓ mật khẩu mà không đọc được. */}
                          {(cr.password || cr.hasPassword) && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs text-gray-400 w-9 flex-shrink-0">Pass:</span>
                              <span className="text-xs font-mono text-gray-800 select-all">
                                {cr.password ? (showPass[cr.id] ? cr.password : '••••••') : '••••••'}
                              </span>
                              {cr.password ? (
                                <button onClick={() => setShowPass(p => ({ ...p, [cr.id]: !p[cr.id] }))}
                                  className="text-gray-400 hover:text-purple-600 ml-0.5 leading-none text-xs">
                                  {showPass[cr.id] ? '🙈' : '👁'}
                                </button>
                              ) : (
                                <span className="text-[10px] text-gray-400 italic">(không có quyền xem)</span>
                              )}
                            </div>
                          )}
                          {cr.extra && <p className="text-xs text-blue-600 mt-0.5 break-all">{cr.extra}</p>}
                          {cr.note && <p className="text-xs text-gray-400 italic mt-0.5">{cr.note}</p>}
                        </div>
                        <div className="flex gap-0.5 flex-shrink-0">
                          <button onClick={() => setEditCred({ ...cr })}
                            className="text-xs px-1.5 py-1 text-purple-600 hover:bg-purple-50 rounded transition-colors">✎</button>
                          <button onClick={() => deleteCred(cr.id)}
                            className="text-xs px-1.5 py-1 text-red-400 hover:bg-red-50 rounded transition-colors">✕</button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Lịch sử thay đổi */}
          <div className="border-t border-gray-100">
            <button onClick={() => { setShowHistory(p => !p); if (!showHistory) loadHistory() }}
              className="w-full px-3 py-2 flex items-center justify-between text-xs text-gray-500 hover:bg-gray-50 transition-colors">
              <span>🕘 Lịch sử thay đổi</span>
              <span className={'transition-transform ' + (showHistory ? 'rotate-180' : '')}>▾</span>
            </button>
            {showHistory && (
              historyLoading ? (
                <div className="flex justify-center py-3">
                  <div className="w-4 h-4 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : history.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-3">Chưa có thay đổi nào được ghi nhận</p>
              ) : (
                <div className="divide-y divide-gray-50 max-h-64 overflow-y-auto">
                  {history.map(h => (
                    <div key={h.id} className="px-3 py-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-gray-700 truncate">
                          {h.entity_label || h.entity} — {h.field}
                        </span>
                        <span className="text-gray-400 flex-shrink-0">
                          {new Date(h.changed_at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-gray-500 mt-0.5">
                        {h.action === 'create' ? (
                          <span className="text-green-600">+ Tạo mới: {h.new_value}</span>
                        ) : h.action === 'delete' ? (
                          <span className="text-red-500">− Đã xóa: {h.old_value}</span>
                        ) : (
                          <>
                            <span className="text-gray-400 line-through">{h.old_value || '(trống)'}</span>
                            {' → '}
                            <span className="text-gray-700 font-medium">{h.new_value || '(trống)'}</span>
                          </>
                        )}
                      </p>
                      {h.staff?.full_name && (
                        <p className="text-gray-400 mt-0.5">bởi {h.staff.full_name}</p>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* ── Panel: ĐNTT ── */}
      {panel === 'dntt' && (
        <div className="mx-3 my-2 bg-white border border-indigo-200 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-indigo-50 border-b border-indigo-100 flex items-center justify-between">
            <p className="text-xs font-bold text-indigo-800">📄 Phiếu Đề Nghị Thanh Toán — T{clientMonth}/{selYear}</p>
            <button onClick={() => {
              const url = '/api/admin/dntt?clientId=' + client.id +
                '&month=' + clientMonth + '&year=' + selYear +
                '&b1Label=' + encodeURIComponent(b1Label) +
                '&b1Amount=' + encodeURIComponent(b1AmountNum) +
                (hcnsClient ? '&hcnsLabel=' + encodeURIComponent(hcnsLabel) +
                  '&hcnsAmount=' + encodeURIComponent(hcnsAmountNum) : '') +
                '&qrContent=' + encodeURIComponent(qrContent) +
                (extraRows.filter(r=>r.desc||r.amount).length > 0
                  ? '&extra=' + encodeURIComponent(JSON.stringify(extraRows.filter(r=>r.desc||r.amount)))
                  : '')
              window.open(url, '_blank')
            }}
              className="text-xs px-3 py-1 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors font-medium">
              🖨️ Mở PDF
            </button>
          </div>
          <div className="p-3 text-xs">
            <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs min-w-[480px]">
              <thead>
                <tr className="bg-indigo-700 text-white">
                  <th className="border border-indigo-600 px-2 py-1 w-10">Mã</th>
                  <th className="border border-indigo-600 px-2 py-1 text-left">Diễn giải</th>
                  <th className="border border-indigo-600 px-2 py-1 w-28 text-right">Số tiền (đ)</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-amber-50">
                  <td className="border border-gray-200 px-2 py-1 text-center font-bold">A</td>
                  <td className="border border-gray-200 px-2 py-1 font-semibold">Số tiền kỳ trước chuyển sang (đã gồm VAT 8%)</td>
                  <td className="border border-gray-200 px-2 py-1 text-right">{prevBal > 0 ? fmt(prevBalVat) : '–'}</td>
                </tr>
                <tr className="bg-green-50">
                  <td className="border border-gray-200 px-2 py-1 text-center font-bold">B</td>
                  <td className="border border-gray-200 px-2 py-1 font-semibold">Phí phát sinh kỳ này</td>
                  <td className="border border-gray-200 px-2 py-1 text-right font-bold">{fmt(totalB)}</td>
                </tr>
                {/* Xoá được dòng phí dịch vụ: có lúc tách 2 phiếu riêng — một phiếu phí hàng kỳ,
                    một phiếu dịch vụ khác. Xoá rồi muốn lấy lại thì đóng/mở lại tab ĐNTT. */}
                {(b1Label || b1Amount) && (
                <tr className="bg-indigo-50/50">
                  <td className="border border-gray-200 px-2 py-1 text-center text-gray-500">B1</td>
                  <td className="border border-gray-200 px-1 py-0.5">
                    <input value={b1Label} onChange={e => setB1Label(e.target.value)}
                      className="w-full px-1.5 py-0.5 border border-indigo-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400" />
                  </td>
                  <td className="border border-gray-200 px-1 py-0.5">
                    <div className="flex items-center gap-1">
                      <input type="text" inputMode="numeric"
                        value={b1Amount ? Number(b1Amount).toLocaleString('vi-VN') : ''}
                        onChange={e => setB1Amount(e.target.value.replace(/\D/g,''))}
                        className="w-full px-1.5 py-0.5 border border-indigo-200 rounded text-xs text-right focus:outline-none focus:ring-1 focus:ring-indigo-400" />
                      <button title="Xoá dòng phí dịch vụ khỏi phiếu này"
                        onClick={() => { setB1Label(''); setB1Amount('') }}
                        className="text-red-400 hover:text-red-600 flex-shrink-0">✕</button>
                    </div>
                  </td>
                </tr>
                )}
                {hcnsClient && (hcnsLabel || hcnsAmount) && (
                  <tr className="bg-sky-50">
                    <td className="border border-gray-200 px-2 py-1 text-center text-gray-500">B2</td>
                    <td className="border border-gray-200 px-1 py-0.5">
                      <input value={hcnsLabel} onChange={e => setHcnsLabel(e.target.value)}
                        className="w-full px-1.5 py-0.5 border border-sky-300 rounded text-xs focus:outline-none focus:ring-1 focus:ring-sky-400" />
                    </td>
                    <td className="border border-gray-200 px-1 py-0.5">
                      <div className="flex items-center gap-1">
                        <input type="text" inputMode="numeric"
                          value={hcnsAmount ? Number(hcnsAmount).toLocaleString('vi-VN') : ''}
                          onChange={e => setHcnsAmount(e.target.value.replace(/\D/g,''))}
                          className="w-full px-1.5 py-0.5 border border-sky-300 rounded text-xs text-right focus:outline-none focus:ring-1 focus:ring-sky-400" />
                        <button title="Xoá dòng phí HCNS khỏi phiếu này"
                          onClick={() => { setHcnsLabel(''); setHcnsAmount('') }}
                          className="text-red-400 hover:text-red-600 flex-shrink-0">✕</button>
                      </div>
                    </td>
                  </tr>
                )}
                {extraRows.map((r, i) => (
                  <tr key={i} className="bg-indigo-50">
                    <td className="border border-gray-200 px-2 py-1 text-center text-gray-500">B{i + soDongCoDinh + 1}</td>
                    <td className="border border-gray-200 px-1 py-0.5">
                      <input value={r.desc} onChange={e => { const nr=[...extraRows]; nr[i]={...nr[i],desc:e.target.value}; setExtraRows(nr) }}
                        placeholder="Diễn giải khoản thu..."
                        className="w-full px-1.5 py-0.5 border border-indigo-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-indigo-400" />
                    </td>
                    <td className="border border-gray-200 px-1 py-0.5">
                      <div className="flex items-center gap-1">
                        <input type="text" inputMode="numeric"
                          value={r.amount ? Number(r.amount).toLocaleString('vi-VN') : ''}
                          onChange={e => { const nr=[...extraRows]; nr[i]={...nr[i],amount:e.target.value.replace(/\D/g,'')}; setExtraRows(nr) }}
                          placeholder="0"
                          className="w-full px-1.5 py-0.5 border border-indigo-200 rounded text-xs text-right focus:outline-none focus:ring-1 focus:ring-indigo-400" />
                        <button onClick={() => setExtraRows(extraRows.filter((_,j)=>j!==i))}
                          className="text-red-400 hover:text-red-600 flex-shrink-0">✕</button>
                      </div>
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="border border-gray-200 px-2 py-1 text-center text-gray-400">VAT</td>
                  <td className="border border-gray-200 px-2 py-1 text-gray-500 italic">Thuế VAT 8%</td>
                  <td className="border border-gray-200 px-2 py-1 text-right text-gray-500">{fmt(vatAmt)}</td>
                </tr>
                <tr className="bg-red-50">
                  <td className="border border-gray-200 px-2 py-1 text-center font-bold">C=A+B</td>
                  <td className="border border-gray-200 px-2 py-1 font-bold">Tổng đề nghị thanh toán</td>
                  <td className="border border-gray-200 px-2 py-1 text-right font-bold text-red-600">{fmt(totalC)}</td>
                </tr>
              </tbody>
            </table>
            </div>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <button onClick={() => setExtraRows([...extraRows, {desc:'', amount:''}])}
                disabled={extraRows.length >= 6}
                className="text-xs px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg hover:bg-indigo-100 disabled:opacity-40 transition-colors font-medium">
                + Thêm dòng B{extraRows.length + soDongCoDinh + 1}
              </button>
              <div className="flex items-center gap-1.5 justify-end ml-auto">
                <label className="text-xs text-gray-400 flex-shrink-0">QR:</label>
                <input value={qrContent} onChange={e => setQrContent(e.target.value)}
                  className="w-[350px] px-1.5 py-0.5 border border-indigo-200 rounded text-xs font-mono text-indigo-600 text-right focus:outline-none focus:ring-1 focus:ring-indigo-400" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Panel: Công nợ ── */}
      {/* ── Panel: Công việc HCNS (checklist định kỳ hàng tháng của khách thời kỳ) ── */}
      {panel === 'hcns_work' && canHcnsWork && (
        <div className="mx-3 my-2 bg-white border border-sky-200 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-sky-50 border-b border-sky-100 flex items-center gap-2">
            <p className="text-xs font-bold text-sky-800 flex-1">
              🏢 {hcnsTasks?.templateName || 'Công việc HCNS'} — T{clientMonth}/{selYear}
            </p>
            {hcnsTasks && hcnsTasks.totalCount > 0 && (
              <span className={'text-xs font-bold px-2 py-0.5 rounded-full bg-white ' +
                (hcnsTasks.percent >= 90 ? 'text-[#2E6B3A]' : hcnsTasks.percent >= 70 ? 'text-[#87590B]' : 'text-[#B3261E]')}>
                {hcnsTasks.doneCount}/{hcnsTasks.totalCount} việc · {hcnsTasks.percent}%
              </span>
            )}
          </div>
          <div className="p-3 grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="lg:col-span-2">
            {hcnsTasksLoading && <p className="text-xs text-gray-400">Đang tải...</p>}
            {!hcnsTasksLoading && (!hcnsTasks || hcnsTasks.totalCount === 0) && (
              <p className="text-xs text-gray-400">
                Mẫu “DV HCNS Thời Kỳ” chưa có công việc nào — vào trang <b>Checklist HCNS</b> để khai báo.
              </p>
            )}
            {!hcnsTasksLoading && hcnsTasks?.tasks?.length > 0 && (
              <>
                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden mb-2">
                  <div className={'h-full rounded-full transition-all ' +
                    (hcnsTasks.percent >= 90 ? 'bg-[#2E6B3A]' : hcnsTasks.percent >= 70 ? 'bg-[#D89614]' : 'bg-[#B3261E]')}
                    style={{ width: hcnsTasks.percent + '%' }} />
                </div>
                {/* Gom theo NGÀY HẠN, y như tab Công việc của kế toán — nhân viên nhìn quen mắt và
                    thấy ngay hôm nay còn việc nào tới hạn. Việc không đặt hạn gom vào nhóm cuối. */}
                <div className="space-y-2">
                  {hcnsDays.map(day => {
                    const dayTasks  = hcnsTasks.tasks.filter(t => (t.deadlineDay || null) === day)
                    const dayDone   = dayTasks.filter(t => String(t.status).startsWith('done')).length
                    const dayOntime = dayTasks.filter(t => t.status === 'done_ontime').length
                    const allOntime = dayOntime === dayTasks.length && dayTasks.length > 0
                    return (
                      <div key={day ?? 'none'} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                        <div className={'flex items-center justify-between px-3 py-1.5 border-b ' +
                          (allOntime ? 'bg-green-50 border-green-100' : dayDone > 0 ? 'bg-yellow-50 border-yellow-100' : 'bg-gray-50 border-gray-100')}>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={'text-xs font-bold ' + (allOntime ? 'text-green-700' : 'text-gray-600')}>
                              {day ? 'Ngày ' + day + '/' + clientMonth : 'Không đặt hạn'}
                            </span>
                            {allOntime && <span className="text-xs text-green-600">✓ Hoàn thành đúng hạn</span>}
                            {!allOntime && dayDone === dayTasks.length && dayDone > 0 && (
                              <span className="text-xs text-orange-500">⚠ Hoàn thành trễ hạn</span>
                            )}
                          </div>
                          <span className={'text-xs font-semibold ' + pctClr(dayTasks.length ? Math.round(dayOntime / dayTasks.length * 100) : 100)}>
                            {dayOntime}/{dayTasks.length}
                          </span>
                        </div>
                        <div className="divide-y divide-gray-50">
                          {dayTasks.map(t => {
                            const st = STATUS_STYLE[t.status] || STATUS_STYLE.pending
                            const hc = t.requiresHeadcount ? hcnsTasks.headcount : null
                            const prevHc = hcnsTasks.prevHeadcount
                            return (
                              <div key={t.templateTaskId}>
                              <label
                                className="flex items-start gap-2.5 px-3 py-2 text-sm text-gray-700 cursor-pointer hover:bg-gray-50 flex-wrap">
                                <input type="checkbox" checked={t.done} disabled={hcnsToggling === t.templateTaskId}
                                  onChange={e => {
                                    // Việc bắt buộc nhập số nhân sự: tick = mở ô nhập; bỏ tick = xoá số tháng này.
                                    if (t.requiresHeadcount && e.target.checked) { setHcFormFor(hcFormFor === t.templateTaskId ? null : t.templateTaskId); return }
                                    if (t.requiresHeadcount && !e.target.checked &&
                                      !window.confirm('Bỏ tích sẽ xoá số nhân sự đã nhập của tháng này. Tiếp tục?')) return
                                    toggleHcnsTask(t.templateTaskId, e.target.checked)
                                  }}
                                  className="w-4 h-4 mt-0.5 accent-[#2E6B3A] flex-shrink-0" />
                                <span className={'flex-1 min-w-[140px] ' + (t.done ? 'line-through text-gray-400' : '')}>{t.name}</span>
                                {t.requiresHeadcount && !t.done && (
                                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-300 flex-shrink-0">
                                    Bắt buộc nhập số nhân sự
                                  </span>
                                )}
                                {hc && (
                                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-300 flex-shrink-0">
                                    {hc.headcount} người
                                    {hc.unchanged ? ' · không đổi'
                                      : prevHc ? (hc.headcount - prevHc.headcount === 0 ? ' · không đổi'
                                        : ' · ' + (hc.headcount > prevHc.headcount ? '+' : '') + (hc.headcount - prevHc.headcount)) : ''}
                                  </span>
                                )}
                                <span className={'text-xs font-medium flex-shrink-0 ' + st.text}>{st.label}</span>
                                {t.done && (
                                  <span className="text-xs text-gray-400 flex-shrink-0">
                                    {t.doneByName || ''}{t.doneAt ? ' · ' + fmtDate(t.doneAt) : ''}
                                  </span>
                                )}
                              </label>
                              {hcFormFor === t.templateTaskId && !t.done && (
                                <HeadcountForm prev={prevHc} month={clientMonth} busy={hcnsToggling === t.templateTaskId}
                                  onCancel={() => setHcFormFor(null)}
                                  onSave={extra => toggleHcnsTask(t.templateTaskId, true, extra)} />
                              )}
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
            </div>
            {/* Ghi chú nội bộ của công ty theo THÁNG — cùng khung với tag Thời điểm. */}
            <div className="lg:border-l lg:border-sky-100 lg:pl-3">
              <HcnsClientNotes hcnsClientId={hcnsClient?.id} year={selYear} month={clientMonth} />
            </div>
          </div>
        </div>
      )}

      {panel === 'debt' && (
        <div className="mx-3 my-2 bg-white border border-green-200 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-green-50 border-b border-green-100">
            <p className="text-xs font-bold text-green-800">💰 Công nợ — T{clientMonth}/{selYear}</p>
          </div>
          <div className="flex border-b border-gray-100">
            {[
              // Mở từ trang Phòng HCNS thì CHỈ có mục HCNS — 3 mục kế toán ẩn hẳn để không ghi nhầm.
              ...(hcnsOnly ? [] : [{ key: 'ketoan', label: '📋 Dịch vụ kế toán', hint: fmt(feeForSelected('ketoan')) + 'đ' + (client.fee_period === 'quarterly' ? '/Quý' : '/Tháng'), cls: 'text-blue-600' }]),
              // Mục HCNS chỉ hiện với công ty đã tick "Có sử dụng DV HCNS".
              ...(hcnsClient ? [{ key: 'hcns', label: '🏢 Dịch vụ HCNS',
                hint: feeForSelected('hcns') > 0 ? fmt(feeForSelected('hcns')) + 'đ' + (hcnsClient.fee_period === 'quarterly' ? '/Quý' : '/Tháng') : 'Chưa áp dụng tháng này' }] : []),
              ...(hcnsOnly ? [] : [
                // Hồ sơ Dịch vụ khác đi theo TỪNG THÁNG cho tới khi thu đủ — KHÔNG chuyển vào "Nợ tồn
                // cũ" khi quá hạn như phí kế toán (anh chốt 06/10/2026), nên số còn phải thu hiện ở đây.
                { key: 'khach',  label: '🗂 Dịch vụ khác', hint: dvkConLai > 0 ? fmt(dvkConLai) + 'đ còn phải thu' : 'Phát sinh khác', cls: dvkConLai > 0 ? 'text-orange-500' : '' },
                { key: 'no_ton', label: '📦 Nợ tồn cũ',    hint: fmt(client.other_debt) + 'đ còn nợ', cls: 'text-red-500' },
              ]),
            ].map(t => (
              <button key={t.key} onClick={() => { setDebtType(t.key); setDebtNote('') }}
                className={'flex-1 py-2 text-xs font-semibold transition-colors border-b-2 ' +
                  (debtType === t.key
                    ? 'text-green-700 border-green-500 bg-green-50'
                    : 'text-gray-400 border-transparent hover:text-gray-600')}>
                {t.label}
                {/* Màu theo loại tiền (anh chốt 06/10/2026): kế toán xanh dương, dịch vụ khác cam, nợ tồn đỏ
                    — chữ thường, không in đậm. */}
                <span className={'block text-xs font-normal mt-0.5 ' + (t.cls || 'text-gray-400')}>{t.hint}</span>
              </button>
            ))}
          </div>
          {debtType === 'no_ton' ? (
            <div className="p-3 space-y-2">
              <div className={'flex justify-between items-center px-3 py-2 rounded-lg text-xs ' +
                (Number(client.other_debt) > 0 ? 'bg-orange-50' : 'bg-green-50')}>
                <span className="text-gray-500">Nợ tồn cũ hiện tại (tách biệt phí tháng này):</span>
                <span className={'font-bold ' + (Number(client.other_debt) > 0 ? 'text-orange-600' : 'text-green-600')}>
                  {fmt(client.other_debt)}đ
                </span>
              </div>
              {khoaTay ? (
              <div className="px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                🔒 <b>Đang tạm khóa ghi công nợ tay.</b> Khoản khách chuyển khoản ghi ở trang <a href="/bank" className="underline font-medium">Đối soát ngân hàng</a> (app tự nhận công ty + kỳ). Tiền mặt / ngân hàng khác: nhờ quản trị ghi.
              </div>
              ) : (<>
              <div className="flex gap-2 items-end">
                <div className="flex-1">
                  <label className="text-xs text-gray-500 mb-0.5 block">Số tiền thu hồi nợ tồn cũ (đ)</label>
                  <input type="text" inputMode="numeric" autoFocus
                    value={oldDebtAmount ? Number(oldDebtAmount.replace(/\D/g,'')||0).toLocaleString('vi-VN') : ''}
                    onChange={e => setOldDebtAmount(e.target.value.replace(/\D/g,''))}
                    placeholder="Nhập số tiền đã thu..."
                    className="w-full px-2.5 py-1.5 border border-green-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-400" />
                  {oldDebtAmount && Number(oldDebtAmount) > Number(client.other_debt) && (
                    <p className="text-xs text-orange-500 mt-0.5">⚠ Vượt số nợ tồn còn lại — chỉ ghi nhận tối đa {fmt(client.other_debt)}đ</p>
                  )}
                </div>
                <button onClick={saveOldDebt} disabled={savingOldDebt || !oldDebtAmount}
                  className="px-4 py-1.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 transition-colors flex-shrink-0">
                  {savingOldDebt ? '...' : '✓ Lưu'}
                </button>
              </div>
              <input type="text" value={oldDebtNote} onChange={e => setOldDebtNote(e.target.value)}
                placeholder="Ghi chú: ngày chuyển khoản, số HĐ, kênh..."
                className="w-full px-2.5 py-1.5 border border-green-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-green-400" />
              </>)}
              {debtHistory && (() => {
                const filtered = debtHistory.filter(h => h.type === 'no_ton')
                return filtered.length > 0 ? (
                  <div className="mt-1 border-t border-gray-100 pt-2">
                    <p className="text-xs text-gray-400 font-semibold mb-1.5">Lịch sử thu nợ tồn:</p>
                    <div className="space-y-1">
                      {filtered.map((h, i) => (
                        <div key={i} className="flex items-center gap-2 text-xs py-1.5 px-2 bg-gray-50 rounded-lg">
                          <span className="text-gray-500 font-medium w-14 flex-shrink-0">T{h.month}/{h.year}</span>
                          <span className="text-gray-400 w-20 flex-shrink-0">📅 {fmtDate(h.created_at)}</span>
                          <span className="font-bold text-green-600">{fmt(h.amount)}đ</span>
                          {h.note && <span className="text-gray-400 truncate flex-1 italic">{h.note}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : <p className="text-xs text-gray-400 text-center py-2">Chưa có lịch sử thu nợ tồn</p>
              })()}
            </div>
          ) : debtType === 'khach' ? (
            // Dịch vụ khác giờ là HỒ SƠ (phải thu — đã thu — còn lại — đóng khi xong), không còn
            // là một ô "số đã thu" mỗi tháng. Xem components/DichVuKhac.js.
            <DichVuKhac client={client} year={selYear} month={clientMonth} canCloseEarly={isAdmin}
              onChanged={() => { loadDebtHistory(); onDebtSaved && onDebtSaved() }} />
          ) : (
          <div className="p-3 space-y-2">
            {(() => {
              // 'ketoan' và 'hcns' đều là mục CÓ mức phí cố định theo kỳ nên hiện tiến độ thu;
              // 'khach' không có mức phí nên chỉ hiện số đã thu.
              const isFeeType = debtType === 'ketoan' || debtType === 'hcns'
              // Phí và số đã thu đều lấy theo THÁNG ĐANG CHỌN trên thẻ công ty, không lấy số
              // của tháng mà trang cha đang xem — trước đây đổi tháng chỉ có tab Công việc đổi
              // theo, còn Công nợ vẫn hiện số của tháng cũ.
              // Phí HCNS cũng lấy theo THÁNG ĐANG CHỌN, không lấy hcns_fee sống: tháng TRƯỚC khi
              // công ty tách phí HCNS vẫn hiện "còn phải thu" phí HCNS trong khi phí kế toán
              // tháng đó còn là mức GỘP — đòi hai lần cùng một khoản (ca ĐẠI QUANG 23/09/2026).
              const fee = feeForSelected(debtType)
              const already = debtType === 'khach'
                ? recordedAmount('khach')
                : recordedAmount(debtType)
              // Kỳ ĐÃ chuyển nợ tồn: phần thiếu đã dời sang "Nợ tồn cũ" nên "còn phải thu" phải
              // lấy theo remaining_amount, KHÔNG lấy "phí trừ đã thu" — nếu không sẽ báo nợ oan
              // đúng khoản khách đã trả qua nợ tồn và nhân viên ghi thu lần hai (AGENTS.md).
              const roll = isFeeType ? rolloverByPeriod[debtType + ':' + selYear + '-' + thangGhi(debtType)] : null
              // Từ 05/11/2026: hết tháng là chuyển nợ tồn, nhưng tới hết ngày 10 tháng sau vẫn GHI VÀO KỲ được (app tự trừ nợ tồn)
              const giaHanKy = debtType === 'ketoan' ? (client?.gia_han_thu_thang || 0) : 0
              const rollTrongHan = !!roll && !isPastEditDeadline(selYear, thangGhi(debtType), new Date(), 10, giaHanKy)
              const hanGhiKy = (() => { const d = new Date(selYear, thangGhi(debtType) + giaHanKy, 10); return d.getDate() + '/' + (d.getMonth() + 1) })()
              // Công ty quý, đang xem tháng GIỮA quý: phần phải thu TỚI HẾT tháng đang xem = phí quý ÷ 3 × số tháng đã qua
              // của quý — trả đủ phần đó thì báo "đã thu đủ" 100% (anh yêu cầu 01/11/2026, ca PHƯƠNG NAM DD T10).
              const giuaQuy = debtType === 'ketoan' && thangGhi('ketoan') !== clientMonth
              const phanToiThang = giuaQuy ? Math.round(feeForSelected('ketoan') / 3 * (clientMonth - (thangGhi('ketoan') - 3))) : 0
              const remain = !isFeeType ? 0
                : roll ? Math.max(0, roll.remaining)
                : Math.max(0, fee - already)
              if (isFeeType && fee === 0) return null
              const feePeriodQuarterly = debtType === 'hcns'
                ? hcnsClient?.fee_period === 'quarterly'
                : client.fee_period === 'quarterly'
              // Tháng giữa quý: tiến độ tính theo phần TỚI HẾT tháng đang xem (đủ phần đó = 100%)
              const xetThang = giuaQuy && !roll && phanToiThang > 0
              const duThang = xetThang && already >= phanToiThang - 1
              const pctVong = xetThang ? Math.min(100, Math.round(already / phanToiThang * 100))
                : fee > 0 ? Math.min(100, Math.round((fee - remain) / fee * 100)) : 0
              const xanh = remain === 0 || duThang
              return (
                <div className={'flex items-center gap-3 px-3 py-2 rounded-lg text-xs ' +
                  (already === 0 ? 'bg-gray-50' : xanh ? 'bg-green-50' : 'bg-orange-50')}>
                  {isFeeType ? (
                    <>
                      <div className="flex-1 space-y-0.5">
                        <div className="flex justify-between">
                          <span className="text-gray-500">
                            {(debtType === 'hcns' ? 'Phí HCNS ' : 'Phí ') + (feePeriodQuarterly
                              ? 'quý ' + Math.ceil(clientMonth / 3) + '/' + selYear + ':'
                              : 'tháng ' + clientMonth + '/' + selYear + ':')}
                          </span>
                          <span className="font-semibold text-gray-700">{fmt(fee)}đ</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">{giuaQuy ? 'Đã thu (quý ' + Math.ceil(clientMonth / 3) + ', ghi ở T' + thangGhi('ketoan') + '):' : 'Đã thu:'}</span>
                          <span className={'font-semibold ' + (already > 0 ? 'text-green-600' : 'text-gray-400')}>{fmt(already)}đ</span>
                        </div>
                        {roll && (
                          <div className="flex justify-between">
                            <span className="text-gray-500">{rollTrongHan ? 'Tạm chuyển nợ tồn (vẫn ghi vào kỳ này tới hết ' + hanGhiKy + '):' : 'Đã chuyển nợ tồn:'}</span>
                            <span className="font-semibold text-gray-600">
                              {fmt(roll.rolled)}đ{roll.remaining < roll.rolled ? ' · đã thu qua nợ tồn ' + fmt(roll.rolled - roll.remaining) + 'đ' : ''}
                            </span>
                          </div>
                        )}
                        <div className="h-px bg-gray-200 my-0.5" />
                        <div className="flex justify-between">
                          <span className={'font-bold ' + (remain === 0 ? 'text-green-700' : 'text-orange-600')}>
                            {remain === 0 ? (roll ? '✓ Đã thu đủ (gồm thu qua nợ tồn)' : '✓ Đã thu đủ')
                              : roll && !rollTrongHan ? '⚠ Còn nợ tồn phải thu:' : '⚠ Còn phải thu:'}
                          </span>
                          <span className={'font-bold ' + (remain === 0 ? 'text-green-600' : 'text-orange-600')}>
                            {remain === 0 ? '0đ' : fmt(remain) + 'đ'}
                          </span>
                        </div>
                        {xetThang && remain > 0 && (
                          <div className={'flex justify-between font-bold ' + (duThang ? 'text-green-700' : 'text-orange-600')}>
                            <span>{duThang ? '✓ Đã thu đủ tới hết T' + clientMonth + ' — phần còn lại đến hạn T' + thangGhi('ketoan')
                              : '⚠ Phần tới hết T' + clientMonth + ' còn thiếu:'}</span>
                            <span>{duThang ? '' : fmt(phanToiThang - already) + 'đ'}</span>
                          </div>
                        )}
                      </div>
                      {fee > 0 && (
                        <div className="flex-shrink-0 w-10 h-10 relative">
                          <svg viewBox="0 0 36 36" className="w-10 h-10 -rotate-90">
                            <circle cx="18" cy="18" r="15.9" fill="none" stroke="#e5e7eb" strokeWidth="3" />
                            <circle cx="18" cy="18" r="15.9" fill="none"
                              stroke={xanh ? '#16a34a' : already > 0 ? '#f97316' : '#d1d5db'}
                              strokeWidth="3"
                              strokeDasharray={`${pctVong} 100`}
                              strokeLinecap="round" />
                          </svg>
                          <span className={'absolute inset-0 flex items-center justify-center text-xs font-bold ' +
                            (xanh ? 'text-green-600' : already > 0 ? 'text-orange-500' : 'text-gray-400')}>
                            {pctVong}%
                          </span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex justify-between flex-1">
                      <span className="text-gray-500">Đã thu dịch vụ khác T{clientMonth}/{selYear}:</span>
                      <span className={'font-semibold ' + (already > 0 ? 'text-blue-600' : 'text-gray-400')}>{fmt(already)}đ</span>
                    </div>
                  )}
                </div>
              )
            })()}
            {khoaTay ? (
            <div className="px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              🔒 <b>Đang tạm khóa ghi công nợ tay.</b> Khoản khách chuyển khoản ghi ở trang <a href="/bank" className="underline font-medium">Đối soát ngân hàng</a> (app tự nhận công ty + kỳ). Tiền mặt / ngân hàng khác: nhờ quản trị ghi.
            </div>
            ) : (<>
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label className="text-xs text-gray-500 mb-0.5 block">
                  {(recordedAmount(debtType) > 0 ? '✏️ Sửa số tiền đã thu — ' : 'Cập nhật số tiền đã thu — ') +
                    (debtType === 'ketoan' ? 'dịch vụ kế toán (đ)'
                      : debtType === 'hcns' ? 'dịch vụ HCNS (đ)'
                      : 'dịch vụ khác (đ)')}
                </label>
                <input type="text" inputMode="numeric" autoFocus
                  value={debtAmount ? Number(debtAmount.replace(/\D/g,'')||0).toLocaleString('vi-VN') : ''}
                  onChange={e => setDebtAmount(e.target.value.replace(/\D/g,''))}
                  placeholder={debtType === 'ketoan' ? 'Phí tháng: ' + fmt(feeForSelected('ketoan')) + 'đ'
                    : debtType === 'hcns' ? 'Phí HCNS: ' + fmt(feeForSelected('hcns')) + 'đ'
                    : 'Nhập số tiền...'}
                  className="w-full px-2.5 py-1.5 border border-green-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-400" />
                {debtAmount && (() => {
                  const val = Number(debtAmount.replace(/\D/g,''))
                  const prevAmt = recordedAmount(debtType)
                  if (prevAmt > 0 && val < prevAmt) {
                    return <p className="text-xs text-red-500 mt-0.5">↩️ Đang sửa GIẢM từ {fmt(prevAmt)}đ — kiểm tra kỹ trước khi lưu</p>
                  }
                  if (debtType === 'ketoan') {
                    const fee = feeForSelected('ketoan')
                    const remain = Math.max(0, fee - val)
                    if (val === 0) return null
                    if (remain > 0) return <p className="text-xs text-orange-500 mt-0.5">⚠ Sau khi lưu còn phải thu: {fmt(remain)}đ</p>
                    return <p className="text-xs text-green-600 mt-0.5">✓ Thu đủ phí dịch vụ kế toán tháng này</p>
                  }
                  return null
                })()}
              </div>
              <button onClick={saveDebt} disabled={savingDebt || !debtAmount}
                className="px-4 py-1.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50 transition-colors flex-shrink-0">
                {savingDebt ? '...' : '✓ Lưu'}
              </button>
            </div>
            <input type="text" value={debtNote} onChange={e => setDebtNote(e.target.value)}
              placeholder="Ghi chú: ngày chuyển khoản, số HĐ, kênh..."
              className="w-full px-2.5 py-1.5 border border-green-200 rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-green-400" />
            </>)}
            {debtHistory && (() => {
              const filtered = debtHistory.filter(h => (h.type || 'ketoan') === debtType)
              return filtered.length > 0 ? (
                <div className="mt-1 border-t border-gray-100 pt-2">
                  <p className="text-xs text-gray-400 font-semibold mb-1.5">Lịch sử thu:</p>
                  <div className="space-y-1">
                    {filtered.map((h, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs py-1.5 px-2 bg-gray-50 rounded-lg">
                        <span className="text-gray-500 font-medium w-14 flex-shrink-0">T{h.month}/{h.year}</span>
                        <span className="text-gray-400 w-20 flex-shrink-0">📅 {fmtDate(h.created_at)}</span>
                        <span className={'font-bold ' + (debtType === 'ketoan' && h.amount >= h.feeAtThatTime ? 'text-green-600' : 'text-blue-600')}>
                          {fmt(h.amount)}đ
                        </span>
                        {debtType === 'ketoan' && h.amount < h.feeAtThatTime && (
                          <span className="text-orange-400 text-xs">⚠ thiếu {fmt(h.feeAtThatTime - h.amount)}đ</span>
                        )}
                        {h.note && <span className="text-gray-400 truncate flex-1 italic">{h.note}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              ) : <p className="text-xs text-gray-400 text-center py-2">Chưa có lịch sử thu</p>
            })()}
          </div>
          )}
        </div>
      )}

      {/* ── Panel: Báo cáo KH (sheet 5 SVT.MB07 trên app — sql/64) ── */}
      {panel === 'bckh' && !hcnsOnly && (
        <BaoCaoKhachHang client={client} kyBanDau={bcKy || kyBcMacDinh(client.report_type, clientMonth, selYear)} />
      )}

      {/* ── Panel: Kiểm tra dữ liệu cuối năm — 20 mục QT.09 (sql/70) ── */}
      {panel === 'ktcn' && !hcnsOnly && (
        <KiemTraCuoiNam client={client} namBanDau={ktNam}
          onDoi={(b, nam) => { if (coViecBctcNam && nam === namBctcCuaChecklist(selYear)) setNtBctc(!!b?.nghiemThu) }} />
      )}

      {/* ── Panel: Tài liệu ── */}
      {panel === 'files' && (
        <div className="mx-3 my-2 bg-white border border-amber-200 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
            <p className="text-xs font-bold text-amber-800">📁 Tài liệu lưu trữ — {client.name}</p>
            <label className="text-xs px-3 py-1 bg-amber-600 text-white rounded-lg hover:bg-amber-700 font-medium transition-colors cursor-pointer">
              {uploading ? 'Đang tải lên...' : '+ Tải file lên'}
              <input type="file" multiple className="hidden" disabled={uploading}
                onChange={e => { uploadFile(e.target.files); e.target.value = '' }} />
            </label>
          </div>

          {fileError && (
            <div className="px-3 py-2 bg-red-50 text-red-600 text-xs border-b border-red-100">{fileError}</div>
          )}

          {filesLoading ? (
            <div className="flex justify-center py-4">
              <div className="w-4 h-4 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : files.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-5">
              Chưa có tài liệu nào được lưu<br/>
              <span className="text-amber-500">Nhấn &quot;+ Tải file lên&quot; để lưu hợp đồng, giấy phép, hồ sơ... của công ty này</span>
            </p>
          ) : (
            <div className="divide-y divide-gray-50">
              {files.map(f => (
                <div key={f.path} className="flex items-center gap-2 px-3 py-2.5">
                  <span className="text-lg flex-shrink-0">📄</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-800 truncate">{f.name}</p>
                    <p className="text-xs text-gray-400">
                      {(f.size / 1024).toFixed(0)} KB
                      {f.createdAt && ' · ' + new Date(f.createdAt).toLocaleDateString('vi-VN')}
                    </p>
                  </div>
                  {/* Link tải tạo lúc bấm, sống 5 phút (app/api/admin/client-files ?path=) — mở cửa sổ trước để trình duyệt không chặn */}
                  <button onClick={async () => {
                      const w = window.open('', '_blank')
                      const j = await fetch('/api/admin/client-files?path=' + encodeURIComponent(f.path), { cache: 'no-store' }).then(r => r.json()).catch(() => ({}))
                      if (j.url && w) { w.opener = null; w.location.href = j.url }
                      else { if (w) w.close(); alert(j.error || 'Không mở được tệp') }
                    }}
                    className="text-xs px-2.5 py-1 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors flex-shrink-0">
                    Mở
                  </button>
                  <button onClick={() => deleteFile(f.path)}
                    className="text-xs px-2.5 py-1 text-red-400 hover:bg-red-50 rounded-lg transition-colors flex-shrink-0">
                    Xóa
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Panel: Công việc ── */}
      {panel === 'work' && (loading ? (
        <div className="flex justify-center py-4">
          <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : tasks.length === 0 ? (
        <p className="text-xs text-gray-400 px-4 py-4 text-center">Chưa có công việc cho tháng này</p>
      ) : (
        <div className="px-3 py-2 space-y-2">
          {days.map(day => {
            const dayTasks  = tasks.filter(t => t.deadline_day === day)
            const dayDone   = dayTasks.filter(t => t.status.startsWith('done')).length
            const dayOntime = dayTasks.filter(t => t.status === 'done_ontime').length
            const allDone   = dayOntime === dayTasks.length && dayTasks.length > 0
            return (
              <div key={day} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                <div className={'flex items-center justify-between px-3 py-1.5 border-b ' +
                  (allDone ? 'bg-green-50 border-green-100' : dayDone > 0 ? 'bg-yellow-50 border-yellow-100' : 'bg-gray-50 border-gray-100')}>
                  <div className="flex items-center gap-2">
                    <span className={'text-xs font-bold ' + (allDone ? 'text-green-700' : 'text-gray-600')}>
                      Ngày {day}/{clientMonth}
                    </span>
                    {allDone && <span className="text-xs text-green-600">✓ Hoàn thành đúng hạn</span>}
                    {!allDone && dayDone > 0 && dayDone === dayTasks.length && (
                      <span className="text-xs text-orange-500">⚠ Hoàn thành trễ hạn</span>
                    )}
                  </div>
                  <span className={'text-xs font-semibold ' + pctClr(dayTasks.length > 0 ? Math.round(dayOntime/dayTasks.length*100) : 100)}>
                    {dayOntime}/{dayTasks.length}
                  </span>
                </div>
                <div className="divide-y divide-gray-50">
                  {dayTasks.map(t => {
                    const st = STATUS_STYLE[t.status] || STATUS_STYLE.pending
                    const isDone = t.status.startsWith('done')
                    const isBusy = toggling === t.id
                    return (
                      <div key={t.id}
                        className={'w-full flex items-start gap-2.5 px-3 py-2 text-left transition-colors hover:bg-gray-50 flex-wrap ' +
                          (isDone ? 'bg-white' : '')}>
                        <button onClick={() => toggleTask(t)} disabled={isBusy || (isDone && !canUncheck)}
                          className="flex items-start gap-2.5 flex-1 min-w-[140px] text-left disabled:cursor-default">
                          {isBusy ? (
                            <div className="w-5 h-5 flex-shrink-0 flex items-center justify-center">
                              <div className="w-3.5 h-3.5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                            </div>
                          ) : (
                            <div className={'w-5 h-5 rounded-md flex-shrink-0 flex items-center justify-center border-2 transition-all mt-0.5 ' +
                              (isDone
                                ? st.bg + ' border-transparent'
                                : t.status === 'overdue' ? 'border-red-300 bg-red-50' : 'border-gray-300 bg-white')}>
                              {isDone && (
                                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                </svg>
                              )}
                            </div>
                          )}
                          <span className={'flex-1 text-xs break-words ' +
                            (isDone ? 'line-through text-gray-400' : t.status === 'overdue' ? 'text-red-600 font-medium' : 'text-gray-700')}>
                            {t.name}
                          </span>
                        </button>
                        {/* Việc gửi mail bộ báo cáo thuế: tick tay đã khoá, app tự tick theo mail (lib/khoaTickMail.js) */}
                        {!isDone && khoaMail.khoaMail && laViecKhoaTickMail(t.name) && (
                          <span title={khoaMail.hoTro ? 'App tự tick khi mail gửi khách về hộp công nợ. Anh/chị được tick hỗ trợ — bấm vào ô, ghi lý do.' : 'App tự tick khi mail gửi khách về hộp công nợ. Cần hỗ trợ thì báo trưởng phòng.'}
                            className="text-[11px] px-1.5 py-0.5 rounded-md border border-slate-300 text-slate-600 bg-slate-50 flex-shrink-0 whitespace-nowrap">
                            {khoaMail.hoTro ? '🔒 Tự tick theo mail · TP tick hỗ trợ được' : '🔒 Tự tick theo mail'}</span>
                        )}
                        {isDone && lyDoHoTro(t.rec?.note) && (
                          <span title={'Tick hỗ trợ: ' + lyDoHoTro(t.rec.note)}
                            className="text-[11px] px-1.5 py-0.5 rounded-md border border-amber-300 text-amber-800 bg-amber-50 flex-shrink-0 max-w-[260px] truncate">
                            🤝 Tick hỗ trợ: {lyDoHoTro(t.rec.note)}</span>
                        )}
                        {/* Mẫu ảnh + lời nhắn gửi khách qua Zalo (app/nhac-chung-tu) — đúng tháng chứng từ của việc này (tháng trước của checklist) */}
                        {/^Gửi thông báo cung cấp chứng từ/i.test(t.name || '') && (
                          <a href={`/nhac-chung-tu?nam=${clientMonth === 1 ? selYear - 1 : selYear}&thang=${clientMonth === 1 ? 12 : clientMonth - 1}`}
                            target="_blank" rel="noreferrer" title="Mở mẫu ảnh + lời nhắn để gửi khách qua Zalo"
                            className="text-[11px] px-1.5 py-0.5 rounded-md border border-sky-200 text-sky-700 hover:bg-sky-50 flex-shrink-0 whitespace-nowrap">📣 Mẫu</a>
                        )}
                        {/* Báo cáo tình hình kinh doanh gửi khách (tab 📊 Báo cáo KH) — mở đúng kỳ suy từ tên việc */}
                        {/^Gửi (bct|báo cáo thuế)/i.test(t.name || '') && (
                          <button type="button" title="Lập báo cáo tình hình kinh doanh gửi khách (ảnh + lời nhắn Zalo)"
                            onClick={() => { setBcKy(kyTuTenViec(t.name, clientMonth, selYear, client.report_type)); setPanel('bckh') }}
                            className="text-[11px] px-1.5 py-0.5 rounded-md border border-[#E8D3A9] text-[#8B1A1A] hover:bg-[#FBF5EA] flex-shrink-0 whitespace-nowrap">📊 Lập BC</button>
                        )}
                        {/* Việc Gửi / Nộp BCTC năm: nhắc tình trạng nghiệm thu 20 mục của năm tài chính trước (QT.09) */}
                        {ntBctc !== undefined && laViecBctcNam(t.name) && (
                          <button type="button" title="Mở bảng 20 mục kiểm tra dữ liệu cuối năm (QT.09)"
                            onClick={() => { setKtNam(namBctcCuaChecklist(selYear)); setPanel('ktcn') }}
                            className={'text-[11px] px-1.5 py-0.5 rounded-md border flex-shrink-0 whitespace-nowrap font-medium ' +
                              (ntBctc ? 'border-green-300 text-green-700 bg-green-50 hover:bg-green-100' : 'border-red-300 text-red-700 bg-red-50 hover:bg-red-100')}>
                            {ntBctc ? '✔ Đã nghiệm thu 20 mục' : '⚠ Chưa nghiệm thu 20 mục'}</button>
                        )}
                        <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
                          <span className={'text-xs flex-shrink-0 ' + st.text}>
                            {isDone && t.rec && t.rec.done_at
                              ? new Date(t.rec.done_at).toLocaleDateString('vi-VN', {day:'2-digit',month:'2-digit'})
                              : st.label}
                          </span>
                          {isTrueAdmin && (t.status === 'done_late1' || t.status === 'done_late3') && (
                            <button type="button" disabled={isBusy} title="Sửa thành đúng hạn"
                              onClick={() => overrideToOnTime(t)}
                              className="text-xs flex-shrink-0 text-blue-500 hover:text-blue-700 underline disabled:opacity-50">
                              Sửa đúng hạn
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

// Ô nhập số nhân sự cho việc "Cập nhật số lượng nhân sự" (HCNS Thời kỳ). Bắt buộc 1 trong 2:
// nhập số người, hoặc "Không thay đổi" (giữ số gần nhất trước đó — chỉ có khi đã từng nhập).
function HeadcountForm({ prev, month, busy, onCancel, onSave }) {
  const [val, setVal] = useState('')
  const [same, setSame] = useState(false)
  const [err, setErr] = useState('')
  const n = val === '' ? null : Number(val)
  const diff = prev && n !== null ? n - prev.headcount : null
  const submit = () => {
    if (same) return onSave({ unchanged: true })
    if (n === null || !Number.isInteger(n) || n < 0) { setErr('Nhập số nhân sự (số nguyên ≥ 0) hoặc chọn "Không thay đổi".'); return }
    onSave({ headcount: n })
  }
  return (
    <div className="mx-3 mb-2 ml-9 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 space-y-2">
      <p className="text-xs text-gray-600">
        {prev ? 'Gần nhất (T' + prev.month + '/' + prev.year + '): ' : 'Chưa có số tháng trước — '}
        {prev ? <b className="text-gray-800">{prev.headcount} người</b> : 'lần đầu phải nhập số.'}
      </p>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-gray-700 w-32">Số nhân sự T{month}</span>
        <input type="text" inputMode="numeric" value={val} disabled={same} autoFocus
          onChange={e => { setVal(e.target.value.replace(/\D/g, '')); setErr('') }}
          className="w-24 px-2 py-1 border border-amber-300 rounded-md text-sm bg-white disabled:bg-gray-100" placeholder="VD: 12" />
        {diff !== null && !same && (
          <span className={'text-xs font-semibold ' + (diff > 0 ? 'text-[#B3261E]' : diff < 0 ? 'text-[#2E6B3A]' : 'text-gray-500')}>
            {diff === 0 ? 'không đổi' : (diff > 0 ? '+' : '') + diff + ' so với lần trước'}
          </span>
        )}
      </div>
      {prev && (
        <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
          <input type="checkbox" checked={same} onChange={e => { setSame(e.target.checked); setErr('') }} className="accent-[#2E6B3A]" />
          Không thay đổi (giữ {prev.headcount} người)
        </label>
      )}
      {err && <p className="text-xs text-red-600">{err}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={submit} disabled={busy}
          className="px-3 py-1 bg-[#2E6B3A] text-white rounded-md text-xs font-medium disabled:opacity-50">
          {busy ? 'Đang lưu...' : 'Lưu và hoàn thành'}
        </button>
        <button type="button" onClick={onCancel} className="px-3 py-1 border border-gray-300 rounded-md text-xs text-gray-600 bg-white">Hủy</button>
      </div>
    </div>
  )
}

// Ghi chú nội bộ của công ty Thời kỳ, gắn theo THÁNG đang xem (sql/21). Dùng lại đúng cơ chế
// "xác nhận đã đọc" của ghi chú hồ sơ Thời điểm, chỉ khác chỗ gắn.
function HcnsClientNotes({ hcnsClientId, year, month }) {
  const [notes, setNotes] = useState([])
  const [installed, setInstalled] = useState(true)
  // Xoá ghi chú: chỉ quản trị — cờ do API trả về.
  const [canDelete, setCanDelete] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const load = async () => {
    if (!hcnsClientId) return
    const qs = showAll
      ? '?hcnsClientId=' + hcnsClientId + '&all=1'
      : '?hcnsClientId=' + hcnsClientId + '&year=' + year + '&month=' + month
    const j = await fetch('/api/admin/hcns/case-notes' + qs).then(r => r.json()).catch(() => ({}))
    setNotes((j.data && j.data[hcnsClientId]) || [])
    setInstalled(!j.notInstalled)
    setCanDelete(j.canDelete === true)
  }
  useEffect(() => { load() // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hcnsClientId, year, month, showAll])

  const post = async (body) => {
    setErr(''); setBusy(true)
    const j = await fetch('/api/admin/hcns/case-notes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).then(r => r.json()).catch(() => ({ error: 'Không gửi được, thử lại.' }))
    setBusy(false)
    if (j.error) { setErr(j.error); return false }
    await load()
    return true
  }
  const add = async () => {
    if (!text.trim()) { setErr('Nhập nội dung ghi chú trước khi lưu.'); return }
    if (await post({ hcnsClientId, year, month, content: text.trim() })) setText('')
  }
  const remove = async (id) => {
    if (!window.confirm('Xoá ghi chú này?')) return
    const j = await fetch('/api/admin/hcns/case-notes?id=' + id, { method: 'DELETE' })
      .then(r => r.json()).catch(() => ({ error: 'Không xoá được.' }))
    if (j.error) setErr(j.error)
    else load()
  }

  if (!installed) {
    return (
      <p className="text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded-lg px-2 py-1.5">
        Chưa bật ghi chú cho công ty Thời kỳ — cần chạy <b>sql/21_hcns_client_notes.sql</b> trong Supabase.
      </p>
    )
  }

  const unread = notes.filter(n => !n.readByMe).length
  return (
    <>
      <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1.5 flex items-center gap-2 flex-wrap">
        <span>Ghi chú nội bộ</span>
        {unread > 0 && (
          <span className="normal-case tracking-normal text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#B3261E] text-white">
            {unread} chưa đọc
          </span>
        )}
        <button onClick={() => setShowAll(!showAll)}
          className="normal-case tracking-normal text-[11px] font-medium text-sky-700 hover:underline ml-auto">
          {showAll ? '← Chỉ tháng ' + month + '/' + year : 'Xem tất cả'}
        </button>
      </p>

      {notes.length === 0 && (
        <p className="text-xs text-gray-400 mb-2">
          {showAll ? 'Công ty này chưa có ghi chú nào.' : 'Chưa có ghi chú cho tháng ' + month + '/' + year + '.'}
        </p>
      )}

      <div className="space-y-2 mb-2 max-h-72 overflow-y-auto">
        {notes.map(n => (
          <div key={n.id}
            className={'rounded-lg border px-2 py-1.5 ' + (n.readByMe ? 'bg-white border-gray-200' : 'bg-amber-50 border-amber-400')}>
            <p className="text-xs text-gray-800 whitespace-pre-wrap leading-relaxed">{n.content}</p>
            <p className="text-[11px] text-gray-500 mt-1">
              {showAll && n.month ? 'T' + n.month + '/' + n.year + ' · ' : ''}
              {n.createdByName || '—'} · {new Date(n.created_at).toLocaleString('vi-VN')}
            </p>
            <div className="flex items-center gap-2 flex-wrap mt-1">
              {n.readByMe ? (
                <span className="text-[11px] font-medium text-[#2E6B3A]">✓ Bạn đã đọc</span>
              ) : (
                <button onClick={() => post({ noteId: n.id, read: true })} disabled={busy}
                  className="text-[11px] font-semibold px-2 py-1 rounded-md bg-[#8B1A1A] text-white hover:bg-[#6B1212] disabled:opacity-60">
                  Xác nhận đã đọc
                </button>
              )}
              {n.readers.length > 0 && (
                <span className="text-[11px] text-gray-500">
                  · {n.readers.length} người đã đọc: {n.readers.map(r => r.name || '—').join(', ')}
                </span>
              )}
              {canDelete && (
                <button onClick={() => remove(n.id)} className="text-[11px] text-red-700 hover:text-red-900 ml-auto">Xoá</button>
              )}
            </div>
          </div>
        ))}
      </div>

      {err && <p className="text-[11px] text-red-800 bg-red-100 border border-red-300 rounded-lg px-2 py-1 mb-1">{err}</p>}

      {!showAll && (
        <>
          <textarea value={text} onChange={e => { setText(e.target.value); if (err) setErr('') }}
            rows={2} placeholder={'Ghi chú tháng ' + month + '/' + year + ' (nhân viên, trưởng phòng, quản lý cùng đọc)...'}
            className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400/40" />
          <button onClick={add} disabled={busy}
            className="mt-1 w-full px-3 py-1.5 bg-slate-800 text-white rounded-lg text-xs font-semibold hover:bg-slate-900 disabled:opacity-60">
            {busy ? 'Đang lưu...' : 'Lưu ghi chú'}
          </button>
        </>
      )}
    </>
  )
}

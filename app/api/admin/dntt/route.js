import { createClient } from '@supabase/supabase-js'
import { noTonChoDntt, vatPhieu } from '@/lib/noTonDntt'
import { requireLogin } from '@/lib/serverAuth'
import { chanXemCtyHoacHcns } from '@/lib/phamViCongTy'
import { docCtyDacThu } from '@/lib/ctyDacThu'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

const fmt = (n) => Number(n || 0).toLocaleString('vi-VN')
// MỌI giá trị chữ in vào trang phải qua esc() (báo cáo rà soát mã nguồn 15/12/2026, mục II.2): nhãn dòng phí, nội dung QR,
// dòng thu thêm đi theo ĐƯỜNG LINK, tên / địa chỉ / người đại diện do nhân viên nhập — không lọc thì gửi quản trị một đường
// link là chạy được mã trong phiên quản trị. Thêm chỗ in mới cũng phải bọc esc().
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

// GET /api/admin/dntt?clientId=xxx&month=6&year=2026
export async function GET(request) {
  const auth = await requireLogin()
  if (!auth.ok) return new Response(auth.error, { status: auth.status })

  const { searchParams } = new URL(request.url)
  const clientId = searchParams.get('clientId')
  const month    = Number(searchParams.get('month') || new Date().getMonth() + 1)
  const year     = Number(searchParams.get('year')  || new Date().getFullYear())
  // Extra rows passed from UI panel: [{desc, amount}]
  let extraRows = []
  try { extraRows = JSON.parse(searchParams.get('extra') || '[]') } catch (_) {}
  // Chỉ nhận MẢNG các dòng { desc, amount } — thứ khác (đối tượng giả có .length…) bỏ; tối đa 20 dòng.
  extraRows = (Array.isArray(extraRows) ? extraRows : []).filter(r => r && typeof r === 'object').slice(0, 20)
    .map(r => ({ desc: r.desc == null ? '' : String(r.desc).slice(0, 500), amount: Number(r.amount) || 0 }))
  const b1LabelParam  = searchParams.get('b1Label')
  const b1AmountParam = searchParams.get('b1Amount')
  // Nội dung QR — nhân viên có thể sửa tay trên panel ĐNTT trước khi mở PDF; nếu không truyền
  // (vd gọi route trực tiếp) thì tự tính mặc định như cũ bên dưới.
  const qrContentParam = searchParams.get('qrContent')

  // Hồ sơ HCNS Thời điểm/Vãng lai in bằng CHÍNH mẫu phiếu này — chỉ đổi nguồn dữ liệu công ty và
  // các dòng B, còn letterhead/bảng/QR/ô ký giữ nguyên để phiếu đồng nhất với phòng nghiệp vụ.
  const hcnsClientId = searchParams.get('hcnsClientId')
  if (!clientId && !hcnsClientId) return new Response('Missing clientId', { status: 400 })

  const supabase = getAdmin()
  // Chỉ người xem được công ty / hồ sơ HCNS (lib/phamViCongTy.js) — trước 09/12/2026 chỉ đòi đăng nhập (báo cáo kiểm thử bảo mật).
  { const chan = await chanXemCtyHoacHcns(supabase, auth.caller, hcnsClientId ? null : clientId, hcnsClientId); if (chan) return chan }

  let client = null
  let staff = null
  if (hcnsClientId) {
    const { data: hc } = await supabase.from('hcns_clients').select('*').eq('id', hcnsClientId).single()
    if (!hc) return new Response('HCNS client not found', { status: 404 })
    client = {
      id: hc.id, name: hc.name, tax_code: hc.tax_code, address: hc.address,
      representative: hc.representative,
      client_code: hc.case_code || hc.client_code,
      // Hồ sơ thời điểm/vãng lai không theo dõi nợ tồn -> dòng A của phiếu tự hiện "–".
      other_debt: 0, monthly_fee: 0, fee_period: 'monthly',
      assigned_to: hc.assigned_to,
    }
    const { data: st } = await supabase.from('staff').select('full_name').eq('id', hc.assigned_to).maybeSingle()
    staff = st || null
  } else {
    const { data: c } = await supabase
      .from('clients')
      .select('id, name, tax_code, monthly_fee, assigned_to, address, tax_status, client_code, representative, other_debt, fee_period')
      .eq('id', clientId).single()
    if (!c) return new Response('Client not found', { status: 404 })
    client = c
    // Công ty thu phí KHÔNG VAT (lib/ctyDacThu.js, sql/45): phiếu không tách / không cộng VAT 8%
    client.khong_vat = (await docCtyDacThu(supabase)).khongVat.has(c.id)
    const { data: st } = await supabase.from('staff').select('full_name').eq('id', c.assigned_to).single()
    staff = st || null
  }

  // b1AmountParam (panel ĐNTT gửi lên) đã được tách VAT sẵn — dùng thẳng. Chỉ khi KHÔNG có param
  // (fallback lấy trực tiếp client.monthly_fee — số đã bao gồm VAT nhập ở "Thêm công ty") mới cần
  // tách VAT ra lấy B1 (chưa VAT).
  // Panel gửi b1Label='' VÀ b1Amount='' nghĩa là nhân viên đã BẤM XOÁ dòng phí dịch vụ (tách phiếu
  // riêng cho dịch vụ khác). Khác hẳn trường hợp gọi route trực tiếp, không truyền param nào —
  // lúc đó vẫn rơi về phí sống của công ty như cũ.
  const b1Deleted = b1AmountParam === '' && b1LabelParam === ''
  const baseFee = b1Deleted ? 0
    : b1AmountParam !== null && b1AmountParam !== ''
    ? Number(b1AmountParam) || 0
    : Math.round((Number(client.monthly_fee) || 0) / (client.khong_vat ? 1 : 1.08))
  const periodLabel = client.fee_period === 'quarterly'
    ? 'Q' + Math.ceil(month / 3) + '/' + year
    : 'Tháng ' + month + '/' + year
  const khongVat   = client.khong_vat === true
  const hauToVat   = khongVat ? ' (không VAT)' : ' (chưa VAT)'
  const b1Label    = b1LabelParam || ('Phí dịch vụ kế toán ' + periodLabel + hauToVat)

  // B2 cố định = phí dịch vụ HCNS, chỉ có khi công ty đã tick "Có sử dụng DV HCNS". Cùng quy ước
  // "đã gồm VAT" như B1 nên panel gửi lên số ĐÃ tách VAT. Có dòng này thì các dòng nhập tay dịch
  // xuống bắt đầu từ B3.
  const hcnsLabelParam  = searchParams.get('hcnsLabel')
  const hcnsAmountParam = searchParams.get('hcnsAmount')
  const hcnsFee   = hcnsAmountParam !== null && hcnsAmountParam !== '' ? Number(hcnsAmountParam) || 0 : 0
  // Với hồ sơ HCNS, mọi dòng B đều là dịch vụ (gửi qua b1/extra) nên KHÔNG có dòng B2 cố định.
  const hasHcns   = !hcnsClientId && hcnsFee > 0
  const hcnsLabel = hcnsLabelParam || ('Phí dịch vụ HCNS ' + periodLabel + hauToVat)

  // Nhân viên XOÁ hẳn dòng phí dịch vụ trên panel (bấm ✕) -> phiếu không in dòng đó nữa. Dùng khi
  // tách hai phiếu riêng: một phiếu phí dịch vụ hàng kỳ, một phiếu dịch vụ khác (chốt 05/10/2026).
  const hasB1 = !b1Deleted && (baseFee > 0 || !!(b1LabelParam && b1LabelParam.trim()))
  // Đánh số dòng B theo những dòng THỰC SỰ in ra: xoá dòng phí dịch vụ thì dịch vụ khác thành B1.
  const extraStartNo = (hasB1 ? 1 : 0) + (hasHcns ? 1 : 0) + 1
  const hcnsNo = hasB1 ? 2 : 1

  const extraTotal = extraRows.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  const subTotal   = baseFee + hcnsFee + extraTotal   // tổng trước VAT (mọi dòng B đều là số chưa VAT)
  // Nợ tồn của phiếu tháng M KHÔNG gồm phần đã chuyển nợ tồn của chính kỳ M trở về sau (lib/noTonDntt.js, 15/11/2026)
  let dongChot = []
  if (!hcnsClientId && Number(client.other_debt) > 0) {
    const { data: rs } = await supabase.from('debt_rollovers').select('year, month, remaining_amount')
      .eq('client_id', client.id).gt('remaining_amount', 0)
    dongChot = rs || []
  }
  const prevBal    = noTonChoDntt(client.other_debt, dongChot, year, month)
  // "Tồn" (A) đã là số gồm VAT sẵn (cộng dồn từ phí dịch vụ chưa thu, vốn đã gồm VAT) — lấy thẳng, không nhân 1.08 nữa
  const prevBalVat = prevBal
  // Kéo sai số làm tròn ÷1,08 về số tròn nghìn (7.000.000 không in thành 6.999.999) — lib/noTonDntt.js vatPhieu
  const soDongB    = [baseFee, hcnsFee, ...extraRows.map(r => Number(r.amount) || 0)].filter(v => v > 0).length
  const vatAmt     = khongVat ? 0 : vatPhieu(subTotal, soDongB)
  const totalB     = subTotal + vatAmt
  const totalC     = prevBalVat + totalB

  // QR VietQR — nội dung CK ghi theo đúng kỳ thu phí: công ty tháng = "T07", công ty quý = "Q3"
  const monthPad   = String(month).padStart(2, '0')
  const periodCode = client.fee_period === 'quarterly' ? 'Q' + Math.ceil(month / 3) : 'T' + monthPad
  const clientCode = client.client_code || client.tax_code || ''
  const qrContent  = qrContentParam || (hcnsClientId
    ? clientCode + '_Phidichvu_T' + monthPad + '/' + year
    : clientCode + '_TTPhiDichVu_' + periodCode + '_Savitax')
  const bankId     = 'ACB'
  const accountNo  = '3878556868'
  const qrUrl = 'https://img.vietqr.io/image/' + bankId + '-' + accountNo +
    '-qr_only.png?amount=' + totalC +
    '&addInfo=' + encodeURIComponent(qrContent) +
    '&accountName=' + encodeURIComponent('CONG TY CP TU VAN THUE SAVITAX')

  const now       = new Date()
  const dayStr    = now.toLocaleDateString('vi-VN')
  const monthLabel = client.fee_period === 'quarterly'
    ? 'Quý ' + Math.ceil(month / 3) + '/' + year
    : 'Tháng ' + month + '/' + year
  // Hạn thanh toán: ngày làm phiếu + 5 ngày, trừ khi vượt sang tháng sau thì chốt về ngày cuối
  // tháng hiện tại (không cho hạn thanh toán tràn sang tháng kế tiếp).
  const plus5Date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 5)
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  const deadlineDate = plus5Date.getMonth() === now.getMonth() ? plus5Date : lastDayOfMonth
  const deadlineStr = deadlineDate.toLocaleDateString('vi-VN')
  const repLine   = client.representative
    ? client.representative + ' - Giám đốc'
    : 'Giám đốc'

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<title>ĐNTT - ${client.client_code ? esc(client.client_code) + ' - ' : ''}${esc(client.name)} - ${esc(monthLabel)}</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:Arial,sans-serif;font-size:10.5pt;color:#111;background:#fff}
  .page{width:190mm;margin:0 auto;padding:12mm 12mm 8mm}
  .hdr{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px}
  .cname{font-weight:bold;font-size:12pt;color:#003087}
  .csub{font-size:8.5pt;color:#555;line-height:1.5}
  .docno{font-size:8.5pt;color:#555;text-align:right}
  hr{border:none;border-top:2px solid #003087;margin:6px 0}
  .title{text-align:center;margin:8px 0 4px}
  .title h1{font-size:13pt;font-weight:bold;text-transform:uppercase}
  .period{font-size:11pt;color:#003087;font-weight:bold}
  .to{margin:8px 0 4px;font-size:10.5pt}
  .mst{font-size:9pt;color:#666;margin-bottom:6px}
  table{width:100%;border-collapse:collapse;margin:8px 0;font-size:9.5pt}
  th,td{border:1px solid #555;padding:4px 6px;vertical-align:middle}
  th{background:#003087;color:#fff;text-align:center;font-weight:bold;font-size:9pt}
  .lbl{background:#e8f0fe;font-weight:bold}
  .ra{text-align:right}
  .ca{text-align:center}
  .rowA{background:#fff8e1}
  .rowB{background:#f1f8e9}
  .rowC{background:#fce4ec;font-weight:bold}
  .deadline{font-size:10pt;margin:6px 0}
  .foot{display:flex;justify-content:space-between;margin-top:12px;align-items:center}
  .qrbox{text-align:center;flex-shrink:0;margin-left:68px}
  .qrbox img{width:110px;height:110px;display:block;margin:0 auto}
  .qrlbl{font-size:8pt;color:#333;margin-top:4px;line-height:1.5}
  .bankinfo{font-size:8.5pt;margin-top:4px;line-height:1.6;text-align:center}
  .signbox{text-align:center;min-width:100px}
  .signtitle{font-size:8.5pt;font-weight:bold}
  .signspace{height:36px}
  .signname{font-weight:bold;font-size:9.5pt}
  .savfoot{background:#003087;color:#fff;padding:6px 10px;border-radius:5px;font-size:8.5pt;line-height:1.7;margin-top:8px}
  .hidden{display:none}
  .btn{cursor:pointer;border:none;padding:6px 16px;border-radius:5px;font-size:10pt;font-weight:bold}
  @media print{
    body{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .page{padding:8mm}
    .noprint{display:none!important}
  }
</style>
</head>
<body>
<div class="page">
  <div class="noprint" style="text-align:right;margin-bottom:8px;display:flex;gap:8px;justify-content:flex-end;align-items:center">
    <button class="btn" style="background:#003087;color:#fff" onclick="window.print()">🖨️ In / Lưu PDF</button>
  </div>

  <div class="hdr">
    <div>
      <div class="cname">CÔNG TY CỔ PHẦN TƯ VẤN THUẾ SAVITAX</div>
      <div class="csub">ĐẠI LÝ THUẾ – THÀNH LẬP DOANH NGHIỆP</div>
      <div class="csub">16 Bình Lợi, Phường Bình Lợi Trung, Tp. HCM</div>
      <div class="csub">☎ 0989 666 253 – 0916 084 266 &nbsp;|&nbsp; www.savitax.vn</div>
    </div>
    <div class="docno">
      <div><b>SVT.MB13</b></div>
      <div>Ngày: ${dayStr}</div>
    </div>
  </div>
  <hr/>

  <div class="title">
    <h1>PHIẾU ĐỀ NGHỊ THANH TOÁN PHÍ DỊCH VỤ</h1>
    <div class="period">${esc(monthLabel)}</div>
  </div>

  <div class="to">
    <b>Kính gửi:</b> ${esc(repLine)}: <b>${esc(client.name)}</b>
  </div>
  <div class="mst">MST: ${esc(client.tax_code || '')}${client.address ? ' &nbsp;|&nbsp; Địa chỉ: ' + esc(client.address) : ''}${hcnsClientId && client.client_code ? ' &nbsp;|&nbsp; Mã hồ sơ: ' + esc(client.client_code) : ''}</div>

  <table>
    <colgroup>
      <col style="width:7%"><col style="width:48%"><col style="width:19%"><col style="width:13%"><col style="width:13%">
    </colgroup>
    <thead>
      <tr><th>Mã Số</th><th>Diễn Giải</th><th>Số Tiền</th><th>Ngày Ghi Nhận</th><th>Ghi Chú</th></tr>
    </thead>
    <tbody>
      <tr class="rowA">
        <td class="ca lbl">A</td>
        <td class="lbl">Số tiền còn lại kỳ trước chuyển sang${khongVat ? '' : ' (đã gồm VAT 8%)'}</td>
        <td class="ra">${prevBal > 0 ? fmt(prevBalVat) + ' đ' : '–'}</td>
        <td></td><td></td>
      </tr>
      <tr class="rowB">
        <td class="ca lbl">B</td>
        <td class="lbl">Số tiền phát sinh kỳ này</td>
        <td class="ra"><b id="totalB">${fmt(totalB)} đ</b></td>
        <td></td><td></td>
      </tr>
      ${hasB1 ? `
      <tr>
        <td class="ca">B1</td>
        <td>${esc(b1Label)}</td>
        <td class="ra" id="b1amt">${fmt(baseFee)} đ</td>
        <td class="ca">${dayStr}</td><td></td>
      </tr>` : ''}
      ${hasHcns ? `
      <tr>
        <td class="ca">B${hcnsNo}</td>
        <td>${esc(hcnsLabel)}</td>
        <td class="ra">${fmt(hcnsFee)} đ</td>
        <td class="ca">${dayStr}</td><td></td>
      </tr>` : ''}
      ${extraRows.map((r, i) => `
      <tr>
        <td class="ca">B${i + extraStartNo}</td>
        <td>${esc(r.desc)}</td>
        <td class="ra">${r.amount ? fmt(Number(r.amount)) + ' đ' : ''}</td>
        <td class="ca">${dayStr}</td><td></td>
      </tr>`).join('')}
      <!-- Hidden editable rows for adding more in HTML view -->
      ${[2,3,4,5,6,7,8].filter(n => n >= extraRows.length + extraStartNo).map(n => `
      <tr id="xrow${n}" style="display:none">
        <td class="ca">B${n}</td>
        <td contenteditable="true" style="color:#1565c0"></td>
        <td contenteditable="true" class="ra" style="color:#1565c0"></td>
        <td contenteditable="true"></td>
        <td class="ca noprint"><button onclick="this.closest('tr').style.display='none';recalc()" style="color:#c00;border:none;background:none;cursor:pointer">✕</button></td>
      </tr>`).join('')}
      <tr${khongVat ? ' style="display:none"' : ''}>
        <td class="ca" style="color:#666;font-size:8.5pt">VAT 8%</td>
        <td style="font-style:italic;color:#666;font-size:8.5pt">Thuế VAT 8% (trên tổng phí chưa VAT)</td>
        <td class="ra" style="color:#666" id="vatAmt">${fmt(vatAmt)} đ</td>
        <td></td><td></td>
      </tr>
      <tr class="rowC">
        <td class="ca"><b>C=A+B</b></td>
        <td><b>Tổng số tiền đề nghị thanh toán kỳ này</b></td>
        <td class="ra" style="color:#c62828;font-size:11pt"><b id="totalC">${fmt(totalC)} đ</b></td>
        <td></td><td></td>
      </tr>
      <tr>
        <td></td>
        <td>Số tiền thanh toán kỳ này</td>
        <td class="ra">___________</td>
        <td></td><td></td>
      </tr>
      <tr>
        <td></td>
        <td>Số tiền còn lại chưa thanh toán</td>
        <td class="ra">___________</td>
        <td></td><td></td>
      </tr>
    </tbody>
  </table>

  <div class="noprint" style="margin:4px 0">
    <button onclick="addRow()" id="btnAdd" style="background:#1565c0;color:#fff;border:none;border-radius:5px;padding:4px 12px;cursor:pointer;font-size:8.5pt;font-weight:bold">
      + Thêm dòng
    </button>
    <span id="addLabel" style="font-size:8pt;color:#1565c0;margin-left:6px"></span>
  </div>
  <p class="deadline">
    Đề nghị quý khách thanh toán <b style="color:#c62828" id="dlAmt">${fmt(totalC)} đồng</b> trước ngày <b>${deadlineStr}</b>
  </p>

  <div class="foot">
    <!-- QR only -->
    <div class="qrbox">
      <img src="${esc(qrUrl)}" alt="QR" style="width:120px;height:120px;display:block" onerror="this.style.display='none'"/>
      <div class="bankinfo">
        <b>ACB – 3878556868</b><br/>
        SAVITAX<br/>
        <span style="color:#003087;font-size:7.5pt;word-break:break-all">${esc(qrContent)}</span>
      </div>
    </div>

    <!-- Người đề nghị — cách đều mép phải đối xứng với QR -->
    <div style="text-align:center;margin-right:68px">
      <div style="font-size:9pt;font-weight:bold;margin-bottom:4px">Người đề nghị</div>
      <div style="height:44px;border-bottom:1px solid #ccc;width:140px;margin:0 auto"></div>
      <div style="font-weight:bold;font-size:10pt;margin-top:6px">${staff ? esc(staff.full_name) : ''}</div>
    </div>
  </div>
</div>

<script>
var shown = 0
// Số hiệu dòng B trống đầu tiên. Có dòng B2 phí HCNS cố định thì các dòng nhập tay bắt đầu từ B3.
var startIdx = ${extraRows.length + extraStartNo}
var allRows = [2,3,4,5,6,7,8].filter(function(n){ return n >= startIdx })
var rows = allRows.map(function(n){ return 'xrow'+n })
// baseFeeVal = tổng các dòng B CỐ ĐỊNH (B1 phí kế toán + B2 phí HCNS nếu có), đều là số chưa VAT.
var baseFeeVal = ${baseFee + hcnsFee}
// Công ty thu phí không VAT → 0 (lib/ctyDacThu.js)
var TY_LE_VAT = ${khongVat ? 0 : 0.08}
// Cùng hàm vatPhieu ở lib/noTonDntt.js (chép nguyên) — sai số làm tròn ÷1,08 kéo về số tròn nghìn
var vatPhieu = ${vatPhieu.toString()}
var soDongCoDinh = ${[baseFee, hcnsFee].filter(v => v > 0).length}
var prevBalVal = ${prevBalVat}

function addRow() {
  if (shown < rows.length) {
    var rowId = rows[shown]
    document.getElementById(rowId).style.display = ''
    shown++
    var lbl = document.getElementById('addLabel')
    if (lbl) lbl.innerText = 'Đã thêm dòng B' + (startIdx + shown - 1)
    if (shown >= rows.length) {
      var btn = document.getElementById('btnAdd')
      if (btn) btn.style.display = 'none'
    }
    recalc()
  }
}

function parseAmt(str) {
  if (!str) return 0
  return parseInt(str.replace(/[^0-9]/g,'')) || 0
}

function recalc() {
  // Sum of extra rows (B2-B7)
  var extra = 0
  for (var i = 0; i < rows.length; i++) {
    var row = document.getElementById(rows[i])
    if (row && row.style.display !== 'none') {
      var cells = row.querySelectorAll('td[contenteditable]')
      // 2nd contenteditable = amount column
      if (cells[1]) extra += parseAmt(cells[1].innerText)
    }
  }
  // VAT chỉ tính trên B (B1 + B2...B7) — A (nợ tồn) đã hiển thị gồm VAT riêng (A×1.08) ở trên
  var subTotal = baseFeeVal + extra
  var soDong = soDongCoDinh
  for (var j = 0; j < rows.length; j++) {
    var rj = document.getElementById(rows[j])
    if (rj && rj.style.display !== 'none') { var cj = rj.querySelectorAll('td[contenteditable]'); if (cj[1] && parseAmt(cj[1].innerText) > 0) soDong++ }
  }
  var vatAmt   = vatPhieu(subTotal, soDong, TY_LE_VAT)
  var totalB   = subTotal + vatAmt
  var totalC   = prevBalVal + totalB
  var f = function(n){ return n.toLocaleString('vi-VN') }

  var vatEl = document.getElementById('vatAmt')
  var bEl   = document.getElementById('totalB')
  var cEl   = document.getElementById('totalC')
  var dlEl  = document.getElementById('dlAmt')
  if (vatEl) vatEl.innerText = f(vatAmt) + ' đ'
  if (bEl)   bEl.innerText   = f(totalB) + ' đ'
  if (cEl)   cEl.innerText   = f(totalC) + ' đ'
  if (dlEl)  dlEl.innerText  = f(totalC) + ' đồng'
}

document.addEventListener('input', function(e) {
  if (e.target.hasAttribute('contenteditable')) recalc()
})
</script>
</body>
</html>`

  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }
  })
}

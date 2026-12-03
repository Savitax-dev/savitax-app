// node scripts/test-hop-dong-docx.mjs — hợp đồng Word cùng giao diện báo giá MB03 (lib/hopDongDocx.js), offline
import PizZip from 'pizzip'
import { buildContractDocx, BEN_B } from '../lib/hopDongDocx.js'
import { buildContractHtml } from '../lib/hopDongHtml.js'
import { hopDongTuBaoGia, duocXuatHopDong, contractFileName } from '../lib/salesHopDong.js'
import { SECTORS, HCNS_PER_HEAD } from '../lib/salesPricing.js'
let dat = 0, hong = 0
const kiem = (ten, ok) => { ok ? dat++ : (hong++, console.log('HỎNG', ten)) }
const chu = bytes => {
  const z = new PizZip(bytes)
  const doc = z.file('word/document.xml').asText()
  return { z, doc, text: doc.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&') }
}
const day = chu(buildContractDocx({
  soHD: '0112/2026/HĐTVT-SAVITAX/KD', ngayLap: 'ngày 01 tháng 12 năm 2026', tuNgay: '01/12/2026', denNgay: '30/11/2027',
  phiThang: 3240000, phiBangChu: 'Ba triệu hai trăm bốn mươi nghìn đồng',
  benA: { ten: 'Công ty TNHH Mẫu', diaChi: '1 Đường A', mst: '0312345678', daiDien: 'Nguyễn Văn A' },
}))
kiem('tên bên A in hoa', day.text.includes('CÔNG TY TNHH MẪU'))
kiem('phí + bằng chữ', day.text.includes('3.240.000 đ/tháng') && day.text.includes('Ba triệu hai trăm bốn mươi nghìn đồng/tháng'))
kiem('số tài khoản đúng, không còn số đã huỷ', day.text.includes(BEN_B.stk) && !day.text.includes('3878666868'))
kiem('đủ Điều 1 → 9', [1, 2, 3, 4, 5, 6, 7, 8, 9].every(n => day.text.includes('Điều ' + n + ':')))
kiem('phụ lục đánh số mục 1.x, không lẫn mục 2.x của báo giá', day.text.includes('1.1   Dịch vụ kế toán') && day.text.includes('(mục 1.2)') && !day.text.includes('mục 2.2'))
kiem('phụ lục theo biểu phí hiện hành: đủ 3 nhóm ngành + HCNS', Object.values(SECTORS).every(s => day.text.includes(s.name.toUpperCase())) && day.text.includes(HCNS_PER_HEAD.toLocaleString('vi-VN') + ' đ/lao động/tháng'))
kiem('ký tên 2 lần (hợp đồng + phụ lục), có tên bên A', (day.text.match(/ĐẠI DIỆN BÊN A/g) || []).length === 2 && day.text.includes('NGUYỄN VĂN A'))
kiem('đầu trang ghi mẫu hợp đồng', day.z.file('word/header1.xml').asText().includes('SVT.MB05 – HỢP ĐỒNG DỊCH VỤ'))
kiem('khổ A4', day.doc.includes('w:w="11906" w:h="16838"'))
// Mỗi ô bảng phải có ít nhất 1 <w:p> (thiếu là Word báo file hỏng)
kiem('ô bảng nào cũng có đoạn văn', !/<w:tc>(?:(?!<w:p>|<w:p ).)*?<\/w:tc>/s.test(day.doc))
const trong = chu(buildContractDocx({ soHD: '', ngayLap: '', tuNgay: '', denNgay: '', phiThang: 0, benA: {} }))
kiem('mẫu trống: chừa chỗ điền, không in 0 đ', trong.text.includes('…… đ/tháng') && !/\b0 đ\/tháng/.test(trong.text))
// Bản in (nút Xuất PDF) cùng nội dung bản Word
const html = buildContractHtml({ soHD: 'X/1', ngayLap: 'ngày 01 tháng 12 năm 2026', tuNgay: '01/12/2026', denNgay: '30/11/2027', phiThang: 3240000, phiBangChu: 'Ba triệu', benA: { ten: 'Công ty <A> & B', daiDien: 'Nguyễn Văn A' } })
const chuHtml = html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
kiem('bản in: đủ Điều 1 → 9 + phụ lục + 2 lần ký', [1, 2, 3, 4, 5, 6, 7, 8, 9].every(n => chuHtml.includes('Điều ' + n + ':')) && chuHtml.includes('PHỤ LỤC SỐ 01') && (chuHtml.match(/ĐẠI DIỆN BÊN A/g) || []).length === 2)
kiem('bản in: thoát ký tự HTML trong tên khách, không còn dấu ** thô', html.includes('CÔNG TY &lt;A&gt; &amp; B') && !chuHtml.includes('**'))
kiem('bản in: cùng phí, cùng số tài khoản, cùng biểu phí HCNS', chuHtml.includes('3.240.000 đ/tháng') && chuHtml.includes(BEN_B.stk) && chuHtml.includes(HCNS_PER_HEAD.toLocaleString('vi-VN') + ' đ/lao động/tháng'))
// Hợp đồng từ báo giá Phòng Kinh doanh
kiem('địa chỉ Bên B đúng chữ anh chốt', BEN_B.diaChi === '16 Bình Lợi, Phường Bình Lợi Trung, TP. Hồ Chí Minh, Việt Nam' && day.text.includes(BEN_B.diaChi))
// Mẫu SVT.MB05 anh sửa 03/12/2026
kiem('mẫu MB05 03/12: căn cứ Luật QLT 108/2025, bỏ 106/2016 + 38/2019', day.text.includes('Luật Quản lý thuế số 108/2025/QH15') && !day.text.includes('106/2016') && !day.text.includes('38/2019'))
kiem('mẫu MB05 03/12: Bên B có tên tài khoản, PGD Bạch Đằng', day.text.includes('CONG TY CO PHAN TU VAN THUE SAVITAX') && day.text.includes('PGD Bạch Đằng'))
kiem('mẫu MB05 03/12: Điều 1 có BCTC + BHXH, không còn "dưới 30 chứng từ" / "Ngoài ra"', day.text.includes('lập Báo cáo tài chính năm dựa trên chứng từ') && day.text.includes('báo tăng, báo giảm') && !day.text.includes('(dưới 30 chứng từ)') && !day.text.includes('Ngoài ra:'))
kiem('mẫu MB05 03/12: phụ lục riêng hợp đồng (1.000.000 chưa phát sinh DT, mục 14 xin cấp hóa đơn, FDI 3.000.000)', day.text.includes('xin cấp hóa đơn') && day.text.includes('Hành chính nhân sự – BHXH hằng tháng') && day.text.includes('Ngân hàng Nhà nước là 3.000.000 đ') && day.text.includes('5.000.000 đ/02 ngày'))
kiem('chỉ xuất từ bước Chốt báo giá', [duocXuatHopDong({}, 'bao_gia'), duocXuatHopDong({}, 'chot_bao_gia'), duocXuatHopDong({}, 'gui_hd'), duocXuatHopDong({ contract_status: 'signed' }, null), duocXuatHopDong({ contract_status: 'sent' }, 'that_bai')].join() === 'false,true,true,true,false')
const q = { quote_no: '031103', tax_code: '0316412352', company_name: 'CÔNG TY TNHH MẪU', monthly_final: 9999999, contract_status: 'draft',
  survey: { address: '5 Đường B', phone: '0909 000 111' } }
const it = [{ service: 'Dịch vụ kế toán – thuế trọn gói', billing: 'monthly', amount: 3000000, start_month: '2027-01' },
  { service: 'Dịch vụ HCNS', billing: 'monthly', amount: 1500000, start_month: '2027-02' },
  { service: 'Lập BCTC năm', billing: 'yearly', amount: 3000000 },
  { service: 'Phần mềm MISA ASP – 3 năm', billing: 'once', amount: 8100000, to_savitax: false }]
const h = hopDongTuBaoGia(q, it, '2026-12-03')
kiem('phí tháng = tổng dòng phí tháng (không lấy monthly_final cũ)', h.phiThang === 4500000 && h.phiBangChu.startsWith('Bốn triệu năm trăm'))
kiem('bắt đầu từ tháng thu sớm nhất, hết hạn sau 1 năm', h.tuNgay === '01/01/2027' && h.denNgay === '31/12/2027' && h.soHD === '0101/2027/HĐTVT-SAVITAX/0316412352')
kiem('liệt kê đủ khoản phí, MISA ghi trả thẳng nhà cung cấp', h.khoanPhi.length === 4 && h.khoanPhi[3].includes('thanh toán trực tiếp cho nhà cung cấp') && h.khoanPhi[2].includes('/năm'))
kiem('bên A lấy từ báo giá, đại diện để trống cho khách điền', h.benA.mst === '0316412352' && h.benA.dienThoai === '0909 000 111' && h.benA.daiDien === '')
const hd = chu(buildContractDocx(h)).text
kiem('hợp đồng in mục khoản phí theo báo giá', hd.includes('Các khoản phí theo Báo giá số 031103:') && hd.includes('4.500.000 đ/tháng'))
kiem('hợp đồng từ báo giá: điền số + ngày báo giá vào Điều 4', chu(buildContractDocx(hopDongTuBaoGia({ ...q, quote_date: '2026-11-03' }, it, '2026-12-03'))).text.includes('Báo giá số 031103 ngày 03/11/2026 đã được Bên A chấp thuận'))
const motLan = chu(buildContractDocx(hopDongTuBaoGia(q, [it[3]], '2026-12-03'))).text
kiem('báo giá chỉ khoản một lần: khung phí trỏ về báo giá, không để trống phí tháng', motLan.includes('Phí dịch vụ theo các khoản trong Báo giá số 031103') && !motLan.includes('…… đ/tháng'))
const cu = hopDongTuBaoGia({ ...q, monthly_final: 3240000, fees: { lines: [{ label: 'Kế toán', fee: 3240000, key: 'base' }] } }, [], '2026-12-03')
kiem('báo giá chưa tách dòng: dùng monthly_final, bắt đầu từ hôm nay, không in mục khoản phí', cu.phiThang === 3240000 && cu.tuNgay === '03/12/2026' && cu.khoanPhi.length === 0)
kiem('tên file nộp Drive', contractFileName('2026-12-03', 'CÔNG TY A/B') === 'SVT.MB05.HỢP ĐỒNG_CÔNG TY A B_03.12.2026.docx')
console.log(hong ? hong + ' HỎNG, ' + dat + ' đạt' : 'Đạt cả ' + dat)
process.exit(hong ? 1 : 0)

// Kiểm BỘ ĐỌC NỢ THUẾ (lib/noThue.js) — trang "Thông tin nghĩa vụ" của cổng thuế cũ.
//   node scripts/test-no-thue.mjs
//
// Dữ liệu dưới đây là HTML GIẢ, dựng theo đúng khung trang thật (mẫu DevTools 30/10/2026) nhưng
// số và tên là bịa — KHÔNG đưa phản hồi thật của khách vào mã nguồn.
// Hỏng ở đây là hỏng LẶNG LẼ: trang Nợ thuế vẫn hiện, chỉ có con số sai.

import { docNghiaVuThue, tomTatNo, docTruongAn, docPageId, docSo, docNgay, laDiaChiEtax, chanDoanTrang } from '../lib/noThue.js'

let hong = 0
const kiem = (ten, thucTe, mongDoi) => {
  const a = JSON.stringify(thucTe), b = JSON.stringify(mongDoi)
  const dat = a === b
  console.log(`  ${dat ? 'OK   ' : 'HỎNG '}${ten}${dat ? '' : `\n         ra ${a}\n         đáng lẽ ${b}`}`)
  if (!dat) hong++
}

const td = s => `<td style="text-align: right;">\n  ${s}\n  </td>`
const dongMuc1 = (stt, tm, so) => `<tr class="" style="height: 35px;"><td align="center">${stt}</td>`
  + `<td style="text-align: left;">Thuế cơ sở 1 Tỉnh A</td><td>855</td><td style="text-align: left;">${tm}</td><td>VND</td>`
  + so.map(td).join('') + '</tr>'
const dongMuc2 = (stt, ky, tm, tien, han, nhtm, ghiChu = 'Các khoản phải nộp') => `<tr style="height: 30px">`
  + `<td align="center">${stt}</td><td align="center">${stt}</td><td>Phường B - Thuế cơ sở 1</td><td>Còn phải nộp</td><td></td>`
  + `<td>0400000000000001</td><td></td><td>${ky}</td><td>29/04/2026</td><td>${tm}</td>${td(tien)}<td>VND</td><td>855</td>`
  + `<td>26884 - Phường B</td><td>${han}</td>${td(nhtm)}<td>${ghiChu}</td><td></td><td></td><td></td><td></td><td></td></tr>`
const tieuDe = s => `<tr style="height: 30px"><td colspan="22" align="left">&nbsp;<b>${s}</b></td></tr>`

const HTML = `<form name="corpQueryNVTFrom" method="post" action="/etaxnnt/Request" id='corpQueryNVTFrom'>
<input type="hidden" name="dse_sessionId" value="ABC-123" />
<input type="hidden" name="dse_pageId" value="13" />
<input type="hidden" name="dse_processorId" value="XYZ" />
<input type="hidden" name="dse_nextEventName" value="" />
<input type="text" id="mst" name="mst" value="0100000001" readonly/>
</form>
<b>Mục I: Các khoản phải nộp, đã nộp, còn phải nộp</b><table><thead><tr><td>STT</td></tr></thead>
${dongMuc1(1, '1701 - Thuế GTGT hàng SX,KD trong nước', ['1,000,000', '0', '500,000', '3,000,000', '200,000', '0', '0', '0', '0', '0', '0', '0'])}
${dongMuc1(2, '4931 - Tiền chậm nộp thuế GTGT', ['0', '0', '0', '15,000', '0', '0', '0', '0', '0', '0', '0', '0'])}
</table>
<b>Mục II: Các khoản còn phải nộp</b><table><tbody id="allResultTableBody">
${tieuDe('A. CÁC KHOẢN CÒN PHẢI NỘP')}
${tieuDe('I. Các khoản thuế, tiền phạt')}
${dongMuc2(1, '00/Q1/2026', '1701 - Thuế giá trị gia tăng', '2,000,000', '04/05/2026', '0')}
${dongMuc2(2, '00/Q3/2026', '1701 - Thuế giá trị gia tăng', '1,000,000', '02/11/2026', '0')}
${dongMuc2(3, '00/Q2/2026', '1701 - Thuế giá trị gia tăng', '500,000', '31/07/2026', '0', 'Được gia hạn nộp thuế')}
${tieuDe('II. Các khoản tiền chậm nộp')}
${tieuDe('B. CÁC KHOẢN THUẾ ĐÃ NỘP')}
${dongMuc2(1, '23/10/2026', '1701 - Thuế giá trị gia tăng', '700,000', '23/10/2026', '0', 'Chứng từ/khoản đã nộp')}
${tieuDe('C. CÁC KHOẢN THUẾ CÒN ĐƯỢC HOÀN')}
</tbody></table>`

console.log('Chữ, số, ngày:')
kiem('số có dấu phẩy', docSo(' 152,084,805 '), 152084805)
kiem('ô trống = 0', docSo(''), 0)
kiem('ngày dd/mm/yyyy → ISO', docNgay('04/05/2026'), '2026-05-04')
kiem('chỉ nhận địa chỉ cổng thuế điện tử', [laDiaChiEtax('https://thuedientu.gdt.gov.vn/etaxnnt/?vnconnect=SSOTHUE&code=x'), laDiaChiEtax('https://evil.example/etaxnnt/')], [true, false])

console.log('')
console.log('Form ẩn của cổng cũ:')
const f = docTruongAn(HTML, 'corpQueryNVTFrom')
kiem('đọc đủ trường form theo tên', [f.dse_sessionId, f.dse_processorId, f.mst], ['ABC-123', 'XYZ', '0100000001'])
kiem('pageId trong trang', docPageId(HTML), '13')
kiem('form không có → null', docTruongAn('<p>trống</p>'), null)

console.log('')
console.log('Bảng Mục I (theo loại thuế):')
const kq = docNghiaVuThue(HTML)
kiem('đọc được trang', kq.docDuoc, true)
kiem('MST', kq.mst, '0100000001')
kiem('2 tiểu mục', kq.muc1.map(r => r.maTieuMuc), ['1701', '4931'])
kiem('còn phải nộp / nộp thừa đúng cột', [kq.muc1[0].conPhaiNop, kq.muc1[0].nopThua, kq.muc1[0].daNop], [3000000, 200000, 500000])

console.log('')
console.log('Bảng Mục II (từng khoản):')
kiem('phần A có 3 khoản, phần B 1 khoản', [kq.muc2.filter(r => r.phan === 'A').length, kq.muc2.filter(r => r.phan === 'B').length], [3, 1])
kiem('khoản đầu: kỳ, số tiền, hạn', [kq.muc2[0].kyThue, kq.muc2[0].soTien, kq.muc2[0].hanNop, kq.muc2[0].nhom], ['00/Q1/2026', 2000000, '2026-05-04', 'I'])
kiem('nhận ra khoản được gia hạn', kq.muc2.map(r => r.giaHan), [false, false, true, false])

console.log('')
console.log('Tóm tắt cho màn hình (hôm nay 30/10/2026):')
const tt = tomTatNo(kq, '2026-10-30')
kiem('tổng còn phải nộp = Σ Mục I', tt.tongConPhaiNop, 3015000)
kiem('quá hạn: chỉ Q1 (Q3 chưa tới hạn, Q2 được gia hạn)', tt.tongQuaHan, 2000000)
kiem('có gia hạn', tt.coGiaHan, true)

console.log('')
console.log('Trang lạ / đổi giao diện:')
kiem('không có Mục I/II → không đọc được, không bịa số', docNghiaVuThue('<html>Phiên đã hết hạn</html>').docDuoc, false)

// Bố cục MỚI của cổng (anh chụp 17/12/2026): không còn Mục I / Mục II, một bảng duy nhất. HTML giả, số bịa.
console.log('')
console.log('Bố cục mới (không có Mục I / Mục II):')
const MOI = `<form name="corpQueryNVTFrom" id="corpQueryNVTFrom"><input type="hidden" name="dse_sessionId" value="A"/>
<input type="text" value="0100000001" id="mst" name="mst"/></form>
<b>Các khoản còn phải nộp, nộp thừa, còn được hoàn đã được ghi nhận trong hệ thống ứng dụng quản lý thuế</b>
<table><thead><tr><td>STT</td><td>Thứ tự thanh toán</td></tr></thead><tbody id="allResultTableBody">
${tieuDe('A. CÁC KHOẢN CÒN PHẢI NỘP')}
${tieuDe('I. Các khoản thuế, tiền phạt')}
${dongMuc2(1, '00/Q3/2026', '1701 - Thuế giá trị gia tăng', '1,000,000', '02/11/2026', '0')}
${dongMuc2(2, '00/Q3/2026', '1001 - Thuế thu nhập từ tiền lương, tiền công', '300,000', '02/11/2026', '300,000')}
${tieuDe('II. Các khoản tiền chậm nộp')}
${tieuDe('III. Các khoản thu khác thuộc NSNN trừ tiền chậm nộp, tiền phạt')}
${tieuDe('IV. Khoản thuế đang chờ xử lý')}
${tieuDe('B. CÁC KHOẢN THUẾ ĐÃ NỘP')}
${dongMuc2(1, '00/CN/2025', '1001 - Thuế thu nhập từ tiền lương, tiền công', '50,000', '23/03/2026', '0', 'Tạm nộp/nộp thừa')}
${tieuDe('C. CÁC KHOẢN THUẾ CÒN ĐƯỢC HOÀN')}
</tbody></table>`
const km = docNghiaVuThue(MOI)
kiem('đọc được, nhận là bố cục mới, đúng MST', [km.docDuoc, km.boCucMoi, km.mst], [true, true, '0100000001'])
kiem('phần A 2 khoản, phần B 1 khoản', [km.muc2.filter(r => r.phan === 'A').length, km.muc2.filter(r => r.phan === 'B').length], [2, 1])
kiem('tổng theo tiểu mục tự cộng từ các khoản', km.muc1.map(r => [r.maTieuMuc, r.conPhaiNop, r.nopThua]), [['1701', 1000000, 0], ['1001', 300000, 50000]])
kiem('tóm tắt: còn phải nộp 1.300.000, quá hạn 1.000.000 (khoản 300.000 đã nộp ngân hàng)', [tomTatNo(km, '2026-12-17').tongConPhaiNop, tomTatNo(km, '2026-12-17').tongQuaHan], [1300000, 1000000])
const kmTrong = docNghiaVuThue(MOI.replace(/<tr style="height: 30px"><td align="center">[\s\S]*?<\/tr>/g, ''))
kiem('công ty không nợ (chỉ còn các dòng tiêu đề) → đọc được, 0 khoản', [kmTrong.docDuoc, kmTrong.muc2.length, tomTatNo(kmTrong, '2026-12-17').tongConPhaiNop], [true, 0, 0])
// Đổi 17/12/2026 sau khi có lượt tra thật: cùng mã, công ty khác ra đủ bảng → câu này là câu trả lời thật của cổng.
const kt = docNghiaVuThue('<form id="corpQueryNVTFrom"><input id="mst" name="mst" value="0100000001"/></form><p>Không tìm thấy thông tin nghĩa vụ thuế</p>')
kiem('trang "Không tìm thấy thông tin nghĩa vụ thuế" (đúng trang tra cứu) → hợp lệ, 0 khoản', [kt.docDuoc, kt.khongCoDuLieu, kt.muc2.length, kt.mst, tomTatNo(kt, '2026-12-17').tongConPhaiNop], [true, true, 0, '0100000001', 0])
kiem('câu đó ở trang KHÁC (không có form tra cứu) → vẫn là không đọc được', docNghiaVuThue('<p>Không tìm thấy thông tin nghĩa vụ thuế</p>').docDuoc, false)

// 17/12/2026: 4 công ty đầu tiên trên bản thật hỏng ở bước cuối, dòng lỗi không đủ để biết vì sao.
console.log('')
console.log('Trang viết chữ bằng thực thể HTML / chữ tách dấu / "MỤC I." vẫn đọc được:')
const maHoa = s => s.replace(/[^\x00-\x7f]/g, k => '&#' + k.codePointAt(0) + ';')
kiem('chữ có dấu viết bằng thực thể số', docNghiaVuThue(maHoa(HTML)).muc2.length, 4)
kiem('chữ tách dấu (NFD)', docNghiaVuThue(HTML.normalize('NFD')).muc1.length, 2)
kiem('"MỤC I." viết hoa, dấu chấm', docNghiaVuThue(HTML.replace('Mục I:', 'MỤC I.').replace('Mục II:', 'MỤC II.')).docDuoc, true)
console.log('')
console.log('Không đọc được thì tóm tắt trang để biết cổng trả gì:')
const cd = chanDoanTrang('<html><head><title>L&#7895;i</title><script>var a="Mục I: x"</script></head><body><form id="corpQueryNVTFrom"></form><p>Không tìm thấy dữ liệu nghĩa vụ</p></body></html>')
kiem('có tiêu đề, cờ form, đoạn chữ quanh câu báo', [cd.tieuDe, cd.coForm, cd.coBangKetQua, /Không tìm thấy dữ liệu/.test(cd.quanhLoi || ''), cd.quanhMuc], ['Lỗi', true, false, true, null])

console.log(hong === 0 ? '\nTẤT CẢ ĐỀU ĐẠT.' : `\nCÓ ${hong} MỤC HỎNG.`)
process.exit(hong === 0 ? 0 : 1)

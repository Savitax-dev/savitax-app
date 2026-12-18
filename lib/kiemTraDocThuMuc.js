// Đọc thư mục công ty trên máy rồi cho APP TỰ CHẤM 20 mục kiểm tra cuối năm — chạy ở TRÌNH DUYỆT (anh duyệt 18/12/2026,
// docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md mục 9). Dùng đúng bộ đọc của Soát xét năm (lib/soatbaocao/docThuMuc.js).
// CHỈ ĐỌC: không ghi gì vào thư mục. Kết quả trả về chỉ gồm trạng thái từng mục + số đếm + tên phép kiểm (lib/kiemTraTuDong.js).
import { quetCongTy, gopNamTroRieng } from '@/lib/phanTich/thuMuc'
import { layThuMucChinh, dsThuMucNamCu, quyenDoc, khoaDem, layDem, ghiDem } from '@/lib/phanTich/khoMay'
import { chamTuDong } from '@/lib/kiemTraTuDong'

const DEM = { khoa: khoaDem, lay: layDem, ghi: ghiDem }
const mst10 = s => (String(s || '').replace(/\s/g, '').split('-')[0].match(/^\d{10}$/) || [null])[0]

// Thư mục nhân viên đã trỏ cho công ty (dùng chung với Tờ khai / Soát xét) + các thư mục năm trỏ riêng. Phải gọi trong cú bấm
// (xin lại quyền đọc). Trả { tayChinh, tayNam: [], loi }.
export async function thuMucCuaNhanVien(clientId) {
  const chinh = await layThuMucChinh(clientId, { xinQuyen: true })
  const tayNam = []
  for (const t of await dsThuMucNamCu(clientId)) if (await quyenDoc(t, { xinQuyen: true })) tayNam.push(t)
  const tayChinh = chinh?.trangThai === 'san_sang' ? chinh.tay : null
  if (!tayChinh && !tayNam.length) {
    return { loi: chinh?.trangThai === 'treo' ? 'Chrome không trả lời khi hỏi quyền đọc thư mục — đóng hẳn Chrome mở lại rồi thử.'
      : chinh?.tay ? 'Chưa được cấp quyền đọc thư mục công ty — bấm lại và chọn "Cho phép".'
      : 'Công ty này chưa trỏ thư mục trên máy anh/chị. Bấm "Chọn thư mục công ty" rồi đọc lại.' }
  }
  return { tayChinh, tayNam }
}

// → { ketQua, soFile, soLoiDoc, canhBao: [], khongDoiChieuMst }. Ném Error có câu tiếng Việt khi không đọc được / sai công ty.
export async function docVaCham({ tayChinh, tayNam = [], cty, nam, tienDo }) {
  const gop = { nam: {}, namBoQua: [], canhBao: [] }
  if (tayChinh) {
    const kq = await quetCongTy(tayChinh, { tuNam: nam - 1 })
    if (kq.tang === 'bo_bao_cao') throw new Error(`Thư mục đang trỏ là "${tayChinh.name}" (tầng bộ báo cáo). Kiểm tra cuối năm cần đọc cả sổ sách — trỏ lại thư mục CÔNG TY hoặc thư mục năm.`)
    Object.assign(gop.nam, kq.nam); gop.canhBao.push(...kq.canhBao)
  }
  for (const t of tayNam) {
    try { gopNamTroRieng(gop, await quetCongTy(t, { tuNam: 0 }), t.name) } catch { gop.canhBao.push(`Không mở được thư mục năm "${t.name}"`) }
  }
  if (!gop.nam[nam]) throw new Error(`Không thấy thư mục năm ${nam} trong thư mục đã trỏ (thấy: ${Object.keys(gop.nam).sort().join(', ') || 'không năm nào'}).`)

  const bm = await import('@/lib/soatbaocao/docThuMuc')
  // ĐÚNG CÔNG TY? Đọc MST trên vài tờ khai XML của năm — khác MST công ty thì KHÔNG chấm, không ghi gì (ví dụ V8 của spec).
  const cuaCty = mst10(cty?.mst)
  let khongDoiChieuMst = true
  if (cuaCty) {
    const xml = (await bm.tepSoatNam(gop.nam[nam])).tep.filter(t => t.duoi === 'xml').slice(0, 12)
    for (const t of xml) {
      let x = ''
      try { x = (await (await t.tay.getFile()).text()).slice(0, 6000) } catch { continue }
      if (!/<HSoThueDTu\b/.test(x)) continue
      const m = mst10(x.match(/<mst>\s*([\d-]+)\s*<\/mst>/i)?.[1])
      if (!m) continue
      if (m !== cuaCty) throw new Error(`Thư mục này là của MST ${m} (file "${t.ten}") — không phải ${cty.ten || 'công ty này'} (MST ${cuaCty}). Không chấm, không ghi kết quả.`)
      khongDoiChieuMst = false
      break
    }
  }

  const quetTheoNam = {}
  for (const n of [nam - 1, nam]) if (gop.nam[n]) quetTheoNam[n] = gop.nam[n]
  const hs = await bm.docHoSoSoat({ quetTheoNam, meta: { ten: cty?.ten || '', mst: cty?.mst || '' }, dem: DEM, tienDo })
  const S = hs.X.getS(); S.meta.ky = 'nam'
  const C = bm.tinhNamSoat(hs.X, nam)
  const ketQua = chamTuDong({ C, S: hs.X.getS(), soPhu: hs.X.soPhu?.[nam], nam })
  return {
    ketQua, soFile: hs.file.length, soLoiDoc: hs.loi.length, khongDoiChieuMst,
    canhBao: [...gop.canhBao, ...hs.canhBao, ...hs.loi.slice(0, 3).map(l => `Không đọc được "${l.tep?.ten}": ${l.loi}`)].slice(0, 6),
  }
}

// Phân hệ Pháp lý — MẪU WORD SỬA TRÊN APP + TRƯỜNG TỰ KHAI BÁO (sql/66). CHỈ chạy ở máy chủ.
//   Mã nào có bản 'ap_dung' trong legal_word_templates thì xuất Word dùng bản đó, không có thì dùng văn bản nguồn trong mã
//   (lib/phaply/word/nguon/<MÃ>.txt → templates/phaply/word/<MÃ>.docx). Bảng chưa có (chưa chạy sql/66) → coi như không có bản sửa.
//   Nhớ 30 giây trong tiến trình: duyệt / quay lại gọi xoaNho() để lần xuất kế tiếp đọc bản mới.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { dongGoi } from './word/khung.js'

let nho = null, nhoLuc = 0
export const xoaNho = () => { nho = null }

// → { apDung: Map(ma → { id, ban, nguon }), truong: [ô thông tin tự khai báo] }
export async function docMauSua(admin) {
  if (nho && Date.now() - nhoLuc < 30000) return nho
  const [m, t] = await Promise.all([
    admin.from('legal_word_templates').select('id, ma, ban, nguon').eq('trang_thai', 'ap_dung').order('id'),
    admin.from('legal_custom_fields').select('id, bien_the, k, nhan, kieu, chon, bat_buoc, goi_y, thu_tu').eq('is_active', true).order('thu_tu').order('id'),
  ])
  nho = {
    apDung: new Map((m.error ? [] : m.data || []).map(r => [r.ma, r])),
    truong: (t.error ? [] : t.data || []).map(oTuDong),
  }
  nhoLuc = Date.now()
  return nho
}

// dòng legal_custom_fields → ô cùng khuôn lib/phaply/thongTin.js (thêm bien_the để lọc theo thủ tục)
export const oTuDong = r => ({ k: r.k, nhan: r.nhan, kieu: r.kieu, ...(r.chon ? { chon: r.chon } : {}), ...(r.bat_buoc ? { bat_buoc: true } : {}),
  ...(r.goi_y ? { goiY: r.goi_y } : {}), bien_the: r.bien_the, tu_khai: true, id: r.id })

export const nguonGoc = ma => readFileSync(join(process.cwd(), 'lib', 'phaply', 'word', 'nguon', ma + '.txt'), 'utf8')

// .docx của một mã: bản áp dụng trên app (dựng từ nguồn) hoặc file trong mã nguồn
export function docxCua(ma, apDung, tieuDe) {
  const r = apDung?.get(ma)
  if (r) return dongGoi(r.nguon, { tieuDe })
  return readFileSync(join(process.cwd(), 'templates', 'phaply', 'word', ma + '.docx'))
}

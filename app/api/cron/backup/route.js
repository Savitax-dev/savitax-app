import { createClient } from '@supabase/supabase-js'
import { Resend } from 'resend'
import { gzipSync } from 'node:zlib'
import { ensureFolder, uploadTep, lietKeTep, trashFile } from '@/lib/googleDrive'
import { ngayVNCua, laThuBay, tenBackup, conGiuSupabase, conGiuDrive, tenTepDrive, khoaChinhTuSpec } from '@/lib/saoLuu'

export const maxDuration = 60

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

const BUCKET = 'db-backups'
const FILES_BUCKET = 'client-files'   // file đính kèm hồ sơ công ty — mất là không tạo lại được
const MAIL_NHAN = 'nghgan@gmail.com'
// Lưu ý: 'fee_collections' được code (app/clients/page.js) tham chiếu nhưng KHÔNG tồn tại thật
// trong database (bảng chưa từng được migrate) — đã loại khỏi danh sách backup để tránh lỗi.
// KHÔNG liệt kê `client_change_log_readable` / `client_credentials_readable`: đó là VIEW đọc từ
// chính 2 bảng gốc bên dưới (xem sql/client_*_view.sql) — backup thêm chỉ nhân đôi dữ liệu.
const TABLES = [
  // Kế toán (lõi) — có ở MỌI bản, kể cả các bản clone
  'clients', 'staff', 'rooms', 'roles', 'permissions', 'role_permissions',
  'service_fees', 'task_definitions', 'task_records',
  'client_secondary_staff', 'client_change_log', 'client_credentials', 'debt_rollovers',
  'staff_extra_roles',   // kiêm nhiệm nhiều vai trò — thiếu là sai phân quyền khi khôi phục
  'debt_records',   // bảng cũ, giữ lại cho đủ dữ liệu
  // HCNS — chỉ có ở bản Savitax (bản clone không cài, sẽ tự bỏ qua, xem MISSING_TABLE_CODES)
  'hcns_clients', 'hcns_service_fees', 'hcns_service_templates', 'hcns_service_template_tasks',
  'hcns_case_services', 'hcns_case_service_tasks', 'hcns_case_service_status_log',
  'hcns_case_payments', 'hcns_case_notes', 'hcns_case_note_reads', 'hcns_recurring_tasks',
  // Phòng Kinh doanh — cũng chỉ có ở bản Savitax
  'sales_leads', 'sales_quotes', 'sales_lead_activities', 'sales_channels',
  // Đối soát ngân hàng — giao dịch VPS đẩy lên + dấu vết đã ghi công nợ (post_detail)
  'bank_transactions', 'bank_action_logs',
  // Thêm 13/10/2026 — soát lại lúc chụp toàn bộ dữ liệu thì thấy các bảng dựng từ 05/10 trở đi và cả
  // phân hệ Tờ khai CHƯA có trong bản backup hằng tuần. Bảng nào thiếu (bản clone) sẽ tự bỏ qua.
  'other_services', 'other_service_payments', 'debt_writeoffs', 'kpi_violations', 'hcns_headcount',
  'tax_accounts', 'tax_filing_types', 'tax_filings', 'tax_notices', 'tax_obligations', 'tax_holidays',
  'tax_client_filings', 'tax_sync_jobs', 'tax_access_logs',
  // Nợ thuế + lịch Tự đồng bộ (sql/71, 17/12/2026).
  'tax_debt_checks', 'tax_debt_extensions', 'tax_debt_paid_marks', 'tax_auto_sync_settings',
  // Thêm 15/10/2026 — dấu "TP đã kiểm tra" (sql/27) và bằng chứng mail báo cáo tự tick (sql/30).
  'checklist_reviews', 'mail_evidence',
  // Phân hệ Hóa đơn điện tử — anh gác lại 13/10/2026, bảng đã tạo nhưng chưa có dữ liệu. Liệt kê
  // sẵn để lúc mở lại khỏi quên; bản clone không có thì tự bỏ qua.
  'hoadon_tai_khoan', 'hoadon_dau_vao',
  // Phân hệ Tiền lương (sql/31–39).
  'luong_cap_bac', 'luong_nhan_vien', 'luong_ngay_le', 'luong_cham_cong', 'luong_cham_cong_log',
  'luong_dvk_khai', 'luong_bang_chot', 'luong_dieu_chinh', 'luong_phieu_xac_nhan', 'luong_ngan_hang',
  'luong_hoa_hong_bac', 'luong_hoa_hong_so',
  // Thêm 30/11/2026 — 12 bảng email 27/11 báo chưa liệt kê, cộng bảng Báo cáo khách hàng (sql/64, tạo 28/11).
  'luong_ctv_chot', 'luong_ctv_giu_lai', 'luong_ctv_phieu',
  'sales_quote_items', 'sales_contract_payments',
  'sales_bonus_reports', 'sales_bonus_settings', 'sales_staff_bonus',
  'bao_cao_khach',
  'kiem_tra_cuoi_nam',   // bảng 20 mục kiểm tra cuối năm QT.09 (sql/70)
  'zalo_tin_nhan', 'zalo_nhom', 'zalo_mau_anh', 'zalo_gui',   // Zalo Bot đang gác
]

// VIEW, không phải bảng — đọc lại từ chính bảng gốc đã có ở trên, backup thêm chỉ nhân đôi dữ
// liệu. Phải liệt kê ở đây để bước TỰ KIỂM bên dưới không tưởng là bảng bị bỏ sót.
// room_kpi / staff_kpi cũng là view (tính từ task_records, service_fees), mã nguồn không còn dùng.
const VIEWS = ['client_change_log_readable', 'client_credentials_readable', 'room_kpi', 'staff_kpi']

// TỰ KIỂM DANH SÁCH BẢNG — thêm 15/10/2026.
//
// Danh sách TABLES ở trên viết tay, nên tạo bảng mới mà quên thêm vào là backup IM LẶNG bỏ sót.
// Chuyện này đã xảy ra BA LẦN: 13/10 (cả loạt bảng từ 05/10 và toàn bộ phân hệ Tờ khai), rồi
// tax_access_logs, rồi 15/10 (checklist_reviews, mail_evidence). Lần nào cũng chỉ phát hiện nhờ
// có người ngồi soát tay.
//
// Nay mỗi lần chạy, hỏi thẳng PostgREST xem đang phục vụ những bảng nào. Bảng nào CHƯA có trong
// TABLES thì VẪN BACKUP LUÔN cho đủ, đồng thời CẢNH BÁO trong email để có người thêm vào danh sách
// một cách có chủ đích. Thà backup thừa một bảng còn hơn thiếu dữ liệu đúng lúc cần khôi phục.
// Hỏi không được thì chạy với TABLES như cũ và cũng cảnh báo — không vì bước này mà mất backup.
async function bangChuaLietKe() {
  try {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    const res = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/', {
      headers: { apikey: key, Authorization: 'Bearer ' + key },
    })
    if (!res.ok) return { ds: [], loi: 'HTTP ' + res.status, khoa: {} }
    const spec = await res.json()
    const tatCa = Object.keys(spec?.definitions || {})
    return { ds: tatCa.filter(t => !TABLES.includes(t) && !VIEWS.includes(t)).sort(), loi: null, khoa: khoaChinhTuSpec(spec.definitions) }
  } catch (e) {
    return { ds: [], loi: e.message, khoa: {} }
  }
}

// Bảng không tồn tại (bản clone thiếu module HCNS/Kinh doanh) KHÔNG được làm hỏng cả bản backup
// — trước đây chỉ 1 bảng lỗi là route trả 500 và không lưu gì cả. Các mã này = "bảng/quan hệ
// không có trong schema" của PostgREST.
const MISSING_TABLE_CODES = ['42P01', 'PGRST205', 'PGRST202']
const isMissingTable = (err) =>
  MISSING_TABLE_CODES.includes(err?.code) ||
  /does not exist|could not find the table/i.test(err?.message || '')

const PAGE_SIZE = 1000

// PostgREST mặc định giới hạn tối đa 1000 dòng/truy vấn (db.max_rows) — .select('*') đơn lẻ sẽ
// âm thầm cắt bớt dữ liệu với bảng lớn hơn (vd task_definitions ~1250 dòng). Phải phân trang để
// lấy đủ toàn bộ, không phụ thuộc số dòng hiện tại của bảng.
//
// Sắp theo KHOÁ CHÍNH để lật trang ổn định: không sắp thì Postgres trả mỗi trang một thứ tự, bản backup
// của bảng lớn (task_records hơn 11.000 dòng) vừa có dòng lặp vừa sót dòng (soát 17/10/2026). Khoá chính lấy từ
// mô tả của PostgREST nên bảng không có cột id (luong_dieu_chinh…) cũng được sắp; không hỏi được thì sắp theo id.
async function fetchAllRows(supabase, table, khoa) {
  const rows = []
  let from = 0
  let cot = khoa?.length ? khoa : ['id']
  while (true) {
    const doc = () => {
      let q = supabase.from(table).select('*')
      for (const c of cot) q = q.order(c)
      return q.range(from, from + PAGE_SIZE - 1)
    }
    let { data, error } = await doc()
    if (error && from === 0 && cot.length && !isMissingTable(error) && /column/i.test(error.message || '')) {
      cot = []
      ;({ data, error } = await doc())
    }
    if (error) return { table, error }
    rows.push(...(data || []))
    if (!data || data.length < PAGE_SIZE) break
    from += PAGE_SIZE
  }
  return { table, data: rows, error: null }
}

// Mọi file trong một kho (đi hết thư mục con, lật trang)
async function lietKeKho(supabase, bucket, prefix = '') {
  const ra = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(bucket)
      .list(prefix, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error(bucket + ': ' + error.message)
    for (const f of (data || [])) {
      const path = prefix ? prefix + '/' + f.name : f.name
      if (f.id) ra.push({ bucket, path, size: f.metadata?.size || 0 })
      else ra.push(...await lietKeKho(supabase, bucket, path))
    }
    if (!data || data.length < 1000) break
  }
  return ra
}

// Chạy tối đa 4 việc cùng lúc
async function chaySongSong(ds, viec) {
  const hang = [...ds]
  await Promise.all([1, 2, 3, 4].map(async () => { while (hang.length) await viec(hang.shift()) }))
}

// Chép bản backup + file đính kèm sang Google Drive (thư mục BACKUP_DRIVE_FOLDER_ID). Chỉ chép file CHƯA có
// hoặc đổi dung lượng; hết giờ thì đêm sau chép tiếp. Không bao giờ xoá file đính kèm trên Drive.
async function chepSangDrive(supabase, { fileName, goi, tep, homNay, hetGio }) {
  const kq = { banBackup: false, tepMoi: 0, tepCon: 0, donBanCu: 0, loi: null }
  const goc = process.env.BACKUP_DRIVE_FOLDER_ID
  try {
    await uploadTep(goc, fileName, 'application/gzip', goi)
    kq.banBackup = true
    const thuMucTep = await ensureFolder('Tep dinh kem', goc)
    const daCo = new Map((await lietKeTep(thuMucTep.id)).map(f => [f.name, Number(f.size)]))
    const canChep = tep.filter(f => daCo.get(tenTepDrive(f.bucket, f.path)) !== Number(f.size))
    await chaySongSong(canChep, async f => {
      if (Date.now() > hetGio) return
      const { data: blob, error } = await supabase.storage.from(f.bucket).download(f.path)
      if (error) { kq.loi = f.path + ': ' + error.message; return }
      await uploadTep(thuMucTep.id, tenTepDrive(f.bucket, f.path), 'application/octet-stream', Buffer.from(await blob.arrayBuffer()))
      kq.tepMoi++
    })
    kq.tepCon = canChep.length - kq.tepMoi
    for (const f of await lietKeTep(goc)) {
      if (!conGiuDrive(f.name, homNay)) { await trashFile(f.id); kq.donBanCu++ }
    }
  } catch (e) {
    kq.loi = e.message
  }
  return kq
}

// GET /api/cron/backup — chạy HẰNG ĐÊM 2h sáng VN qua Vercel Cron (vercel.json), có thể gọi tay
// (kèm header Authorization: Bearer $CRON_SECRET; thêm ?mail=1 để nhận email ngay). Đọc toàn bộ bảng, gộp thành
// 1 file JSON nén, lưu vào Supabase Storage (bucket "db-backups") VÀ Google Drive. Email chỉ gửi sáng thứ Bảy
// hoặc khi có lỗi. Khôi phục: docs/khoi-phuc-du-lieu.md + scripts/khoi-phuc-tu-backup.mjs.
export async function GET(request) {
  const auth = request.headers.get('authorization')
  if (auth !== 'Bearer ' + process.env.CRON_SECRET) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = getAdmin()
  const now = new Date()
  const hetGio = now.getTime() + 45000        // chừa 15 giây cho dọn dẹp + email (maxDuration 60)
  const homNay = ngayVNCua(now)
  const laTuan = laThuBay(homNay)             // bản thứ Bảy: chép thêm file đính kèm vào Supabase + gửi email

  // 0. Tự kiểm: bảng nào có trong cơ sở dữ liệu mà chưa liệt kê -> backup luôn, và cảnh báo.
  const { ds: bangThem, loi: loiTuKiem, khoa } = await bangChuaLietKe()
  const canBackup = [...TABLES, ...bangThem]

  // 1. Đọc toàn bộ bảng song song (phân trang từng bảng để không bị cắt bớt dữ liệu)
  const results = await Promise.all(canBackup.map(t => fetchAllRows(supabase, t, khoa[t])))
  // Bảng KHÔNG TỒN TẠI -> bỏ qua và ghi vào tóm tắt (bản clone không cài HCNS/Kinh doanh).
  // Lỗi THẬT (mất quyền, sập DB...) vẫn phải dừng, không được lặng lẽ backup thiếu dữ liệu.
  const skippedTables = results.filter(r => r.error && isMissingTable(r.error)).map(r => r.table)
  const failed = results.filter(r => r.error && !isMissingTable(r.error))
  if (failed.length > 0) {
    const details = failed.map(f => ({ table: f.table, message: f.error.message }))
    // Trước 30/11/2026 chỗ này dừng im lặng: không có email nghĩa là không ai biết đêm đó KHÔNG có backup.
    await guiMail({
      subject: '⚠ Backup Savitax THẤT BẠI — ' + homNay,
      html: '<p>Không đọc được dữ liệu nên đêm nay <b>không có bản backup</b>.</p><ul>' +
        details.map(d => '<li>' + d.table + ': ' + d.message + '</li>').join('') + '</ul>',
    })
    return Response.json({ error: 'Đọc dữ liệu thất bại', details }, { status: 500 })
  }

  const tables = {}
  const rowCounts = {}
  for (const r of results) {
    if (r.error) continue
    tables[r.table] = r.data || []
    rowCounts[r.table] = (r.data || []).length
  }
  const totalRows = Object.values(rowCounts).reduce((a, b) => a + b, 0)

  // 1b. Danh sách tài khoản đăng nhập (Supabase Auth) — KHÔNG có mật khẩu (Supabase mã hoá một
  // chiều, không API nào xuất được). Khôi phục vẫn phải cho nhân viên đặt lại mật khẩu.
  let authUsers = []
  let authError = null
  try {
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
      if (error) { authError = error.message; break }
      const batch = data?.users || []
      authUsers.push(...batch.map(u => ({
        id: u.id, email: u.email, phone: u.phone || null,
        created_at: u.created_at, last_sign_in_at: u.last_sign_in_at || null,
        email_confirmed_at: u.email_confirmed_at || null,
      })))
      if (batch.length < 200) break
    }
  } catch (e) {
    authError = e.message
  }

  // 1c. Mục lục file đính kèm ở MỌI kho (trừ chính kho backup) — để đối chiếu đủ/thiếu khi khôi phục.
  let tep = []
  let khoTep = []
  let storageError = null
  try {
    const { data: ds, error } = await supabase.storage.listBuckets()
    if (error) throw new Error(error.message)
    khoTep = ds.filter(b => b.id !== BUCKET).map(b => ({ id: b.id, public: b.public, file_size_limit: b.file_size_limit || null }))
    for (const b of khoTep) tep.push(...await lietKeKho(supabase, b.id))
  } catch (e) {
    storageError = e.message
  }
  const tepKhach = tep.filter(f => f.bucket === FILES_BUCKET)

  const backupPayload = {
    generated_at: now.toISOString(),
    tables,
    auth_users: authUsers,
    client_files: tepKhach.map(({ path, size }) => ({ path, size })),
    kho_tep: khoTep,
    tep,
    skipped_tables: skippedTables,
    // Bảng tự bổ sung nhờ bước tự kiểm — có mặt trong `tables` ở trên nhưng chưa có trong danh
    // sách viết tay. Ghi lại để lúc khôi phục biết tuần đó danh sách đang lệch.
    tu_bo_sung: bangThem,
  }
  const goi = gzipSync(Buffer.from(JSON.stringify(backupPayload), 'utf8'))
  const fileName = tenBackup(homNay)

  // 2. Upload lên Supabase Storage. Lỗi thì VẪN chép sang Drive — hai nơi độc lập nhau.
  const { error: loiUpload } = await supabase.storage.from(BUCKET)
    .upload(fileName, goi, { contentType: 'application/gzip', upsert: true })
  const uploadError = loiUpload ? loiUpload.message : null

  // 2b. Chép sang Google Drive (ngoài Supabase): mất cả project vẫn còn.
  const coDrive = !!(process.env.GOOGLE_SA_EMAIL && process.env.GOOGLE_SA_PRIVATE_KEY && process.env.BACKUP_DRIVE_FOLDER_ID)
  const drive = coDrive ? await chepSangDrive(supabase, { fileName, goi, tep, homNay, hetGio }) : null

  // 2c. Thứ Bảy: SAO CHÉP file đính kèm sang thư mục backup của tuần này (files/<ngày>/<đường dẫn>, riêng kho khác
  // client-files nằm ở files/<ngày>/_<kho>/...). Lỗi ở bước này không làm hỏng bản backup dữ liệu đã lưu ở trên.
  let copiedFiles = 0
  let copyError = null
  const filePrefix = 'files/' + homNay + '/'
  if (laTuan) {
    try {
      // copy chạy ngay trong Supabase, không tải file về rồi đẩy lên. Chạy lại trong ngày thì file đã có = đạt.
      await chaySongSong(tep, async f => {
        if (Date.now() > hetGio) { copyError = copyError || 'hết giờ, chưa chép đủ file'; return }
        const { error } = await supabase.storage.from(f.bucket).copy(f.path,
          filePrefix + (f.bucket === FILES_BUCKET ? '' : '_' + f.bucket + '/') + f.path, { destinationBucket: BUCKET })
        if (error && !/exists|duplicate/i.test(error.message || '')) copyError = f.path + ': ' + error.message
        else copiedFiles++
      })
    } catch (e) {
      copyError = e.message
    }
  }

  // 3. Dọn bản cũ (14 đêm + thứ Bảy trong 8 tuần) — lỗi ở bước này không coi là thất bại toàn bộ
  let deletedFiles = []
  let cleanupError = null
  if (!uploadError) try {
    const { data: files } = await supabase.storage.from(BUCKET).list('', { limit: 1000 })
    const stale = (files || []).map(f => f.name).filter(ten => !conGiuSupabase(ten, homNay))
    // Dọn luôn các thư mục file đính kèm quá 8 tuần (files/<ngày>/...).
    const { data: dateDirs } = await supabase.storage.from(BUCKET).list('files', { limit: 1000 })
    for (const d of (dateDirs || [])) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.name) || Date.parse(homNay) - Date.parse(d.name) <= 56 * 86400000) continue
      stale.push(...(await lietKeKho(supabase, BUCKET, 'files/' + d.name)).map(f => f.path))
    }
    if (stale.length > 0) {
      const { error } = await supabase.storage.from(BUCKET).remove(stale)
      if (error) cleanupError = error.message
      else deletedFiles = stale
    }
  } catch (e) {
    cleanupError = e.message
  }

  // 4. Email: sáng thứ Bảy luôn gửi kèm file; đêm khác chỉ gửi khi có lỗi cần xử lý.
  const loiNang = []
  // Đặt ĐẦU TIÊN: đây là cảnh báo duy nhất trong danh sách cần người SỬA MÃ NGUỒN.
  if (bangThem.length) loiNang.push('Có ' + bangThem.length + ' bảng CHƯA được liệt kê trong danh sách backup — '
    + 'đã tự backup giúp, nhưng cần thêm vào TABLES trong app/api/cron/backup/route.js: ' + bangThem.join(', '))
  if (uploadError)  loiNang.push('Không lưu được lên Supabase: ' + uploadError)
  if (drive?.loi)   loiNang.push('Chép sang Google Drive lỗi: ' + drive.loi)
  if (loiTuKiem)    loiNang.push('Không tự kiểm được danh sách bảng (' + loiTuKiem + ') — chỉ backup theo danh sách viết tay')
  if (copyError)    loiNang.push('Sao chép file đính kèm lỗi: ' + copyError)
  if (authError)    loiNang.push('Xuất danh sách tài khoản lỗi: ' + authError)
  if (storageError) loiNang.push('Đọc danh sách file lỗi: ' + storageError)
  const nhacNhe = []
  if (!coDrive) nhacNhe.push('Chưa cấu hình chép sang Google Drive (BACKUP_DRIVE_FOLDER_ID) — backup chỉ nằm trong Supabase và email này')
  if (drive?.tepCon) nhacNhe.push('Còn ' + drive.tepCon + ' file đính kèm chưa kịp chép sang Drive, đêm sau chép tiếp')
  if (skippedTables.length) nhacNhe.push('Bỏ qua ' + skippedTables.length + ' bảng không có trong database: ' + skippedTables.join(', '))

  let emailError = null
  // Thiếu bảng trong danh sách thì chỉ nhắc mỗi tuần một lần, không gửi hằng đêm.
  const canMail = laTuan || loiNang.length > (bangThem.length ? 1 : 0) || new URL(request.url).searchParams.get('mail') === '1'
  if (canMail) {
    const rowsHtml = canBackup.filter(t => rowCounts[t] !== undefined)
      .map(t => '<li>' + t + ': ' + rowCounts[t] + ' dòng</li>').join('')
    const canhBao = [...loiNang, ...nhacNhe]
    emailError = await guiMail({
      subject: (loiNang.length ? '⚠ ' : '') + 'Backup Savitax — ' + homNay + ' (' + totalRows + ' dòng)',
      html: '<p>Backup tự động hằng đêm đã ' + (uploadError && !drive?.banBackup ? '<b>KHÔNG lưu được ở đâu cả</b> (chỉ còn file kèm email này)' : 'hoàn tất') + '.</p>' +
        '<p><b>' + Object.keys(rowCounts).length + ' bảng · ' + totalRows + ' dòng</b> · ' +
        authUsers.length + ' tài khoản đăng nhập · ' + tep.length + ' file đính kèm</p>' +
        '<p>Supabase: ' + (uploadError ? '❌' : '✅ ' + fileName) +
        '<br>Google Drive: ' + (!coDrive ? 'chưa cấu hình' : (drive.banBackup ? '✅' : '❌') + ' · file đính kèm mới chép ' + drive.tepMoi) +
        (laTuan ? '<br>Bản sao file tuần này trong Supabase: ' + copiedFiles + '/' + tep.length : '') + '</p>' +
        (canhBao.length ? '<p style="color:#b45309"><b>Lưu ý:</b><br>' + canhBao.join('<br>') + '</p>' : '') +
        '<ul>' + rowsHtml + '</ul>' +
        '<p>Cách khôi phục: docs/khoi-phuc-du-lieu.md trong mã nguồn.</p>',
      attachments: [{ filename: fileName, content: goi }],
    })
  }

  return Response.json({
    ok: !uploadError || !!drive?.banBackup,
    fileName,
    kichThuoc: goi.length,
    giay: Math.round((Date.now() - now.getTime()) / 1000),
    tableCount: Object.keys(rowCounts).length,
    totalRows,
    rowCounts,
    skippedTables,
    bangChuaLietKe: bangThem,
    loiTuKiem,
    authUserCount: authUsers.length,
    authError,
    soTep: tep.length,
    clientFileCount: tepKhach.length,
    uploadError,
    drive,
    copiedFiles,
    copyError,
    storageError,
    deletedFiles,
    cleanupError,
    daGuiMail: canMail,
    emailError,
  }, { status: uploadError && !drive?.banBackup ? 500 : 200 })
}

// Trả null khi gửi được, chuỗi lỗi khi không — lỗi email không coi là thất bại toàn bộ.
async function guiMail({ subject, html, attachments }) {
  if (!process.env.RESEND_API_KEY) return 'Chưa cấu hình RESEND_API_KEY — bỏ qua gửi email.'
  try {
    const resend = new Resend(process.env.RESEND_API_KEY)
    const { error } = await resend.emails.send({
      from: 'Savitax Backup <onboarding@resend.dev>', to: MAIL_NHAN, subject, html, attachments,
    })
    return error ? error.message : null
  } catch (e) {
    return e.message
  }
}

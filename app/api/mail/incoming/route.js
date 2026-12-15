import { createClient } from '@supabase/supabase-js'
import { timingSafeEqual } from 'node:crypto'
import { docMail, khopCty, laTraLoi } from '@/lib/mailBaoCao'
import { emailChinh } from '@/lib/emailNhanVien'

// POST /api/mail/incoming — VPS (/root/acb_zalo/mail_sync.py) đẩy tiêu đề mail "bộ báo cáo thuế"
// nhân viên gửi khách lên đây. App đối chiếu rồi TỰ TICK việc "Gửi mail bộ báo cáo thuế ..." trong
// Checklist công việc.
//
// Không dùng phiên đăng nhập: xác thực bằng `Authorization: Bearer <MAIL_WEBHOOK_SECRET>`, y hệt
// /api/bank/incoming.
//
// Body: { mails: [{ message_id, subject, from_email?, sent_at, received_at?, xac_thuc? }] }  (gửi 1 thư trần cũng được)
//
// AI GỬI + GỬI LÚC NÀO (rà soát mã nguồn 15/12/2026, III.2 — càng quan trọng khi việc này KHOÁ tick tay):
//   · CHỈ TICK khi người gửi là NHÂN VIÊN (email trong bảng staff, kể cả hộp phụ — lib/emailNhanVien.js). Thư từ địa chỉ
//     khác vẫn lưu, kèm lý do, hiện ở "mail chưa khớp". Trước đây ai gửi thư đúng tiêu đề vào hộp thư cũng làm việc được tick.
//   · `xac_thuc` (VPS đọc kết quả SPF/DKIM do Gmail ghi — vps/an_toan_thu.py): 'khong' / 'khong_ro' = dòng From có thể bị
//     giả danh → KHÔNG tick. VPS bản cũ không gửi trường này thì bỏ qua bước này.
//   · `received_at` = giờ MÁY CHỦ THƯ NHẬN (INTERNALDATE). Có thì giờ hoàn thành + kỳ suy theo giờ này, KHÔNG theo dòng
//     "Date" người gửi tự ghi (ghi lùi ngày là việc trễ thành đúng hạn). VPS bản cũ không gửi thì vẫn dùng sent_at như trước.
//
// ────────────────────────────────────────────────────────────────────────────────────────────
// BA LUẬT, chép lại từ đầu lib/mailBaoCao.js vì đây là nơi chúng được THI HÀNH:
//
// 1. CHỈ TICK, KHÔNG BAO GIỜ BỎ TICK. Và việc đã tick từ trước thì GIỮ NGUYÊN `done_at` cũ —
//    không ghi đè bằng giờ gửi mail. Ghi đè là đổi "đúng hạn" thành "trễ" (hoặc ngược lại) của
//    một việc người ta đã làm xong, mà KPI chấm theo đúng dấu đó.
// 2. MƠ HỒ THÌ KHÔNG TICK — vẫn lưu dòng bằng chứng kèm LÝ DO, để dựng danh sách "mail chưa khớp".
// 3. KHÔNG BAO GIỜ TRẢ LỖI VÌ MỘT THƯ HỎNG. Thư nào không đọc được thì ghi lý do rồi đi tiếp;
//    trả 500 là VPS gửi lại mãi một thư hỏng.
// ────────────────────────────────────────────────────────────────────────────────────────────

function secretOk(request) {
  const secret = process.env.MAIL_WEBHOOK_SECRET || ''
  if (secret.length < 24) return false // chưa cấu hình (hoặc quá ngắn) -> đóng cổng
  const got = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  const a = Buffer.from(got), b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function POST(request) {
  if (!secretOk(request)) return Response.json({ error: 'unauthorized' }, { status: 401 })

  let body
  try { body = await request.json() } catch { return Response.json({ error: 'invalid json' }, { status: 400 }) }
  const list = Array.isArray(body?.mails) ? body.mails : body?.message_id ? [body] : []
  if (!list.length) return Response.json({ error: 'empty' }, { status: 400 })
  if (list.length > 300) return Response.json({ error: 'too many' }, { status: 400 })

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

  // Bỏ ngay những thư ĐÃ xử lý — khỏi tra cứu lại và khỏi tick lại.
  const ids = list.map(m => String(m?.message_id || '').trim()).filter(Boolean)
  const { data: daCo, error: loiBang } = await supabase.from('mail_evidence')
    .select('message_id').in('message_id', ids)

  // CHƯA CHẠY sql/30 -> DỪNG, không tick gì cả.
  //
  // Tick được mà không ghi được bằng chứng là tình huống tệ nhất: checklist tự nhiên có dấu, không
  // ai biết dựa vào đâu, và lần chạy sau lại xử lý lại từ đầu vì không có gì để chống trùng.
  // Trả 503 để VPS coi là lỗi tạm thời và thử lại, thay vì nuốt lặng.
  if (loiBang) {
    console.error('mail/incoming: chưa có bảng mail_evidence —', loiBang.message)
    return Response.json(
      { error: 'chưa chạy sql/30_mail_bao_cao.sql — không tick khi chưa ghi được bằng chứng' },
      { status: 503 })
  }
  const daXuLy = new Set((daCo || []).map(r => r.message_id))

  // TICK chỉ đối chiếu với công ty ĐANG HOẠT ĐỘNG: công ty đã ngưng không còn checklist để tick,
  // mà để lẫn vào thì gây mơ hồ với công ty cùng tên (xem lib/mailBaoCao.js).
  //
  // Nhưng VẪN đọc cả nhóm đã ngưng — chỉ để NÓI ĐÚNG LÝ DO. Ca thật 15/10/2026: hai mail báo cáo
  // tháng 9 gửi cho PHỤ LIỆU TPD và PHỤ LIỆU TÂN NGUYÊN PHÚC, tên viết đúng từng chữ, mà nhật ký ghi
  // "không tìm thấy công ty khớp tên" — vì cả hai đã ngưng dịch vụ. Lý do sai thì người đọc đi sửa
  // nhầm chỗ (đi soi tiêu đề), trong khi tiêu đề không có gì sai.
  const [{ data: tatCaCty }, { data: taskDefs }, { data: staffRows }] = await Promise.all([
    supabase.from('clients').select('id, name, client_code, tax_code, report_type, status'),
    supabase.from('task_definitions').select('id, name, month, report_type, is_active').eq('is_active', true),
    supabase.from('staff').select('id, email, is_active'),
  ])
  const clients = (tatCaCty || []).filter(c => (c.status || 'active') === 'active')
  const ctyNgung = (tatCaCty || []).filter(c => (c.status || 'active') !== 'active')
  const staffByEmail = new Map((staffRows || [])
    .filter(s => s.email && s.is_active !== false).map(s => [String(s.email).trim().toLowerCase(), s.id]))   // người đã nghỉ không tính

  const ghi = [], ketQua = { nhan: list.length, trungLap: 0, khop: 0, tick: 0, khongKhop: 0 }

  for (const m of list) {
    const messageId = String(m?.message_id || '').trim()
    if (!messageId || messageId.length > 500) { ketQua.khongKhop++; continue }
    if (daXuLy.has(messageId)) { ketQua.trungLap++; continue }

    const subject = String(m?.subject || '').slice(0, 500)
    // THƯ QUA LẠI (Re:/Fwd:/Trả lời/Chuyển tiếp) KHÔNG LƯU — anh bảo 29/10/2026 "các mail qua lại ko cần đẩy
    // lên app". Chúng không bao giờ được tính là lượt gửi bộ hồ sơ, lưu vào chỉ làm rối nhật ký.
    if (laTraLoi(subject)) { ketQua.boQuaTraLoi = (ketQua.boQuaTraLoi || 0) + 1; continue }
    const fromEmail = m?.from_email ? String(m.from_email).trim().toLowerCase().slice(0, 200) : null
    const ngayGhi = m?.sent_at ? new Date(m.sent_at) : null
    const ngayNhan = m?.received_at ? new Date(m.received_at) : null
    const nhanOk = ngayNhan && !Number.isNaN(ngayNhan.getTime())
    // Giờ dùng để chấm: giờ máy chủ thư NHẬN nếu VPS có gửi, không thì dòng Date (VPS bản cũ).
    const sentAt = nhanOk ? ngayNhan : ngayGhi
    const sentOk = sentAt && !Number.isNaN(sentAt.getTime())
    const xacThuc = m?.xac_thuc == null ? null : String(m.xac_thuc)

    const dong = {
      message_id: messageId, subject, from_email: fromEmail,
      sent_at: sentOk ? sentAt.toISOString() : null,
      client_id: null, task_def_id: null, year: null, month: null,
      matched: false, reason: null, ticked: false,
    }

    if (!sentOk) {
      dong.reason = 'thiếu hoặc sai giờ gửi'
      ghi.push(dong); ketQua.khongKhop++; continue
    }

    const r = docMail({ tieuDe: subject, ngayGui: sentAt, dsCty: clients || [], taskDefs: taskDefs || [] })
    if (!r.ok) {
      dong.client_id = r.client?.id || null
      dong.reason = r.lyDo || 'không khớp'
      // Không ra công ty đang hoạt động nào -> thử nhóm ĐÃ NGƯNG, CHỈ ĐỂ NÓI ĐÚNG LÝ DO, không tick.
      // Gắn luôn client_id để nhật ký hiện được tên công ty, người xem khỏi phải đoán.
      if (!r.client && (r.tenTruoc || r.tenSau)) {
        const ngung = khopCty(r, ctyNgung)
        if (ngung.client) {
          dong.client_id = ngung.client.id
          dong.reason = 'công ty đã ngưng dịch vụ — không còn checklist để tick'
        }
      }
      ghi.push(dong); ketQua.khongKhop++; continue
    }

    dong.client_id = r.client.id
    dong.task_def_id = r.task.id
    dong.year = r.dich.year
    dong.month = r.dich.month
    dong.matched = true
    ketQua.khop++

    // Người gửi phải là NHÂN VIÊN và không bị giả danh — không thì KHÔNG tick (lưu kèm lý do, hiện ở "mail chưa khớp").
    const nguoiGui = (fromEmail && staffByEmail.get(emailChinh(fromEmail))) || null
    const lyDoNguoiGui = !nguoiGui ? 'người gửi không phải nhân viên (' + (fromEmail || 'không có địa chỉ') + ') — không tự tick'
      : (xacThuc === 'khong' || xacThuc === 'khong_ro') ? 'thư không qua kiểm xác thực người gửi (SPF/DKIM) — không tự tick'
      : null
    if (lyDoNguoiGui) {
      dong.matched = false
      dong.reason = lyDoNguoiGui
      ketQua.khop--; ketQua.khongKhop++; ketQua.nguoiGuiLa = (ketQua.nguoiGuiLa || 0) + 1
      ghi.push(dong); continue
    }

    // Đã tick từ trước -> GIỮ NGUYÊN, chỉ lưu bằng chứng. Xem luật 1 ở đầu file.
    const { data: rec } = await supabase.from('task_records')
      .select('id, is_done').eq('client_id', r.client.id).eq('task_def_id', r.task.id)
      .eq('year', r.dich.year).eq('month', r.dich.month).maybeSingle()

    if (rec?.is_done) { ghi.push(dong); continue }

    // `done_at` = GIỜ GỬI MAIL (giờ máy chủ thư nhận nếu VPS có gửi), không phải giờ VPS đọc được. Đó mới là lúc việc
    // thật sự xong, và chênh lệch quyết định đúng hạn hay trễ.
    // `done_by` = nhân viên gửi thư, tra theo email (đã bắt buộc có ở trên).
    const payload = {
      client_id: r.client.id, task_def_id: r.task.id,
      year: r.dich.year, month: r.dich.month,
      is_done: true, done_at: sentAt.toISOString(),
      done_by: nguoiGui,   // hộp thư phụ → đúng người
    }
    const { error } = rec?.id
      ? await supabase.from('task_records').update(payload).eq('id', rec.id)
      : await supabase.from('task_records').upsert(payload, { onConflict: 'client_id,task_def_id,year,month' })

    if (error) {
      // Không tick được thì ĐỪNG lưu dòng bằng chứng -> lần chạy sau VPS gửi lại, thử lại được.
      console.error('mail/incoming: không tick được', messageId, error.message)
      ketQua.khop--; ketQua.khongKhop++
      continue
    }
    dong.ticked = true
    ketQua.tick++
    ghi.push(dong)
  }

  if (ghi.length) {
    const { error } = await supabase.from('mail_evidence')
      .upsert(ghi, { onConflict: 'message_id', ignoreDuplicates: true })
    // Lưu bằng chứng hỏng thì BÁO, nhưng việc đã tick rồi vẫn giữ — không hoàn tác dấu tick chỉ vì
    // không ghi được nhật ký.
    if (error) {
      console.error('mail/incoming: không lưu được bằng chứng', error.message)
      return Response.json({ ok: true, ...ketQua, warn: 'chưa lưu được bằng chứng: ' + error.message })
    }
  }

  return Response.json({ ok: true, ...ketQua })
}

// Mail báo cáo tự tick: CHỈ tick khi người gửi là nhân viên, không bị giả danh, và chấm theo giờ MÁY CHỦ THƯ NHẬN
// (rà soát mã nguồn 15/12/2026, III.2). Cần máy chủ thử có MAIL_WEBHOOK_SECRET:
//   node --env-file=.env.local scripts/test-mail-nguoi-gui.mjs --url http://localhost:3008 --secret <MAIL_WEBHOOK_SECRET của máy chủ thử>
// Tạo 1 công ty tạm + 1 nhân viên tạm, gửi 4 thư giả vào /api/mail/incoming, rồi XOÁ SẠCH. ⚠ KHÔNG chạy vào bản thật
// chưa có bản vá: trên bản cũ thư của "người lạ" vẫn tick (chỉ đụng công ty tạm, nhưng không cần thiết).
import { createClient } from '@supabase/supabase-js'
import crypto from 'node:crypto'
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null }
const url = arg('--url'), secret = arg('--secret')
if (!url || !secret) { console.log('thiếu --url / --secret'); process.exit(1) }
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
let loi = 0
const sai = m => { loi++; console.log('  ✗ ' + m) }, dat = m => console.log('  ✓ ' + m)
const ma = crypto.randomBytes(4).toString('hex').toUpperCase().replace(/[0-9]/g, c => 'GHJKLMNPQR'[c])
const ten = 'ZZKIEMMAIL ' + ma + ' VIETNAM'
const tien = 'zz-kiem-mail-' + Date.now() + '-'
let cty = null, nv = null
try {
  const email = `kiem-mail-${Date.now()}@example.com`
  const u = await admin.auth.admin.createUser({ email, password: 'K-' + crypto.randomBytes(12).toString('hex') + 'a9!', email_confirm: true })
  if (u.error) throw u.error
  nv = u.data.user.id
  const st = await admin.from('staff').insert({ id: nv, full_name: 'ZZ KIEM MAIL', email, role: 'staff', is_active: true })
  if (st.error) throw st.error
  const c = await admin.from('clients').insert({ name: 'CÔNG TY TNHH ' + ten, tax_code: '9998' + String(crypto.randomInt(1e6)).padStart(6, '0'), status: 'active', report_type: 'monthly', assigned_to: nv }).select('id').single()
  if (c.error) throw c.error
  cty = c.data.id
  const d = new Date(Date.now() + 7 * 3600e3), thangTruoc = d.getUTCMonth() === 0 ? 12 : d.getUTCMonth(), nam = d.getUTCMonth() === 0 ? d.getUTCFullYear() - 1 : d.getUTCFullYear()
  const tieuDe = `CÔNG TY TNHH ${ten} - BÁO CÁO THUẾ THÁNG ${thangTruoc}/${nam}`
  const nhan = new Date(Date.now() - 5 * 60e3).toISOString(), ghiLui = new Date(Date.now() - 20 * 86400e3).toISOString()
  const gui = async mails => { const r = await fetch(url + '/api/mail/incoming', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + secret }, body: JSON.stringify({ mails }) }); return { status: r.status, j: await r.json().catch(() => null) } }
  const dong = async id => (await admin.from('mail_evidence').select('matched, ticked, reason, sent_at').eq('message_id', id).maybeSingle()).data
  const viec = async () => (await admin.from('task_records').select('is_done, done_at, done_by').eq('client_id', cty)).data || []

  let r = await gui([{ message_id: tien + '1', subject: tieuDe, from_email: 'nguoi.la@gmail.com', sent_at: nhan, received_at: nhan, xac_thuc: 'dat' }])
  if (r.status !== 200) throw new Error('máy chủ trả ' + r.status + ' ' + JSON.stringify(r.j))
  let x = await dong(tien + '1')
  if (x?.ticked || (await viec()).some(v => v.is_done)) sai('thư của NGƯỜI LẠ vẫn tick'); else if (!/không phải nhân viên/.test(x?.reason || '')) sai('thư người lạ: lý do = ' + x?.reason); else dat('thư của người lạ: không tick — ' + x.reason)

  r = await gui([{ message_id: tien + '2', subject: tieuDe, from_email: email, sent_at: nhan, received_at: nhan, xac_thuc: 'khong' }])
  x = await dong(tien + '2')
  if (x?.ticked || (await viec()).some(v => v.is_done)) sai('thư GIẢ DANH nhân viên (SPF/DKIM không đạt) vẫn tick'); else if (!/xác thực/.test(x?.reason || '')) sai('thư giả danh: lý do = ' + x?.reason); else dat('thư giả danh nhân viên: không tick — ' + x.reason)

  r = await gui([{ message_id: tien + '3', subject: tieuDe, from_email: email.toUpperCase(), sent_at: ghiLui, received_at: nhan, xac_thuc: 'dat' }])
  x = await dong(tien + '3')
  const v = (await viec()).filter(t => t.is_done)
  if (!x?.ticked || v.length !== 1) sai('thư thật của nhân viên không tick: ' + JSON.stringify(x) + ' ' + JSON.stringify(r.j))
  else {
    dat('thư thật của nhân viên: tick')
    if (v[0].done_by !== nv) sai('người làm không phải nhân viên gửi thư'); else dat('người làm = nhân viên gửi thư')
    if (Math.abs(new Date(v[0].done_at) - new Date(nhan)) > 1000) sai('giờ hoàn thành = ' + v[0].done_at + ' (mong giờ máy chủ thư nhận ' + nhan + ', không phải ngày ghi lùi ' + ghiLui + ')')
    else dat('giờ hoàn thành = giờ máy chủ thư nhận, không theo ngày người gửi ghi lùi 20 ngày')
  }

  // VPS bản cũ (không gửi received_at / xac_thuc): vẫn chạy như trước với nhân viên, vẫn chặn người lạ.
  await admin.from('task_records').delete().eq('client_id', cty)
  r = await gui([{ message_id: tien + '4', subject: tieuDe, from_email: email, sent_at: nhan }])
  x = await dong(tien + '4')
  if (!x?.ticked) sai('VPS bản cũ: thư nhân viên không tick — ' + JSON.stringify(x)); else dat('VPS bản cũ (không có received_at / xac_thuc): thư nhân viên vẫn tick')
} catch (e) { sai('lỗi: ' + (e?.message || e)) } finally {
  await admin.from('mail_evidence').delete().like('message_id', 'zz-kiem-mail-%')
  if (cty) { await admin.from('task_records').delete().eq('client_id', cty); await admin.from('clients').delete().eq('id', cty) }
  await admin.from('clients').delete().like('name', 'CÔNG TY TNHH ZZKIEMMAIL %')
  if (nv) { await admin.from('staff').delete().eq('id', nv); await admin.auth.admin.deleteUser(nv) }
  const [a, b, c] = await Promise.all([
    admin.from('clients').select('id').like('name', '%ZZKIEMMAIL%'), admin.from('staff').select('id').eq('full_name', 'ZZ KIEM MAIL'), admin.from('mail_evidence').select('id').like('message_id', 'zz-kiem-mail-%')])
  if (a.data?.length || b.data?.length || c.data?.length) sai(`còn sót dữ liệu tạm: công ty ${a.data?.length}, nhân viên ${b.data?.length}, thư ${c.data?.length}`)
}
console.log(loi ? `\n✗ ${loi} lỗi` : '\n✓ Đạt')
process.exitCode = loi ? 1 : 0

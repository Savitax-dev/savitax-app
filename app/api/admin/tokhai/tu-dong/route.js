// Tự đồng bộ tờ khai theo lịch — Phân hệ Tờ khai (anh duyệt 17/12/2026, docs/spec/tu-dong-bo.md; nguồn: gói Linh Phong 09/12/2026).
//
// GET /api/admin/tokhai/tu-dong[?nv=<staffId>][&nhe=1]
//   Trả lịch + danh sách công ty CẦN QUÉT của một nhân viên (mặc định: chính người gọi).
//   Trưởng phòng / quản trị xem được nhân viên trong phạm vi mình, kèm bảng theo dõi ai đã chạy.
//   `nhe=1`: chỉ lịch + số đếm (dải nhắc ở đầu mọi trang gọi cái này, đừng trả cả danh sách).
//
// PUT /api/admin/tokhai/tu-dong   { lich }   — sửa lịch, cần quyền manage_tax_auto_sync.
//
// ⚠ Route này KHÔNG gọi cổng thuế (bất biến của phân hệ). Nó chỉ chọn công ty; việc đồng bộ chạy
//   ở trình duyệt nhân viên qua tiện ích Chrome (/api/admin/tokhai/tai-file, chế độ dongBo).
//
// "CẦN QUÉT" — luật ở MỘT chỗ: `chamCongTy` (lib/tuDongBoLich.js, hàm thuần, kiểm bằng scripts/test-tu-dong-bo.mjs).
// Route này chỉ nạp dữ liệu, lọc phạm vi rồi gọi hàm đó.
//
// PHẠM VI: nhân viên → công ty mình phụ trách CHÍNH (nhân viên phụ không vào danh sách tự chọn: mỗi công ty một người
// gõ mã, cổng chỉ cho một phiên); trưởng phòng → phòng mình LÀM TRƯỞNG, kèm bảng theo dõi; quản trị → tất cả.
// Bảng theo dõi không có tiền, không có mật khẩu.
import { createClient } from '@supabase/supabase-js'
import { requireLogin, callerHasPermission } from '@/lib/serverAuth'
import { roomsWithRole } from '@/lib/roleUnion'
import { mapPhongTuDanhSachNV } from '@/lib/clientRoom'
import { docDvkOnly } from '@/lib/dvkOnly'
import { laPhongNgoaiNghiepVu } from '@/lib/loaiPhong'
import { nhanKy } from '@/lib/taxDeadline'
import { docTrangThaiNo } from '@/lib/noThueDuLieu'
import {
  LICH_MAC_DINH, chuanHoaLich, mocDaQuaHomNay, lanNhacKeTiep, ngayVNChu, cuaSoTuDong, chamCongTy,
} from '@/lib/tuDongBoLich'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

// PostgREST cắt ở 1000 dòng mà không báo lỗi → lật trang, sắp theo id cho ổn định.
async function docHet(query) {
  let ra = [], tu = 0
  for (;;) {
    const { data, error } = await query().order('id').range(tu, tu + 999)
    if (error) throw new Error(error.message)
    ra = ra.concat(data)
    if (data.length < 1000) return ra
    tu += 1000
  }
}

// Lọc theo lô mã công ty — URL có giới hạn độ dài nên chia 300 mã một lượt.
async function docTheoCty(idCty, taoQuery) {
  let ra = []
  for (let i = 0; i < idCty.length; i += 300) {
    ra = ra.concat(await docHet(() => taoQuery().in('client_id', idCty.slice(i, i + 300))))
  }
  return ra
}

// Bảng chưa có (chưa chạy sql/71) thì chạy bằng lịch mặc định — trang vẫn dùng được.
async function docLich(supabase) {
  const { data, error } = await supabase.from('tax_auto_sync_settings').select('*').eq('id', 1).maybeSingle()
  if (error) return { lich: chuanHoaLich(LICH_MAC_DINH), chuaCaiSQL: true }
  return { lich: chuanHoaLich(data || LICH_MAC_DINH), chuaCaiSQL: !data, capNhatLuc: data?.updated_at || null }
}

const ngayCong = (iso, n) => new Date(new Date(iso + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10)

export async function GET(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })

  const { searchParams } = new URL(request.url)
  const nhe = searchParams.get('nhe') === '1'
  const caller = auth.caller
  const roles = caller.roles?.length ? caller.roles : [caller.role].filter(Boolean)
  const laAdmin = roles.includes('admin')
  const phongLamTruong = roomsWithRole(caller, ['leader'])
  const quanLy = laAdmin || phongLamTruong.length > 0

  const supabase = getAdmin()
  const luc = new Date()
  const homNay = ngayVNChu(luc)

  try {
    const [{ lich, chuaCaiSQL, capNhatLuc }, quyenSua] = await Promise.all([
      docLich(supabase),
      callerHasPermission('manage_tax_auto_sync').then(r => r.ok),
    ])
    const moc = mocDaQuaHomNay(lich, luc)
    const keTiep = lanNhacKeTiep(lich, luc)
    const [dsClients, dsStaff, dsRooms, dsTaiKhoanToi, dvkOnly] = await Promise.all([
      docHet(() => supabase.from('clients')
        .select('id, name, client_code, tax_code, assigned_to, room_id, is_active, status, is_hkd')),
      docHet(() => supabase.from('staff').select('id, full_name, room_id')),
      docHet(() => supabase.from('rooms').select('id, name, type')),
      docHet(() => supabase.from('tax_accounts').select('id, client_id').eq('portal', 'dvc')),
      docDvkOnly(supabase),      // công ty chỉ dùng Dịch vụ khác — không làm thuế
    ])
    let clients = dsClients.filter(c => c.is_active !== false && c.status !== 'inactive' && !dvkOnly.has(c.id))
    const phongCuaCty = mapPhongTuDanhSachNV(clients, dsStaff)
    // Phòng ngoài nghiệp vụ (Kinh doanh, HCNS, Pháp lý) không làm tờ khai.
    const phongBoQua = new Set(dsRooms.filter(r => laPhongNgoaiNghiepVu(r.type)).map(r => r.id))
    clients = clients.filter(c => !phongBoQua.has(phongCuaCty.get(c.id)))

    // KHÔNG NHẮC người không phụ trách chính công ty nào có tài khoản cổng (quản trị, kế toán nội bộ, Kinh doanh, HCNS,
    // Pháp lý — anh duyệt 17/12/2026): trang gửi lịch TẮT xuống tiện ích của người đó, dải nhắc không hiện.
    // Lịch chung của công ty không đổi.
    const coTaiKhoan = new Set(dsTaiKhoanToi.map(t => t.client_id))
    const khongNhac = !clients.some(c => c.assigned_to === caller.staffId && coTaiKhoan.has(c.id))
    const vo = { lich, chuaCaiSQL, capNhatLuc, quyenSuaLich: quyenSua, moc, keTiep, cuaSo: cuaSoTuDong(luc), khongNhac }
    if (nhe && khongNhac) return Response.json({ ...vo, moc: null, keTiep: null, soCanQuet: 0, soChuaQuetDotNay: 0 })

    // Phạm vi: xem đầu file.
    if (!laAdmin) {
      clients = clients.filter(c => c.assigned_to === caller.staffId
        || phongLamTruong.includes(phongCuaCty.get(c.id)))
    }

    // Đang xem ai: mặc định chính mình; quản lý chọn được nhân viên khác (hoặc 'tat-ca').
    // Quản lý không tự ôm công ty nào (thường là quản trị) thì mặc định xem tất cả.
    let nv = searchParams.get('nv')
      || (quanLy && !clients.some(c => c.assigned_to === caller.staffId) ? 'tat-ca' : caller.staffId)
    if (!quanLy) nv = caller.staffId
    const dsXem = nv === 'tat-ca' ? clients : clients.filter(c => c.assigned_to === nv)
    // Bảng theo dõi cần cả phạm vi; dải nhắc (nhe) chỉ cần công ty của chính người gọi.
    const dsTinh = nhe ? clients.filter(c => c.assigned_to === caller.staffId) : clients

    const ketQua = await danhGia(supabase, dsTinh, { homNay, lich, moc })

    if (nhe) {
      const can = dsTinh.filter(c => ketQua.get(c.id)?.canQuet)
      return Response.json({
        ...vo,
        soCanQuet: can.length,
        soChuaQuetDotNay: can.filter(c => !ketQua.get(c.id).daQuetDotNay).length,
      })
    }

    const tenNV = new Map(dsStaff.map(s => [s.id, s.full_name]))
    const tenPhong = new Map(dsRooms.map(r => [r.id, r.name]))
    const congTy = dsXem.map(c => {
      const k = ketQua.get(c.id)
      return {
        id: c.id, ten: c.name, maKH: c.client_code || null, mst: c.tax_code || null,
        laHKD: c.is_hkd === true,
        assignedTo: c.assigned_to || null, nhanVien: tenNV.get(c.assigned_to) || '(chưa giao)',
        roomId: phongCuaCty.get(c.id) || null,
        ...k,
      }
    }).filter(c => c.trangThaiTaiKhoan !== 'not_connected')
      .sort((a, b) => (b.canQuet - a.canQuet) || (b.uuTien - a.uuTien) || a.ten.localeCompare(b.ten, 'vi'))

    // Bảng theo dõi: ai đã chạy đợt này, ai chưa.
    let theoDoi = null
    if (quanLy) {
      const theoNV = new Map()
      for (const c of clients) {
        const k = ketQua.get(c.id)
        if (!c.assigned_to || k.trangThaiTaiKhoan === 'not_connected') continue
        if (!theoNV.has(c.assigned_to)) {
          const st = dsStaff.find(s => s.id === c.assigned_to)
          theoNV.set(c.assigned_to, {
            staffId: c.assigned_to, ten: tenNV.get(c.assigned_to) || '?',
            phong: tenPhong.get(st?.room_id) || '',
            soCty: 0, soCanQuet: 0, soChuaQuetDotNay: 0, soQuetHomNay: 0, soLoiHomNay: 0, soSaiMatKhau: 0,
            lanCuoi: null,
          })
        }
        const t = theoNV.get(c.assigned_to)
        t.soCty++
        if (k.trangThaiTaiKhoan === 'wrong_password') t.soSaiMatKhau++
        if (k.canQuet) t.soCanQuet++
        if (k.canQuet && !k.daQuetDotNay) t.soChuaQuetDotNay++
        if (k.quetHomNay) t.soQuetHomNay++
        if (k.loiHomNay) t.soLoiHomNay++
        if (k.lanCuoi?.luc && (!t.lanCuoi || k.lanCuoi.luc > t.lanCuoi)) t.lanCuoi = k.lanCuoi.luc
      }
      theoDoi = [...theoNV.values()].sort((a, b) => a.phong.localeCompare(b.phong, 'vi') || a.ten.localeCompare(b.ten, 'vi'))
    }

    return Response.json({ ...vo, nv, quanLy, congTy, theoDoi })
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 })
  }
}

// Chấm từng công ty: có cần quét không, vì sao, lần chạy gần nhất ra sao.
async function danhGia(supabase, clients, { homNay, lich, moc }) {
  const ra = new Map()
  if (!clients.length) return ra
  const idCty = clients.map(c => c.id)

  const tuHan = ngayCong(homNay, -30)
  const denHan = ngayCong(homNay, 3)
  const tuNop = ngayCong(homNay, -31) + 'T00:00:00+07:00'
  // Đủ xa để biết "lần thành công gần nhất" quá ngayCu ngày hay chưa; xa hơn coi như chưa bao giờ.
  const tuLuot = new Date(Date.now() - 62 * 864e5).toISOString()

  const [taiKhoan, nghiaVu, hoSo, luot, loaiTK] = await Promise.all([
    docTheoCty(idCty, () => supabase.from('tax_accounts').select('id, client_id, status').eq('portal', 'dvc')),
    docTheoCty(idCty, () => supabase.from('tax_obligations')
      .select('id, client_id, filing_type_id, period_code, due_date, state')
      .gte('due_date', tuHan).lte('due_date', denHan).in('state', ['not_filed', 'overdue'])),
    docTheoCty(idCty, () => supabase.from('tax_filings')
      .select('id, client_id, state, file_path').gte('submitted_at', tuNop)),
    docTheoCty(idCty, () => supabase.from('tax_sync_jobs')
      .select('id, client_id, started_at, finished_at, result').gte('started_at', tuLuot)),
    docHet(() => supabase.from('tax_filing_types').select('id, code')),
  ])

  // Nợ thuế (lib/noThueLich.js): đang nợ quá hạn → mỗi ngày; không nợ → sau mỗi hạn nộp. Bảng nợ
  // chưa tạo (chưa chạy sql/71) thì bỏ qua phần này, danh sách tờ khai vẫn chạy như cũ.
  let trangThaiNo = new Map()
  try { trangThaiNo = await docTrangThaiNo(supabase, idCty) } catch { /* chưa có bảng */ }

  const maLoai = new Map(loaiTK.map(t => [t.id, t.code]))
  const ttTK = new Map(taiKhoan.map(t => [t.client_id, t.status]))
  const nhom = (ds) => {
    const m = new Map()
    for (const x of ds) { if (!m.has(x.client_id)) m.set(x.client_id, []); m.get(x.client_id).push(x) }
    return m
  }
  const nvTheo = nhom(nghiaVu), hsTheo = nhom(hoSo), luotTheo = nhom(luot)
  const mocISO = moc ? moc.toISOString() : null

  for (const c of clients) {
    ra.set(c.id, chamCongTy({
      trangThaiTaiKhoan: ttTK.get(c.id) || 'not_connected',
      nghiaVuThieu: (nvTheo.get(c.id) || []).map(o => ({
        due_date: o.due_date, nhan: `${maLoai.get(o.filing_type_id) || '?'} ${nhanKy(o.period_code)}`,
      })),
      hoSo: hsTheo.get(c.id) || [],
      luot: (luotTheo.get(c.id) || []).filter(l => l.finished_at),
      no: trangThaiNo.get(c.id) || null,
      homNay, ngayCu: lich.ngayCu, mocISO,
    }))
  }
  return ra
}

export async function PUT(request) {
  const auth = await callerHasPermission('manage_tax_auto_sync')
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })

  const body = await request.json().catch(() => ({}))
  const l = chuanHoaLich(body.lich)
  if (l.batTat && !l.gio.length) {
    return Response.json({ error: 'Phải có ít nhất một khung giờ chạy hằng ngày (dạng 08:30)' }, { status: 400 })
  }
  const supabase = getAdmin()
  const { error } = await supabase.from('tax_auto_sync_settings').upsert({
    id: 1, enabled: l.batTat, times: l.gio, extra_times: l.gioThem, extra_days: l.ngayThem,
    skip_weekend: l.boCuoiTuan, stale_days: l.ngayCu,
    updated_by: auth.caller.staffId, updated_at: new Date().toISOString(),
  }, { onConflict: 'id' })
  if (error) {
    return Response.json({
      error: /tax_auto_sync_settings/.test(error.message)
        ? 'Chưa cài bảng lịch — chạy file sql/71_tokhai_no_thue_tu_dong.sql trong Supabase SQL Editor trước'
        : error.message,
    }, { status: 400 })
  }
  return Response.json({ ok: true, lich: l })
}

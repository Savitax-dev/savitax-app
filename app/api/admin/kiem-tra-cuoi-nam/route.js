// Kiểm tra dữ liệu cuối năm — bảng 20 mục QT.09 (sql/70, lib/kiemTraCuoiNam.js, spec docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md).
//
// GET  ?clientId=&nam=2026   → { bang, quyen: { sua, nghiemThu }, ngoaiDot }   (một công ty — tab trên thẻ công ty)
// GET  ?tongHop=1&nam=2026   → { congTy: [...] }                              (trang tổng hợp tiến độ)
// POST { viec: 'muc', clientId, nam, so, tt, ghiChu }   đánh trạng thái MỘT mục (không ghi đè cả bảng)
// POST { viec: 'nghiem-thu', clientId, nam }            TP nghiệm thu → khoá
// POST { viec: 'mo-lai', clientId, nam, lyDo }          TP / quản trị mở lại, bắt buộc lý do
//
// Phạm vi như mật khẩu khách / Báo cáo KH (lib/credentialScope.js): nhân viên phụ trách chính / phụ, trưởng phòng của phòng đó,
// quản trị. Nghiệm thu + mở lại: trưởng phòng ĐÚNG phòng của công ty (phòng suy từ nhân viên phụ trách) hoặc quản trị.
// Máy chủ kiểm lại trạng thái, ghi chú, điều kiện nghiệm thu — không tin số trình duyệt gửi; người ghi = người đăng nhập.
import { createClient } from '@supabase/supabase-js'
import { requireLogin } from '@/lib/serverAuth'
import { canAccessCredentials } from '@/lib/credentialScope'
import { phongCuaMotCongTy, mapPhongTuDanhSachNV } from '@/lib/clientRoom'
import { roomsWithRole } from '@/lib/roleUnion'
import { docDvkOnly, laDvkOnly } from '@/lib/dvkOnly'
import {
  SO_MUC, TRANG_THAI, namHopLe, chuanHoaMuc, coTheNghiemThu, lyDoNgoaiDot, themNhatKy,
} from '@/lib/kiemTraCuoiNam'

const BANG = 'kiem_tra_cuoi_nam'
const getAdmin = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const loiBang = e => /kiem_tra_cuoi_nam/.test(e?.message || '') && /(does not exist|schema cache)/i.test(e?.message || '')
const CHUA_SQL = 'Chưa có bảng kiem_tra_cuoi_nam — cần chạy sql/70_kiem_tra_cuoi_nam.sql trên Supabase'
const baoLoi = e => Response.json({ error: loiBang(e) ? CHUA_SQL : (e?.message || 'Lỗi máy chủ') }, { status: 500 })
const laQuanTri = c => (c.roles?.length ? c.roles : [c.role]).filter(Boolean).includes('admin')

// PostgREST cắt im lặng ở 1000 dòng; lật trang phải .order('id').
async function docHet(query) {
  let ra = [], tu = 0
  for (;;) {
    const { data, error } = await query().order('id').range(tu, tu + 999)
    if (error) throw error
    ra = ra.concat(data || [])
    if (!data || data.length < 1000) return ra
    tu += 1000
  }
}

// Tháng ngưng dịch vụ (sql/25) đọc riêng và nuốt lỗi — thiếu cột không làm hỏng cả truy vấn.
async function dsNgung(supabase, clientId) {
  try {
    let q = supabase.from('clients').select('id').not('service_end', 'is', null)
    if (clientId) q = q.eq('id', clientId)
    const { data, error } = await q
    return error ? new Set() : new Set((data || []).map(c => c.id))
  } catch (_) { return new Set() }
}

const gonBang = b => b ? {
  muc: b.muc || {},
  goiY: b.goi_y || null,
  nghiemThu: b.nghiem_thu_luc ? { ten: b.nghiem_thu_ten || '', luc: b.nghiem_thu_luc } : null,
  moLai: Array.isArray(b.mo_lai) ? b.mo_lai.map(m => ({ luc: m.luc, ten: m.ten, lyDo: m.lyDo })) : [],
  nhatKy: (Array.isArray(b.nhat_ky) ? b.nhat_ky : []).slice(-40).map(n => ({ luc: n.luc, ten: n.ten, viec: n.viec, so: n.so, tu: n.tu, den: n.den })),
  capNhat: b.updated_at,
} : null

async function quyenNghiemThu(supabase, caller, cty) {
  if (laQuanTri(caller)) return true
  const phongTruong = roomsWithRole(caller, ['leader'])
  if (!phongTruong.length) return false
  const phong = await phongCuaMotCongTy(supabase, cty)
  return !!phong && phongTruong.includes(phong)
}

export async function GET(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  const { searchParams } = new URL(request.url)
  const nam = Number(searchParams.get('nam'))
  if (!namHopLe(nam)) return Response.json({ error: 'Năm không hợp lệ' }, { status: 400 })
  const supabase = getAdmin()
  const caller = auth.caller
  try {
    if (searchParams.get('tongHop')) return await tongHopNam(supabase, caller, nam)

    const clientId = searchParams.get('clientId') || ''
    if (!clientId) return Response.json({ error: 'Thiếu công ty' }, { status: 400 })
    if (!(await canAccessCredentials(supabase, caller, clientId)))
      return Response.json({ error: 'Công ty ngoài phạm vi của anh/chị' }, { status: 403 })

    const [ctyR, bangR, dvk, ngung] = await Promise.all([
      supabase.from('clients').select('id, assigned_to, room_id, is_hkd, report_type, is_active, status').eq('id', clientId).maybeSingle(),
      supabase.from(BANG).select('*').eq('client_id', clientId).eq('nam', nam).maybeSingle(),
      laDvkOnly(supabase, clientId),
      dsNgung(supabase, clientId),
    ])
    if (ctyR.error) return baoLoi(ctyR.error)
    if (bangR.error) return baoLoi(bangR.error)
    const ngoaiDot = lyDoNgoaiDot(ctyR.data, { dvkOnly: dvk, ngung: ngung.has(clientId) })
    return Response.json({
      bang: gonBang(bangR.data),
      quyen: { sua: !ngoaiDot, nghiemThu: !ngoaiDot && await quyenNghiemThu(supabase, caller, ctyR.data) },
      ngoaiDot,
    })
  } catch (e) { return baoLoi(e) }
}

// Danh sách công ty thuộc đợt trong phạm vi người gọi + tiến độ 20 mục.
async function tongHopNam(supabase, caller, nam) {
  const quanTri = laQuanTri(caller)
  const phongTruong = roomsWithRole(caller, ['leader'])
  const [dsCty, dsPhong, dsNV, dsPhu, dvk, ngung, dsBang] = await Promise.all([
    docHet(() => supabase.from('clients').select('id, name, client_code, report_type, assigned_to, room_id, is_active, status, is_hkd')),
    docHet(() => supabase.from('rooms').select('id, name')),
    docHet(() => supabase.from('staff').select('id, full_name, room_id')),
    docHet(() => supabase.from('client_secondary_staff').select('id, client_id, staff_id').eq('staff_id', caller.staffId)),
    docDvkOnly(supabase),
    dsNgung(supabase),
    docHet(() => supabase.from(BANG).select('id, client_id, muc, nghiem_thu_ten, nghiem_thu_luc, updated_at').eq('nam', nam)),
  ])
  const phongCty = mapPhongTuDanhSachNV(dsCty, dsNV)
  const phu = new Set(dsPhu.map(r => r.client_id))
  const tenPhong = new Map(dsPhong.map(r => [r.id, r.name]))
  const tenNV = new Map(dsNV.map(s => [s.id, s.full_name]))
  const bangCua = new Map(dsBang.map(b => [b.client_id, b]))

  const congTy = dsCty
    .filter(c => !lyDoNgoaiDot(c, { dvkOnly: dvk.has(c.id), ngung: ngung.has(c.id) }))
    .filter(c => quanTri || c.assigned_to === caller.staffId || phu.has(c.id) || phongTruong.includes(phongCty.get(c.id)))
    .map(c => {
      const b = bangCua.get(c.id)
      const tt = [], ghiChu = {}
      for (let so = 1; so <= SO_MUC; so++) {
        const m = b?.muc?.[so]
        tt.push(Object.hasOwn(TRANG_THAI, m?.tt || '') ? m.tt : 'chua')
        if (m?.ghiChu) ghiChu[so] = m.ghiChu
      }
      return {
        id: c.id, ten: c.name, maKH: c.client_code || '',
        kyKhai: c.report_type === 'monthly' ? 'Tháng' : 'Quý',
        roomId: phongCty.get(c.id) || null, phong: tenPhong.get(phongCty.get(c.id)) || '(chưa xếp phòng)',
        nhanVien: tenNV.get(c.assigned_to) || '(chưa phân công)',
        tt, ghiChu,
        nghiemThu: b?.nghiem_thu_luc ? { ten: b.nghiem_thu_ten || '', luc: b.nghiem_thu_luc } : null,
        capNhat: b?.updated_at || null,
      }
    })
    .sort((a, b) => a.phong.localeCompare(b.phong, 'vi') || a.nhanVien.localeCompare(b.nhanVien, 'vi') || (a.ten || '').localeCompare(b.ten || '', 'vi'))
  return Response.json({ congTy, xemNhieuPhong: quanTri || phongTruong.length > 1 })
}

// Đọc – sửa – ghi có khoá phiên bản: hai người sửa hai mục cùng lúc thì người ghi sau đọc lại rồi ghi, không ai mất mục.
async function ghiCoKhoa(supabase, clientId, nam, sua) {
  for (let lan = 0; lan < 4; lan++) {
    let { data: b, error } = await supabase.from(BANG).select('*').eq('client_id', clientId).eq('nam', nam).maybeSingle()
    if (error) throw error
    if (!b) {
      const them = await supabase.from(BANG).insert({ client_id: clientId, nam }).select('*').maybeSingle()
      if (them.error) { if (them.error.code === '23505') continue; throw them.error }   // người khác vừa tạo → đọc lại
      b = them.data
    }
    const moi = sua(b)
    if (moi.loi) return moi
    const { data: kq, error: e2 } = await supabase.from(BANG)
      .update({ ...moi.ghi, phien_ban: b.phien_ban + 1, updated_at: new Date().toISOString() })
      .eq('id', b.id).eq('phien_ban', b.phien_ban).select('*')
    if (e2) throw e2
    if (kq?.length) return { bang: kq[0] }
  }
  return { loi: 'Có người vừa sửa bảng này cùng lúc — anh/chị bấm lại giúp', status: 409 }
}

export async function POST(request) {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  let body
  try { body = await request.json() } catch (_) { return Response.json({ error: 'Dữ liệu gửi lên không đọc được' }, { status: 400 }) }
  const clientId = String(body?.clientId || '')
  const nam = Number(body?.nam)
  const viec = String(body?.viec || '')
  if (!clientId || !namHopLe(nam)) return Response.json({ error: 'Thiếu công ty hoặc năm không hợp lệ' }, { status: 400 })

  const supabase = getAdmin()
  const caller = auth.caller
  try {
    if (!(await canAccessCredentials(supabase, caller, clientId)))
      return Response.json({ error: 'Công ty ngoài phạm vi của anh/chị' }, { status: 403 })
    const [ctyR, dvk, ngung, nvR] = await Promise.all([
      supabase.from('clients').select('id, assigned_to, room_id, is_hkd, report_type, is_active, status').eq('id', clientId).maybeSingle(),
      laDvkOnly(supabase, clientId),
      dsNgung(supabase, clientId),
      supabase.from('staff').select('full_name').eq('id', caller.staffId).maybeSingle(),
    ])
    if (ctyR.error) return baoLoi(ctyR.error)
    const ngoaiDot = lyDoNgoaiDot(ctyR.data, { dvkOnly: dvk, ngung: ngung.has(clientId) })
    if (ngoaiDot) return Response.json({ error: ngoaiDot + ' — không thuộc đợt kiểm tra cuối năm' }, { status: 400 })
    const ai = caller.staffId, ten = nvR.data?.full_name || '', luc = new Date().toISOString()

    let kq
    if (viec === 'muc') {
      const so = Number(body.so)
      const m = chuanHoaMuc(so, String(body.tt || ''), body.ghiChu)
      if (!m.ok) return Response.json({ error: m.loi }, { status: 400 })
      kq = await ghiCoKhoa(supabase, clientId, nam, b => {
        if (b.nghiem_thu_luc) return { loi: 'Bảng đã được nghiệm thu — trưởng phòng mở lại mới sửa được', status: 409 }
        const cu = b.muc?.[so]
        return { ghi: {
          muc: { ...(b.muc || {}), [so]: { tt: m.tt, ghiChu: m.ghiChu, ai, ten, luc } },
          nhat_ky: themNhatKy(b.nhat_ky, { luc, ai, ten, viec: 'muc', so, tu: cu?.tt || 'chua', den: m.tt }),
        } }
      })
    } else if (viec === 'nghiem-thu') {
      if (!(await quyenNghiemThu(supabase, caller, ctyR.data)))
        return Response.json({ error: 'Chỉ trưởng phòng của phòng phụ trách công ty hoặc quản trị được nghiệm thu' }, { status: 403 })
      kq = await ghiCoKhoa(supabase, clientId, nam, b => {
        if (b.nghiem_thu_luc) return { loi: 'Bảng đã được nghiệm thu rồi', status: 409 }
        const nt = coTheNghiemThu(b.muc)
        if (!nt.duoc) return { loi: 'Chưa nghiệm thu được — còn mục chưa Đạt / Không áp dụng: ' + nt.con.join(', '), status: 400 }
        return { ghi: {
          nghiem_thu_boi: ai, nghiem_thu_ten: ten, nghiem_thu_luc: luc,
          nhat_ky: themNhatKy(b.nhat_ky, { luc, ai, ten, viec: 'nghiem-thu' }),
        } }
      })
    } else if (viec === 'mo-lai') {
      if (!(await quyenNghiemThu(supabase, caller, ctyR.data)))
        return Response.json({ error: 'Chỉ trưởng phòng của phòng phụ trách công ty hoặc quản trị được mở lại' }, { status: 403 })
      const lyDo = String(body.lyDo || '').replace(/\s+/g, ' ').trim().slice(0, 300)
      if (!lyDo) return Response.json({ error: 'Mở lại phải ghi lý do' }, { status: 400 })
      kq = await ghiCoKhoa(supabase, clientId, nam, b => {
        if (!b.nghiem_thu_luc) return { loi: 'Bảng chưa nghiệm thu, không cần mở lại', status: 409 }
        return { ghi: {
          nghiem_thu_boi: null, nghiem_thu_ten: null, nghiem_thu_luc: null,
          mo_lai: [...(Array.isArray(b.mo_lai) ? b.mo_lai : []), { luc, ai, ten, lyDo, ntTen: b.nghiem_thu_ten, ntLuc: b.nghiem_thu_luc }],
          nhat_ky: themNhatKy(b.nhat_ky, { luc, ai, ten, viec: 'mo-lai', den: lyDo }),
        } }
      })
    } else return Response.json({ error: 'Thao tác không hợp lệ' }, { status: 400 })

    if (kq.loi) return Response.json({ error: kq.loi }, { status: kq.status || 400 })
    return Response.json({ bang: gonBang(kq.bang) })
  } catch (e) { return baoLoi(e) }
}

// Nợ thuế theo công ty — Phân hệ Tờ khai (từ 30/10/2026).
//
// GET /api/admin/tokhai/no-thue
//   Mỗi công ty trong phạm vi người xem kèm LẦN TRA THÀNH CÔNG GẦN NHẤT (bảng tax_debt_checks,
//   sql/71). Việc tra nằm ở cuối lượt đồng bộ tờ khai, qua tiện ích Chrome — xem lib/noThue.js.
//   Phạm vi = luật chung lib/phamViCongTy.js (anh chốt 17/12/2026, docs/spec/no-thue.md mục 2.4): nhân viên chỉ
//   công ty mình phụ trách chính / phụ, trưởng phòng thêm phòng mình LÀM TRƯỞNG, quản trị + vai trò xem mọi công ty
//   thấy hết. Đồng nghiệp cùng phòng KHÔNG xem của nhau. Bỏ công ty chỉ Dịch vụ khác, phòng ngoài nghiệp vụ.
import { createClient } from '@supabase/supabase-js'
import { requireLogin } from '@/lib/serverAuth'
import { locCongTyDuocXem } from '@/lib/phamViCongTy'
import { docDvkOnly } from '@/lib/dvkOnly'
import { laPhongNgoaiNghiepVu } from '@/lib/loaiPhong'
import { mapPhongTuDanhSachNV } from '@/lib/clientRoom'
import { docTrangThaiNo } from '@/lib/noThueDuLieu'
import { apDungGiaHan, apCanTru, truMucI, conNoKhoan, conNoThat, choHachToan, hanBaoNop, ngayVNCua } from '@/lib/noThueLich'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

async function docHet(query) {
  let ra = [], tu = 0
  for (;;) {
    // .order('id') làm khoá phụ để lật trang ổn định — không sắp thì trang sau lặp / sót dòng.
    const { data, error } = await query().order('id').range(tu, tu + 999)
    if (error) throw new Error(error.message)
    ra = ra.concat(data)
    if (data.length < 1000) return ra
    tu += 1000
  }
}

export async function GET() {
  const auth = await requireLogin()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })

  const supabase = getAdmin()
  const caller = auth.caller
  const homNayISO = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)

  try {
    const [dsClients, dsRooms, dsStaff, dsTaiKhoan, dvkOnly] = await Promise.all([
      docHet(() => supabase.from('clients').select('id, name, client_code, tax_code, assigned_to, room_id, is_active, status, uses_hcns')),
      docHet(() => supabase.from('rooms').select('id, name, type')),
      docHet(() => supabase.from('staff').select('id, full_name, room_id')),
      docHet(() => supabase.from('tax_accounts').select('client_id, status').eq('portal', 'dvc')),
      docDvkOnly(supabase),
    ])

    let clients = dsClients.filter(c => c.is_active !== false && c.status !== 'inactive' && !dvkOnly.has(c.id))
    // Phòng của công ty suy từ NHÂN VIÊN PHỤ TRÁCH — clients.room_id gần như luôn trống.
    const phongCuaCty = mapPhongTuDanhSachNV(clients, dsStaff)
    const phongBoQua = new Set(dsRooms.filter(r => laPhongNgoaiNghiepVu(r.type)).map(r => r.id))
    clients = clients.filter(c => !phongBoQua.has(phongCuaCty.get(c.id)))
    // Nhóm HCNS (view_hcns) theo luật chung thấy công ty có HCNS — nợ thuế là việc của kế toán phụ trách nên BỎ nhánh
    // đó (boHcns): chỉ giữ công ty người gọi phụ trách chính / phụ, phòng mình làm trưởng, hoặc vai trò xem mọi công ty.
    clients = await locCongTyDuocXem(supabase, caller, clients, dsStaff, { boHcns: true })

    // Bảng chưa tạo (chưa chạy sql/71) → báo rõ, đừng để trang trắng.
    // Tình trạng, lịch sử, có cần tra không — tính một chỗ ở lib/noThueDuLieu.js (quy tắc: noThueLich).
    let trangThai
    try {
      trangThai = await docTrangThaiNo(supabase, clients.map(c => c.id), { kemMuc: true })
    } catch (e) {
      if (/tax_debt_checks/.test(e.message)) {
        return Response.json({ error: 'Chưa tạo bảng nợ thuế — cần chạy sql/71_tokhai_no_thue_tu_dong.sql trong Supabase.' }, { status: 400 })
      }
      throw e
    }

    const tenPhong = new Map(dsRooms.map(r => [r.id, r.name]))
    const tenNV = new Map(dsStaff.map(s => [s.id, s.full_name]))
    const ttTaiKhoan = new Map(dsTaiKhoan.map(t => [t.client_id, t.status]))

    const congTy = clients.map(c => {
      const no = trangThai.get(c.id)
      const t = no?.lanOk
      const m = no?.lanCuoi
      const tk = ttTaiKhoan.get(c.id) || null
      // Mục I theo tiểu mục, đã trừ phần không còn là nợ (đã nộp NH, bù nộp thừa, báo đã nộp) — lib/noThueLich.js.
      const daNop = no?.daNop || []
      const khoanA = apCanTru(t?.muc2, homNayISO, daNop)
      const { theoLoai, tong: conThat } = truMucI(t?.muc1, khoanA)
      const tongCong = Number(t?.tong_con_phai_nop || 0)
      return {
        id: c.id,
        ten: c.name,
        maKH: c.client_code || null,
        mst: c.tax_code || null,
        roomId: phongCuaCty.get(c.id) || null,
        phong: tenPhong.get(phongCuaCty.get(c.id)) || '(chưa xếp phòng)',
        assignedTo: c.assigned_to || null,
        nhanVien: tenNV.get(c.assigned_to) || '(chưa giao)',
        // Chạy được lượt tra nợ khi tài khoản cổng còn dùng được — sai mật khẩu thì thử lại là khoá
        // tài khoản của khách.
        chayDuoc: (tk === 'active' || tk === 'portal_error') && !no?.khongHoTro,
        khongHoTro: !!no?.khongHoTro,
        trangThaiTaiKhoan: tk || 'not_connected',
        traLuc: t?.checked_at || null,
        // Lần tra gần nhất HỎNG (sau lần thành công) thì báo lý do cho người xem biết vì sao số cũ.
        loiGanNhat: m && !m.ok && (!t || m.checked_at > t.checked_at) ? String(m.error_detail || '').split(' [HTTP')[0] : null,
        tinhTrang: no?.tinhTrang?.loai || 'chua_tra',
        hanGanNhat: no?.tinhTrang?.hanGanNhat || null,
        canTra: !!no?.canTra,
        lyDoTra: no?.lyDo || null,
        giaiQuyet: no?.giaiQuyet || null,
        // Còn phải nộp THẬT = số cổng ghi − phần đã nộp NH − phần bù nộp thừa − phần báo đã nộp.
        tongConPhaiNop: conThat,
        tongConPhaiNopCong: tongCong,
        tongChoHachToan: no?.tinhTrang?.tongChoHachToan || 0,
        tongChoBuTru: no?.tinhTrang?.tongChoBuTru || 0,
        tongBaoNop: no?.tinhTrang?.tongBaoNop || 0,
        tongNopThua: Number(t?.tong_nop_thua || 0),
        // Quá hạn TÍNH LẠI theo hôm nay — khoản chưa tới hạn lúc tra có thể đã quá hạn từ đó tới giờ.
        tongQuaHan: no?.tinhTrang?.tongQuaHan || 0,
        coGiaHan: !!t?.co_gia_han || (no?.giaHan || []).length > 0,
        // Mục I: chỉ giữ tiểu mục có số (còn nợ hoặc nộp thừa) cho gọn.
        theoLoai: theoLoai.filter(r => r.conPhaiNop > 0 || r.nopThua > 0 || r.choHachToan > 0 || r.choBuTru > 0 || r.baoNop > 0),
        // Mục II phần A: các khoản còn phải nộp, gắn dấu gia hạn (nếu có), quá hạn theo HẠN HIỆU LỰC
        // giờ VN — cùng cách tính với lib/noThueLich.js.
        khoan: apDungGiaHan(khoanA, no?.giaHan || []).map(r => {
          const dau = daNop.find(d => d.id === r.baoNopId)
          return {
            ...r, conNo: conNoKhoan(r), conThat: conNoThat(r), choHachToan: choHachToan(r),
            quaHan: !r.giaHan && conNoThat(r) > 0 && !!r.hanHieuLuc && r.hanHieuLuc < homNayISO,
            baoNop: dau ? { id: dau.id, ngayNop: dau.ngay_nop, hieuLucDen: hanBaoNop(dau.ngay_nop), ghiChu: dau.ghi_chu, nguoi: tenNV.get(dau.created_by) || '' } : null,
          }
        }),
        // Dấu gia hạn chưa gỡ — kể cả dấu theo kỳ chưa khớp khoản nào (khoản chưa hiện trên cổng).
        giaHan: (no?.giaHan || []).map(g => ({
          id: g.id, idKhoan: g.id_khoan, kyThue: g.ky_thue, nhomThue: g.nhom_thue, hanMoi: g.han_moi,
          ghiChu: g.ghi_chu, nguoi: tenNV.get(g.created_by) || '', luc: g.created_at,
        })),
        // Lịch sử các lần tra thành công (cũ → mới) — thấy nợ giảm dần và ngày hết nợ.
        lichSu: (no?.lichSu || []).map(r => ({
          luc: r.checked_at, conPhaiNop: truMucI(r.muc1, apCanTru(r.muc2, ngayVNCua(r.checked_at), daNop)).tong, quaHan: Number(r.tong_qua_han || 0),
        })),
      }
    })

    return Response.json({ homNay: homNayISO, congTy })
  } catch (e) {
    return Response.json({ error: e.message }, { status: 400 })
  }
}

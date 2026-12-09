-- Phân hệ Pháp lý — LOẠI HÌNH của người là TỔ CHỨC (chủ sở hữu / thành viên / cổ đông là tổ chức). Phòng pháp lý chốt 07/12/2026: thêm ô
-- này thay cho việc app đoán theo tên ("… cổ phần …") — dùng chọn mẫu văn bản cử người đại diện (tổ chức là công ty cổ phần → VB_CU_DD_CP).
-- Mã: cp · tnhh1 · tnhh2 · hop_danh · dntn · htx · nuoc_ngoai · khac (nhãn ở lib/phaply/phapNhan.js LOAI_HINH_TO_CHUC). Trống = chưa chọn.
-- Chạy lại an toàn. Bảng legal_people giữ nguyên RLS bật KHÔNG policy (chỉ service_role).
alter table legal_people add column if not exists loai_hinh_tc text;

-- CHỦ SỞ HỮU HƯỞNG LỢI GIÁN TIẾP (phòng pháp lý 10/12/2026: công ty con của công ty mẹ → CSHHL là CÁ NHÂN sở hữu công ty mẹ). Vai trò mới
-- 'chu_so_huu_gian_tiep' trên legal_entity_people: cá nhân + cua_person_id (tổ chức góp vốn mà người này sở hữu) + ty_le_tai_tc (% người này
-- sở hữu TẠI tổ chức đó). App tự tính tỷ lệ gián tiếp = tỷ lệ của tổ chức tại công ty × ty_le_tai_tc (lib/phaply/word/duLieu.js huongLoi).
alter table legal_entity_people drop constraint if exists legal_entity_people_vai_tro_check;
alter table legal_entity_people add constraint legal_entity_people_vai_tro_check check (vai_tro in
  ('dai_dien','giam_doc','chu_so_huu','thanh_vien','co_dong','ke_toan','thu_ky','dai_dien_uy_quyen','nguoi_dung_dau','thanh_vien_ho',
   'chu_so_huu_gian_tiep'));
alter table legal_entity_people add column if not exists ty_le_tai_tc numeric;   -- % sở hữu tại tổ chức (chu_so_huu_gian_tiep)

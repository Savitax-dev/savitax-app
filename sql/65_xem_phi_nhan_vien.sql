-- Mở quyền xem phí + phí đề xuất (màn Tăng trưởng & phí, Soát xét báo cáo) cho vai trò NHÂN VIÊN.
--
-- Anh chốt 30/11/2026 ("mở quyền báo phí cho nhân viên để điều chỉnh phí cho kh") — thay quyết định 25/10/2026 (chỉ trưởng
-- phòng và quản trị, sql/40). Máy chủ vẫn lọc phạm vi TRƯỚC khi xét quyền (app/api/admin/phantich/phi): nhân viên chỉ thấy phí
-- của công ty mình phụ trách chính / phụ. Chỉ XEM và IN bản gửi khách — không đổi phí đang thu của công ty.
-- Đã ghi thẳng vào Supabase ngày 30/11/2026; file này để lưu vết / dựng lại. Chạy lại nhiều lần vẫn an toàn.
-- Thu hồi: bỏ tick ở Vai trò & phân quyền → Nhân viên, hoặc:
--   delete from role_permissions where role_id = 'staff' and permission_key = 'xem_phi_de_xuat';

insert into role_permissions (role_id, permission_key) values
  ('staff', 'xem_phi_de_xuat')
on conflict do nothing;

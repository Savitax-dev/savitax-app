-- Quyền BAN ISO cho bảng 20 mục kiểm tra dữ liệu cuối năm (anh duyệt 18/12/2026 — docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md mục 9.4).
--
-- Người có quyền này: xem bảng 20 mục + trang tiến độ của MỌI công ty trong đợt, tự trỏ thư mục từng công ty trên máy mình để ĐỌC ĐỐI
-- CHỨNG (app ghi lại một dòng "khớp / lệch mục nào"). KHÔNG đổi trạng thái, không ghi chú, không nghiệm thu; không thấy phí, công nợ,
-- mật khẩu cổng. Cố ý KHÔNG gán vai trò nào — anh tick cho từng vai trò / người ở trang Vai trò & phân quyền. Quản trị luôn có.
--
-- Chỉ thêm MỘT dòng vào bảng permissions (không bảng / cột mới). Chạy lại nhiều lần vẫn an toàn.
insert into permissions (key, label, group_name) values
  ('kiem_tra_iso', 'Ban ISO: xem + đọc đối chứng bảng 20 mục kiểm tra cuối năm của mọi công ty (chỉ xem)', 'Quy trình ISO')
on conflict (key) do nothing;

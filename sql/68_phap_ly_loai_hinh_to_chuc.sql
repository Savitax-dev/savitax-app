-- Phân hệ Pháp lý — LOẠI HÌNH của người là TỔ CHỨC (chủ sở hữu / thành viên / cổ đông là tổ chức). Phòng pháp lý chốt 07/12/2026: thêm ô
-- này thay cho việc app đoán theo tên ("… cổ phần …") — dùng chọn mẫu văn bản cử người đại diện (tổ chức là công ty cổ phần → VB_CU_DD_CP).
-- Mã: cp · tnhh1 · tnhh2 · hop_danh · dntn · htx · nuoc_ngoai · khac (nhãn ở lib/phaply/phapNhan.js LOAI_HINH_TO_CHUC). Trống = chưa chọn.
-- Chạy lại an toàn. Bảng legal_people giữ nguyên RLS bật KHÔNG policy (chỉ service_role).
alter table legal_people add column if not exists loai_hinh_tc text;

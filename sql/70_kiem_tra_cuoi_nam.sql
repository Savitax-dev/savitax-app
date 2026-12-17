-- Kiểm tra dữ liệu cuối năm trước BCTC — bảng 20 mục của QT.09 mục 3.2 (thay sheet "Check các báo cáo trên phần mềm" của SVT.MB14).
--
-- Anh chốt 14/12/2026 (docs/spec/kiem-tra-du-lieu-cuoi-nam-qt09.md): thống nhất về app, bỏ MB14; chưa nghiệm thu thì chỉ CẢNH BÁO
-- ở việc Gửi / Nộp BCTC năm; lưu số đếm cảnh báo của Soát xét năm để đối chiếu, truy xuất; loại hộ kinh doanh, công ty chỉ dùng
-- Dịch vụ khác, công ty đã ngưng dịch vụ.
--
-- Mỗi (công ty, năm tài chính) MỘT dòng:
--   muc       : { "1": { tt, ghiChu, ai, ten, luc }, … "20": … } — tt: chua | dang_xl | dat | khong_dat | kad (lib/kiemTraCuoiNam.js)
--   goi_y     : số đếm cảnh báo Soát xét năm theo từng mục (KHÔNG lưu nội dung file của khách) — { luc, ai, ten, muc: { "3": { canhBao, lech } } }
--   nghiem_thu_boi / _ten / _luc : trưởng phòng nghiệm thu → KHOÁ bảng
--   mo_lai    : [{ luc, ai, ten, lyDo, ntTen, ntLuc }] — mỗi lần mở lại sau nghiệm thu (bắt buộc lý do)
--   nhat_ky   : 200 thao tác gần nhất [{ luc, ai, ten, viec, so, tu, den }]
--   phien_ban : tăng 1 mỗi lần ghi — hai người sửa cùng lúc thì người ghi sau phải đọc lại (không ghi đè mất mục của nhau)
--
-- RLS bật, KHÔNG tạo policy, không cấp quyền cho anon / authenticated (luật 07/12/2026, sql/67): chỉ API (service role) đọc / ghi,
-- có kiểm phạm vi công ty. Chạy: dán vào SQL Editor của Supabase. Chạy lại nhiều lần vẫn an toàn.

create table if not exists kiem_tra_cuoi_nam (
  id uuid not null default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  nam integer not null check (nam between 2024 and 2100),
  muc jsonb not null default '{}'::jsonb,
  goi_y jsonb,
  nghiem_thu_boi uuid references staff(id),
  nghiem_thu_ten text,
  nghiem_thu_luc timestamptz,
  mo_lai jsonb not null default '[]'::jsonb,
  nhat_ky jsonb not null default '[]'::jsonb,
  phien_ban integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id)
);

create unique index if not exists kiem_tra_cuoi_nam_cty_nam_idx on kiem_tra_cuoi_nam (client_id, nam);
create index if not exists kiem_tra_cuoi_nam_nam_idx on kiem_tra_cuoi_nam (nam);

alter table kiem_tra_cuoi_nam enable row level security;
revoke all on table kiem_tra_cuoi_nam from anon, authenticated;

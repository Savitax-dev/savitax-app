-- Lương CTV — ô tick "Không giữ 20%" cho từng người (anh duyệt 10/12/2026, spec docs/spec/luong-ctv-khong-giu-lai.md).
-- Tick = không giữ 20% hoa hồng VÀ không giữ 20% thưởng dịch vụ khác. Mặc định false = giữ 20% như cũ.
-- Đọc / ghi qua route api/admin/luong/ctv (service role) — KHÔNG grant cho anon / authenticated.
-- Chạy lại nhiều lần vẫn an toàn.
alter table staff add column if not exists khong_giu_lai_ctv boolean not null default false;

-- Tick sẵn 6 CTV cũ phòng Dakshin (anh chốt 10/12/2026: CTV cũ từ đầu đã không giữ lại).
-- Vẫn GIỮ 20%: Bùi Thị Thu Hằng, Hoàng Minh Huyền, Nguyễn Thị Lan.
update staff set khong_giu_lai_ctv = true where id in (
  'f7f33c59-60ce-4527-a811-b9ed367feb68',  -- Huỳnh Thị Mỹ Trang
  'a956b20c-b1f5-4046-a0ee-ca46a57045fa',  -- Lê Thị Hồng
  '35d1279a-a3f9-4d24-99c3-f85e8396ad35',  -- Nguyễn Thị Huệ
  'c5a9c945-cb55-43f1-8f4c-af292560fd8e',  -- Nguyễn Thị Hương
  '92e6f2e2-df2e-417a-aee2-6aa593c0e7e6',  -- Phùng Thanh Thúy
  'eb1d582d-c986-479d-b9c8-378a7a6f0c6c'   -- Trương Thị Thu Hiền
);

select full_name, khong_giu_lai_ctv from staff where khong_giu_lai_ctv order by full_name;

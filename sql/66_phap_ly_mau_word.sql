-- Phân hệ Pháp lý — MẪU WORD SỬA TRÊN APP (anh duyệt 03/12/2026): nhân viên sửa / thêm mẫu thành BẢN NHÁP, TRƯỞNG PHÒNG duyệt
-- mới áp dụng; giữ lịch sử từng phiên bản, quay lại bản cũ. Mẫu gốc nằm trong mã nguồn (lib/phaply/word/nguon/<MÃ>.txt) — bảng này
-- chỉ giữ bản SỬA: mã nào có bản 'ap_dung' thì xuất Word dùng bản đó, không có thì dùng bản trong mã nguồn.
-- Trường tự khai báo: ô thông tin thủ tục thêm trên app (cùng khuôn lib/phaply/thongTin.js), tự hiện ở tab "Thông tin thủ tục".
-- RLS bật KHÔNG policy (chỉ service_role) như mọi bảng legal_*. Chạy lại an toàn.

create table if not exists legal_word_templates (
  id          uuid primary key default gen_random_uuid(),
  ma          text not null,                       -- mã mẫu (MAU2, GT_UQ_SO… hoặc mẫu mới MOI_…)
  ban         int  not null default 0,             -- số phiên bản ÁP DỤNG (nháp = 0 tới khi duyệt)
  trang_thai  text not null check (trang_thai in ('nhap', 'ap_dung', 'cu')),
  nguon       text not null,                       -- văn bản nguồn (cú pháp lib/phaply/word/khung.js)
  ten         text,                                -- tên hiển thị (mẫu mới; mẫu có sẵn lấy từ danh mục)
  danh_muc    jsonb,                               -- MẪU MỚI: { thuTuc[], dot, loaiHinh[], donVi[]?, nguoiKy{}, thuTu, khi? } — mẫu có sẵn để trống
  ghi_chu     text,                                -- lý do sửa
  kiem        jsonb,                               -- kết quả kiểm lúc duyệt (thẻ lạ, ngắt trang từng bộ dữ liệu mẫu)
  created_by  uuid references staff(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  duyet_boi   uuid references staff(id),
  duyet_luc   timestamptz
);
-- mỗi mã: tối đa MỘT bản áp dụng và MỘT bản nháp
create unique index if not exists legal_word_templates_ap_dung on legal_word_templates (ma) where trang_thai = 'ap_dung';
create unique index if not exists legal_word_templates_nhap on legal_word_templates (ma) where trang_thai = 'nhap';
create index if not exists legal_word_templates_ma on legal_word_templates (ma, ban);
alter table legal_word_templates enable row level security;

create table if not exists legal_custom_fields (
  id          uuid primary key default gen_random_uuid(),
  bien_the    text not null,                       -- biến thể thủ tục (tlm, tlm_hkd, giai_the… — lib/phaply/boHoSo.js bienThe)
  k           text not null,                       -- khoá ô → thẻ {tt_<k>} (chỉ a-z 0-9 _)
  nhan        text not null,
  kieu        text not null check (kieu in ('chu', 'dai', 'ngay', 'so', 'chon', 'co')),
  chon        jsonb,                               -- kiểu chọn: [[giá trị, nhãn], …]
  bat_buoc    boolean not null default false,
  goi_y       text,
  thu_tu      int not null default 0,
  is_active   boolean not null default true,
  created_by  uuid references staff(id),
  created_at  timestamptz not null default now(),
  unique (bien_the, k)
);
alter table legal_custom_fields enable row level security;

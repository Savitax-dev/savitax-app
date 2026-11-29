// Lỗi đọc file → câu dễ hiểu. NotFoundError khi file VẪN nằm đó = đường dẫn đầy đủ dài quá 260 ký tự: Chrome trên
// Windows không mở được (GIA THÀNH TÀI 29/11/2026: 4 bảng kê "Bang_ke_hoa_don_chung_tu_hang_hoa_dich_vu_…_mau_quan_tri.xlsx"
// dài 262–263 ký tự, Python / Explorer vẫn mở được). App chỉ biết đường dẫn TỪ thư mục đã trỏ, không biết phần G:\… phía trước.
export const DAI_DUONG_DAN = 'Chrome không mở được file — thường do ĐƯỜNG DẪN ĐẦY ĐỦ dài quá 260 ký tự (giới hạn của Windows). Đổi tên file ngắn lại (vd BK_MUA_VAO_Q1.2026.xlsx) hoặc rút gọn tên thư mục, rồi bấm "Tải lại thư mục".'
export const chuLoiDoc = e => (e?.name === 'NotFoundError' ? DAI_DUONG_DAN : e?.message || String(e))

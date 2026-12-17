// Hiện lần nhắc tự đồng bộ kế tiếp — để nhân viên tự kiểm tiện ích đã nhận lịch chưa.
chrome.storage.local.get(['keTiep', 'lich']).then(({ keTiep, lich }) => {
  const o = document.getElementById('nhac')
  if (!lich) return
  if (lich.batTat === false) { o.textContent = 'Lịch tự đồng bộ đang TẮT.'; return }
  if (!keTiep) return
  const d = new Date(keTiep)
  o.innerHTML = '⏰ Lần nhắc đồng bộ kế tiếp: <b></b>'
  o.querySelector('b').textContent = d.toLocaleString('vi-VN', {
    weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  })
})

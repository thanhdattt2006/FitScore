const DEFAULT_CV = `
Ứng viên: Võ Cao Thành Đạt - Backend Developer.
Skills: Java, Spring Boot, MySQL, Redis, WebRTC, Docker, PHP (CodeIgniter 3, Laravel).
Kinh nghiệm: Software Engineer Intern tại GSS (dự án JOTNW/TRACER y tế Nhật Bản - xử lý hơn 15+ bug dữ liệu production, CSV data ingestion, logic phân quyền).
Dự án: mitmit (Spring Boot, Redis, WebRTC live matching), Vietnote (Laravel, Docker, MySQL).
Ngoại ngữ: Tiếng Anh giao tiếp lưu loát thực chiến (dẫn hơn 300 tour du lịch quốc tế).
`;

document.addEventListener('DOMContentLoaded', () => {
  const cvInput = document.getElementById('cvInput');
  const saveBtn = document.getElementById('saveBtn');
  const statusMessage = document.getElementById('statusMessage');

  // Load saved CV or default
  chrome.storage.local.get(['userCV'], (result) => {
    cvInput.value = result.userCV || DEFAULT_CV.trim();
  });

  saveBtn.addEventListener('click', () => {
    const cvText = cvInput.value.trim();

    chrome.storage.local.set({ userCV: cvText }, () => {
      statusMessage.textContent = 'Đã lưu CV thành công!';
      statusMessage.className = 'success';
      statusMessage.style.display = 'block';

      setTimeout(() => {
        statusMessage.style.display = 'none';
      }, 3000);
    });
  });
});

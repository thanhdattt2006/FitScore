import { storage } from '../../utils/storage.js';

const DEFAULT_CV = `
Ứng viên: Võ Cao Thành Đạt - Backend Developer.
Skills: Java, Spring Boot, MySQL, Redis, WebRTC, Docker, PHP (CodeIgniter 3, Laravel).
Kinh nghiệm: Software Engineer Intern tại GSS (dự án JOTNW/TRACER y tế Nhật Bản - xử lý hơn 15+ bug dữ liệu production, CSV data ingestion, logic phân quyền).
Dự án: mitmit (Spring Boot, Redis, WebRTC live matching), Vietnote (Laravel, Docker, MySQL).
Ngoại ngữ: Tiếng Anh giao tiếp lưu loát thực chiến (dẫn hơn 300 tour du lịch quốc tế).
`;

document.addEventListener('DOMContentLoaded', async () => {
  const cvInput = document.getElementById('cvInput');
  const saveBtn = document.getElementById('saveBtn');
  const statusMessage = document.getElementById('statusMessage');

  // Load saved CV or default
  const savedCV = await storage.get('userCV');
  cvInput.value = savedCV || DEFAULT_CV.trim();

  saveBtn.addEventListener('click', async () => {
    const cvText = cvInput.value.trim();

    await storage.set('userCV', cvText);
    
    statusMessage.textContent = 'Đã lưu CV thành công!';
    statusMessage.className = 'success';
    statusMessage.style.display = 'block';

    setTimeout(() => {
      statusMessage.style.display = 'none';
    }, 3000);
  });
});

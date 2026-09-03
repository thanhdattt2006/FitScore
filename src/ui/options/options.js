import { storage } from '../../utils/storage.js';
import { cleanAndStructureCV } from '../../api/gemini.js';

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
  const pdfInput = document.getElementById('pdfInput');
  const pdfStatus = document.getElementById('pdfStatus');

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = '../../assets/pdf.worker.min.js';
  }

  if (pdfInput) {
    pdfInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;

      if (file.type !== 'application/pdf') {
        pdfStatus.textContent = '❌ Lỗi: Chỉ chấp nhận file PDF.';
        pdfStatus.style.color = 'red';
        pdfInput.value = '';
        return;
      }

      pdfStatus.textContent = '⏳ Đang quét PDF...';
      pdfStatus.style.color = '#4F46E5';

      try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let fullText = '';
        
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          const pageText = content.items.map(item => item.str).join(' ');
          fullText += pageText + '\n\n';
        }

        pdfStatus.textContent = '⏳ Đang dùng AI dọn dẹp và chuẩn hóa định dạng CV...';
        
        const apiKey = localStorage.getItem('geminiApiKey');
        const modelName = localStorage.getItem('selectedModel') || 'gemini-3.5-flash';

        if (!apiKey) {
            cvInput.value = fullText.trim();
            pdfStatus.textContent = '⚠️ Đã quét xong thô. Không tìm thấy API Key để dọn dẹp AI. Vui lòng nhập Key ở Popup.';
            pdfStatus.style.color = 'orange';
            return;
        }

        // Dọn dẹp bằng Gemini AI
        const cleanedJsonText = await cleanAndStructureCV(apiKey, fullText.trim(), modelName);
        
        // Format JSON để hiển thị đẹp trên textarea
        try {
          const parsed = JSON.parse(cleanedJsonText);
          cvInput.value = JSON.stringify(parsed, null, 2);
        } catch (e) {
          // Đề phòng AI trả về lỗi không parse được JSON
          cvInput.value = cleanedJsonText;

        }

        pdfStatus.textContent = '✅ AI đã chuẩn hóa thành JSON thành công! Bạn có thể xem và chỉnh sửa trước khi Lưu.';
        pdfStatus.style.color = 'green';
      } catch (err) {
        console.error(err);
        pdfStatus.textContent = '❌ Lỗi đọc file. Vui lòng thử file PDF khác.';
        pdfStatus.style.color = 'red';
      }
    });
  }

  // Load saved CV or default
  const savedCV = await storage.get('userCV');
  cvInput.value = savedCV || DEFAULT_CV.trim();

  saveBtn.addEventListener('click', async () => {
    const cvText = cvInput.value.trim();

    await storage.set('userCV', cvText);
    
    statusMessage.textContent = 'Đã lưu CV thành công!';
    statusMessage.className = 'success';
    statusMessage.classList.remove('hidden');

    setTimeout(() => {
      statusMessage.classList.add('hidden');
    }, 3000);
  });
});

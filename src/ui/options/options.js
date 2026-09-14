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
        
        const storageData = await chrome.storage.local.get(['geminiApiKey', 'selectedModel']);
        const apiKey = storageData.geminiApiKey || localStorage.getItem('geminiApiKey');
        const modelName = storageData.selectedModel || localStorage.getItem('selectedModel') || 'gemini-2.5-flash';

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
          const cleanText = cleanedJsonText.replace(/^```json\s*|\s*```$/g, '').trim();
          const parsed = JSON.parse(cleanText);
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

  const toggleFormatBtn = document.getElementById('toggleFormatBtn');

  function jsonToText(jsonStr) {
    try {
      const obj = JSON.parse(jsonStr);
      
      // Unwrap if it was previously converted from TEXT to JSON
      if (obj.cv_content) return obj.cv_content;

      let text = '';
      if (obj.personal_info) {
        text += `Tên: ${obj.personal_info.name || ''}\n`;
        text += `Vị trí: ${obj.personal_info.title || ''}\n`;
        text += `Liên hệ: ${obj.personal_info.contact || ''}\n\n`;
      }
      if (obj.summary) text += `Tóm tắt:\n${obj.summary}\n\n`;
      if (obj.skills) {
        text += `Kỹ năng:\n- Ngôn ngữ: ${obj.skills.languages || ''}\n- Framework: ${obj.skills.frameworks || ''}\n- Database: ${obj.skills.databases || ''}\n- Tool: ${obj.skills.tools || ''}\n\n`;
      }
      if (obj.experience && Array.isArray(obj.experience)) {
        text += `Kinh nghiệm:\n`;
        obj.experience.forEach(exp => {
           text += `- ${exp.role} tại ${exp.company} (${exp.duration})\n  Chi tiết: ${exp.details}\n`;
        });
        text += '\n';
      }
      if (obj.projects && Array.isArray(obj.projects)) {
        text += `Dự án:\n`;
        obj.projects.forEach(p => {
           text += `- ${p.name} (${p.duration})\n  Công nghệ: ${p.technologies}\n  Chi tiết: ${p.details}\n`;
        });
        text += '\n';
      }
      if (obj.education && Array.isArray(obj.education)) {
         text += `Học vấn:\n`;
         obj.education.forEach(e => {
            if (typeof e === 'string') {
               text += `- ${e}\n`;
            } else {
               const parts = Object.values(e).filter(v => v).join(' - ');
               text += `- ${parts}\n`;
            }
         });
      }
      return text.trim() || jsonStr;
    } catch(e) {
      return jsonStr;
    }
  }

  if (toggleFormatBtn) {
    const initialVal = cvInput.value.trim();
    let isInitiallyJson = false;
    if (initialVal) {
      try {
        JSON.parse(initialVal);
        isInitiallyJson = true;
      } catch(e) {}
    }
    toggleFormatBtn.textContent = isInitiallyJson ? 'Đổi sang TEXT' : 'Đổi sang JSON';

    toggleFormatBtn.addEventListener('click', () => {
      const currentVal = cvInput.value.trim();
      if (!currentVal) return;
      
      let isJson = false;
      try {
        JSON.parse(currentVal);
        isJson = true;
      } catch(e) {}

      if (isJson) {
        cvInput.value = jsonToText(currentVal);
        toggleFormatBtn.textContent = 'Đổi sang JSON';
      } else {
        cvInput.value = JSON.stringify({ cv_content: currentVal }, null, 2);
        toggleFormatBtn.textContent = 'Đổi sang TEXT';
      }
    });
  }

  saveBtn.addEventListener('click', async () => {
    const cvText = cvInput.value.trim();

    await storage.set('userCV', cvText);
    
    statusMessage.textContent = 'Đã lưu CV thành công!';
    statusMessage.className = 'alert-success';
    statusMessage.classList.remove('hidden');

    setTimeout(() => {
      statusMessage.classList.add('hidden');
    }, 3000);
  });
});

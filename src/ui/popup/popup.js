import { analyzeWithGemini, evaluateJobBulk } from '../../api/gemini.js';
import { searchLinkedInJobs, getJobDetail } from '../../api/linkedin.js';
import { extractJobDescription } from '../../utils/dom.js';

// Khởi tạo mặc định
const DEFAULT_CV = "Vui lòng cập nhật CV của bạn trong phần Tùy chọn (Options).";

document.addEventListener('DOMContentLoaded', async () => {
  const analyzeBtn = document.getElementById('analyzeBtn');
  const resultContainer = document.getElementById('result-container');
  const errorContainer = document.getElementById('error-container');
  const copyBtn = document.getElementById('copyBtn');
  const apiKeyInput = document.getElementById('apiKey');
  const testApiBtn = document.getElementById('testApiBtn');
  const apiSuccess = document.getElementById('api-success');
  const apiError = document.getElementById('api-error');
  const modelSelect = document.getElementById('modelSelect');
  const optionsLink = document.getElementById('optionsLink');

  if (optionsLink) {
    optionsLink.addEventListener('click', (e) => {
      e.preventDefault();
      chrome.runtime.openOptionsPage ? chrome.runtime.openOptionsPage() : window.open(chrome.runtime.getURL('src/ui/options/options.html'));
    });
  }

  let currentRawResult = '';

  // Load API Key và Model từ localStorage (nếu có)
  const savedApiKey = localStorage.getItem('geminiApiKey');
  if (savedApiKey) apiKeyInput.value = savedApiKey;
  
  const savedModel = localStorage.getItem('selectedModel');
  if (savedModel) modelSelect.value = savedModel;

  // Tự động nạp key.json nếu ở chế độ dev
  if (!savedApiKey) {
    try {
      const response = await fetch(chrome.runtime.getURL('key.json'));
      const keyData = await response.json();
      if (keyData.GEMINI_API_KEY && keyData.GEMINI_API_KEY !== 'YOUR_API_KEY_HERE') {
        apiKeyInput.value = keyData.GEMINI_API_KEY;
        localStorage.setItem('geminiApiKey', keyData.GEMINI_API_KEY);
      }
    } catch (e) {
      console.log('Không tìm thấy file key.json tự động.');
    }
  }

  // Lưu Model khi thay đổi
  modelSelect.addEventListener('change', (e) => {
    localStorage.setItem('selectedModel', e.target.value);
  });

  // Xử lý Test API Key
  testApiBtn.addEventListener('click', async () => {
    const key = apiKeyInput.value.trim();
    const modelName = modelSelect.value;
    
    apiError.classList.add('hidden');
    apiSuccess.classList.add('hidden');
    
    if (!key) {
      apiError.textContent = 'Vui lòng nhập API Key!';
      apiError.classList.remove('hidden');
      return;
    }

    testApiBtn.disabled = true;
    testApiBtn.textContent = '...';

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: "Hello" }] }]
        })
      });

      if (!res.ok) throw new Error('Key không hợp lệ');
      
      localStorage.setItem('geminiApiKey', key);
      apiSuccess.classList.remove('hidden');
    } catch (err) {
      apiError.textContent = 'API Key sai hoặc hết hạn!';
      apiError.classList.remove('hidden');
    } finally {
      testApiBtn.disabled = false;
      testApiBtn.textContent = 'Test';
    }
  });

  // Xử lý copy
  copyBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(currentRawResult).then(() => {
      const originalText = copyBtn.textContent;
      copyBtn.textContent = 'Đã Copy';
      setTimeout(() => {
        copyBtn.textContent = originalText;
      }, 2000);
    });
  });

  // Phân tích 1 Job hiện tại
  analyzeBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    errorContainer.classList.add('hidden');
    resultContainer.classList.add('hidden');
    copyBtn.classList.add('hidden');

    if (!apiKey) {
      document.getElementById('api-error').classList.remove('hidden');
      return;
    }

    localStorage.setItem('geminiApiKey', apiKey);
    analyzeBtn.disabled = true;
    document.getElementById('btnText').textContent = 'Đang phân tích...';

    try {
      let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      if (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://')) {
        throw new Error('Không thể phân tích trên trang hệ thống. Vui lòng mở trang web tuyển dụng (LinkedIn, TopCV,...) để quét JD.');
      }

      const injectionResults = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: extractJobDescription,
      });

      const jobDescription = injectionResults[0].result;
      if (!jobDescription || jobDescription.length < 50) {
        throw new Error('Không tìm thấy nội dung JD đủ dài trên trang này.');
      }
      
      const storageResult = await chrome.storage.local.get(['userCV']);
      const currentCV = storageResult.userCV || DEFAULT_CV.trim();
      const selectedModel = modelSelect.value;

      const analysisResult = await analyzeWithGemini(apiKey, jobDescription, currentCV, selectedModel);

      currentRawResult = analysisResult;
      resultContainer.innerHTML = marked.parse(analysisResult);
      resultContainer.classList.remove('hidden');
      copyBtn.classList.remove('hidden');
      
    } catch (error) {
      errorContainer.textContent = 'Lỗi: ' + error.message;
      errorContainer.classList.remove('hidden');
    } finally {
      analyzeBtn.disabled = false;
      document.getElementById('btnText').textContent = 'Quét JD & Phân tích';
    }
  });

  // --- BULK SCAN LOGIC ---
  const bulkScanBtn = document.getElementById('bulkScanBtn');
  const bulkKeyword = document.getElementById('bulkKeyword');
  const bulkLocation = document.getElementById('bulkLocation');
  const bulkProgress = document.getElementById('bulk-progress');
  const bulkBtnText = document.getElementById('bulkBtnText');

  bulkScanBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      document.getElementById('api-error').classList.remove('hidden');
      return;
    }

    bulkScanBtn.disabled = true;
    bulkBtnText.textContent = 'Đang quét...';
    bulkProgress.classList.remove('hidden');
    bulkProgress.textContent = 'Đang lấy danh sách Job...';
    bulkProgress.style.color = '#4b5563';

    try {
      const keywords = bulkKeyword.value.trim() || "Junior Java Developer";
      const location = bulkLocation.value.trim() || "Australia";
      const limit = 5;

      const jobs = await searchLinkedInJobs(keywords, location, limit);
      if (jobs.length === 0) {
        throw new Error('Không tìm thấy job nào!');
      }

      bulkProgress.textContent = `Tìm thấy ${jobs.length} jobs. Bắt đầu phân tích...`;

      const storageResult = await chrome.storage.local.get(['userCV']);
      const currentCV = storageResult.userCV || DEFAULT_CV.trim();
      const selectedModel = modelSelect.value;

      const rankedResults = [];

      for (let i = 0; i < jobs.length; i++) {
        const job = jobs[i];
        bulkProgress.textContent = `Đang phân tích [${i + 1}/${jobs.length}]: ${job.title}...`;
        
        const jdText = await getJobDetail(job);
        const evalResult = await evaluateJobBulk(apiKey, job, jdText, currentCV, selectedModel);

        rankedResults.push({
          ...job,
          score: evalResult.score || 0,
          reason: evalResult.reason || "Không đánh giá được",
          keySkills: evalResult.key_skills || []
        });

        if (i < jobs.length - 1) {
          bulkProgress.textContent = `Nghỉ 4s tránh quá tải API...`;
          await new Promise(r => setTimeout(r, 4100));
        }
      }

      rankedResults.sort((a, b) => b.score - a.score);

      let mdContent = `# Bảng Xếp Hạng Job Tương Thích (Target: ${location})\n\n`;
      mdContent += `*Cập nhật: ${new Date().toLocaleString()}*\n\n`;
      mdContent += `| Điểm Match | Vị Trí | Công Ty | Đánh Giá Nhanh | Link Ứng Tuyển |\n`;
      mdContent += `| :---: | :--- | :--- | :--- | :--- |\n`;

      rankedResults.forEach(j => {
        const scoreColor = j.score >= 80 ? '(High)' : j.score >= 60 ? '(Medium)' : '(Low)';
        mdContent += `| **${j.score}%** ${scoreColor} | ${j.title} | ${j.company} | ${j.reason} | [Apply Here](${j.link}) |\n`;
      });

      const blob = new Blob([mdContent], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      chrome.downloads.download({ url: url, filename: 'ranked_jobs.md', saveAs: true });

      bulkProgress.textContent = 'Hoàn tất! File đã được tải xuống.';
      bulkProgress.style.color = '#10b981';
    } catch (error) {
      bulkProgress.textContent = 'Lỗi: ' + error.message;
      bulkProgress.style.color = '#ef4444';
    } finally {
      bulkScanBtn.disabled = false;
      bulkBtnText.textContent = 'Quét Hàng Loạt & Xuất File';
    }
  });
});

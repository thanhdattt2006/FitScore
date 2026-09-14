import { analyzeWithGemini } from '../../api/gemini.js';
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
  const viewerLink = document.getElementById('viewerLink');
  const openViewerTabBtn = document.getElementById('openViewerTabBtn');
  const resultHeader = document.getElementById('result-header');
  const resultTitle = document.getElementById('result-title');
  const closeResultBtn = document.getElementById('closeResultBtn');

  function openMarkdownViewer() {
    chrome.tabs.create 
      ? chrome.tabs.create({ url: chrome.runtime.getURL('src/ui/viewer/viewer.html') })
      : window.open(chrome.runtime.getURL('src/ui/viewer/viewer.html'));
  }

  if (optionsLink) {
    optionsLink.addEventListener('click', (e) => {
      e.preventDefault();
      chrome.runtime.openOptionsPage ? chrome.runtime.openOptionsPage() : window.open(chrome.runtime.getURL('src/ui/options/options.html'));
    });
  }

  if (viewerLink) {
    viewerLink.addEventListener('click', (e) => {
      e.preventDefault();
      openMarkdownViewer();
    });
  }

  if (openViewerTabBtn) {
    openViewerTabBtn.addEventListener('click', openMarkdownViewer);
  }

  let currentRawResult = '';

  function displayMarkdown(title, mdText) {
    if (!mdText) return;
    currentRawResult = mdText;
    resultTitle.textContent = title;
    resultContainer.innerHTML = marked.parse(mdText);
    resultContainer.classList.remove('hidden');
    resultHeader.classList.remove('hidden');
    if (copyBtn) copyBtn.classList.remove('hidden');
    errorContainer.classList.add('hidden');
  }

  if (closeResultBtn) {
    closeResultBtn.addEventListener('click', () => {
      resultContainer.classList.add('hidden');
      resultHeader.classList.add('hidden');
    });
  }

  // Load API Key và Model từ storage
  const storageData = await chrome.storage.local.get(['geminiApiKey', 'selectedModel']);
  const savedApiKey = storageData.geminiApiKey || localStorage.getItem('geminiApiKey');
  if (savedApiKey) {
    apiKeyInput.value = savedApiKey;
    localStorage.setItem('geminiApiKey', savedApiKey);
  }
  
  const savedModel = storageData.selectedModel || localStorage.getItem('selectedModel');
  if (savedModel) {
    modelSelect.value = savedModel;
    localStorage.setItem('selectedModel', savedModel);
  }

  // Lưu Model khi thay đổi
  modelSelect.addEventListener('change', (e) => {
    localStorage.setItem('selectedModel', e.target.value);
    chrome.storage.local.set({ selectedModel: e.target.value });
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
      chrome.storage.local.set({ geminiApiKey: key });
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
    chrome.storage.local.set({ geminiApiKey: apiKey });
    analyzeBtn.disabled = true;
    document.getElementById('btnText').textContent = 'Đang phân tích...';

    try {
      let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

      if (!tab || !tab.id || !tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('edge://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('about:') || tab.url.includes('chromewebstore.google.com')) {
        throw new Error('Không thể phân tích trên trang hệ thống hoặc tiện ích. Vui lòng mở bài đăng tuyển dụng thực tế (LinkedIn, TopCV,...) để quét JD.');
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

      displayMarkdown('Kết quả phân tích JD', analysisResult);
      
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
  const bulkBtnText = document.getElementById('bulkBtnText');
  const bulkWorkplace = document.getElementById('bulkWorkplace');
  const bulkExperience = document.getElementById('bulkExperience');
  const bulkTime = document.getElementById('bulkTime');
  const bulkMinScore = document.getElementById('bulkMinScore');
  const bulkLimit = document.getElementById('bulkLimit');
  const bulkCancelBtn = document.getElementById('bulkCancelBtn');
  const bulkProgressContainer = document.getElementById('bulk-progress-container');
  const bulkProgressText = document.getElementById('bulk-progress-text');
  const bulkProgressFill = document.getElementById('bulk-progress-fill');

  // Load and persist bulk settings
  const bulkSettings = [
    { el: bulkWorkplace, key: 'bulkWorkplace' },
    { el: bulkExperience, key: 'bulkExperience' },
    { el: bulkMinScore, key: 'bulkMinScore' }
  ];

  bulkSettings.forEach(({ el, key }) => {
    if (!el) return;
    const saved = localStorage.getItem(key);
    if (saved) el.value = saved;
    el.addEventListener('change', (e) => localStorage.setItem(key, e.target.value));
  });

  function updateProgressUI(state) {
    bulkProgressContainer.classList.remove('hidden');
    bulkProgressText.textContent = state.message;
    bulkProgressFill.style.width = (state.progress || 0) + '%';
    
    if (!state.isFinished) {
      bulkScanBtn.disabled = true;
      bulkBtnText.textContent = 'Đang quét ngầm...';
      bulkCancelBtn.classList.remove('hidden');
      bulkProgressText.style.color = '#4b5563';
      bulkProgressFill.style.background = '#10b981';
    } else {
      bulkScanBtn.disabled = false;
      bulkBtnText.textContent = 'Quét Hàng Loạt';
      bulkCancelBtn.classList.add('hidden');
      bulkProgressText.style.color = state.isError ? '#ef4444' : '#10b981';
      bulkProgressFill.style.background = state.isError ? '#ef4444' : '#10b981';
    }
  }

  chrome.storage.local.get(['bulkScanState'], (result) => {
    if (result.bulkScanState) {
      updateProgressUI(result.bulkScanState);
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'BULK_SCAN_PROGRESS') {
      updateProgressUI(msg.state);
    }
  });

  bulkCancelBtn.addEventListener('click', () => {
    bulkCancelBtn.disabled = true;
    bulkCancelBtn.textContent = '...';
    chrome.runtime.sendMessage({ type: 'STOP_BULK_SCAN' }, () => {
      bulkCancelBtn.disabled = false;
      bulkCancelBtn.textContent = 'Hủy';
    });
  });

  bulkScanBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      document.getElementById('api-error').classList.remove('hidden');
      return;
    }

    localStorage.setItem('geminiApiKey', apiKey);
    chrome.storage.local.set({ geminiApiKey: apiKey });

    bulkScanBtn.disabled = true;
    bulkBtnText.textContent = 'Bắt đầu...';
    bulkCancelBtn.classList.remove('hidden');
    
    bulkProgressContainer.classList.remove('hidden');
    bulkProgressText.textContent = 'Đang đẩy lệnh xuống Background...';
    bulkProgressText.style.color = '#4b5563';
    bulkProgressFill.style.width = '0%';
    bulkProgressFill.style.background = '#10b981';

    try {
      const keywords = bulkKeyword.value.trim() || "Fresher Java Developer";
      const location = bulkLocation.value.trim() || "Ho Chi Minh";
      
      const storageResult = await chrome.storage.local.get(['userCV']);
      const currentCV = storageResult.userCV || DEFAULT_CV.trim();
      const selectedModel = modelSelect.value;
      const limit = parseInt(bulkLimit.value) || 10;
      const timeFilter = bulkTime.value;
      const workplaceType = bulkWorkplace ? bulkWorkplace.value : '';
      const experienceLevel = bulkExperience ? bulkExperience.value : '';
      const minScore = bulkMinScore ? (parseInt(bulkMinScore.value) || 0) : 0;

      chrome.runtime.sendMessage({
        type: 'START_BULK_SCAN',
        payload: {
          apiKey,
          keywords,
          location,
          currentCV,
          selectedModel,
          limit,
          timeFilter,
          workplaceType,
          experienceLevel,
          minScore
        }
      });
      
    } catch (error) {
      bulkProgressText.textContent = 'Lỗi: ' + error.message;
      bulkProgressText.style.color = '#ef4444';
      bulkProgressFill.style.background = '#ef4444';
      bulkScanBtn.disabled = false;
      bulkBtnText.textContent = 'Quét Hàng Loạt';
      bulkCancelBtn.classList.add('hidden');
    }
  });
});

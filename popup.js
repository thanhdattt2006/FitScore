const DEFAULT_CV = `
Ứng viên: Võ Cao Thành Đạt - Backend Developer.
Skills: Java, Spring Boot, MySQL, Redis, WebRTC, Docker, PHP (CodeIgniter 3, Laravel).
Kinh nghiệm: Software Engineer Intern tại GSS (dự án JOTNW/TRACER y tế Nhật Bản - xử lý hơn 15+ bug dữ liệu production, CSV data ingestion, logic phân quyền).
Dự án: mitmit (Spring Boot, Redis, WebRTC live matching), Vietnote (Laravel, Docker, MySQL).
Ngoại ngữ: Tiếng Anh giao tiếp lưu loát thực chiến (dẫn hơn 300 tour du lịch quốc tế).
`;

document.addEventListener('DOMContentLoaded', () => {
  const apiKeyInput = document.getElementById('apiKey');
  const analyzeBtn = document.getElementById('analyzeBtn');
  const resultContainer = document.getElementById('result-container');
  const errorContainer = document.getElementById('error-container');
  const apiError = document.getElementById('api-error');
  const apiSuccess = document.getElementById('api-success');
  const testApiBtn = document.getElementById('testApiBtn');
  const modelSelect = document.getElementById('modelSelect');
  const copyBtn = document.getElementById('copyBtn');
  
  let currentRawResult = "";

  // Load API Key from localStorage
  const savedApiKey = localStorage.getItem('geminiApiKey');
  if (savedApiKey) {
    apiKeyInput.value = savedApiKey;
  } else {
    // Tự động load từ key.json cho Developer (nếu có)
    fetch('key.json')
      .then(res => res.json())
      .then(data => {
        if (data && data.GEMINI_API_KEY && data.GEMINI_API_KEY !== 'YOUR_API_KEY_HERE') {
          apiKeyInput.value = data.GEMINI_API_KEY;
          localStorage.setItem('geminiApiKey', data.GEMINI_API_KEY);
        }
      })
      .catch(() => {
        // Không có file key.json hoặc file lỗi thì bỏ qua
      });
  }

  // Save API key on change
  apiKeyInput.addEventListener('input', () => {
    localStorage.setItem('geminiApiKey', apiKeyInput.value.trim());
    apiError.style.display = 'none';
    apiSuccess.style.display = 'none';
  });

  // Load saved Model
  const savedModel = localStorage.getItem('geminiModel');
  if (savedModel) {
    modelSelect.value = savedModel;
  }
  
  // Save Model on change
  modelSelect.addEventListener('change', () => {
    localStorage.setItem('geminiModel', modelSelect.value);
  });

  // Test API Key logic
  testApiBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      apiError.textContent = 'Vui lòng nhập API Key!';
      apiError.style.display = 'block';
      apiSuccess.style.display = 'none';
      return;
    }
    apiError.style.display = 'none';
    apiSuccess.style.display = 'none';
    testApiBtn.textContent = '...';
    testApiBtn.disabled = true;

    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
      if (res.ok) {
        apiSuccess.style.display = 'block';
      } else {
        apiError.textContent = 'API Key không hợp lệ!';
        apiError.style.display = 'block';
      }
    } catch (e) {
      apiError.textContent = 'Lỗi mạng khi kiểm tra!';
      apiError.style.display = 'block';
    } finally {
      testApiBtn.textContent = 'Test';
      testApiBtn.disabled = false;
    }
  });
  
  // Copy button logic
  copyBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(currentRawResult).then(() => {
      const originalText = copyBtn.textContent;
      copyBtn.textContent = '✅ Đã copy!';
      setTimeout(() => { copyBtn.textContent = originalText; }, 2000);
    });
  });

  analyzeBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();

    if (!apiKey) {
      apiError.style.display = 'block';
      return;
    }

    // Reset state
    errorContainer.style.display = 'none';
    resultContainer.style.display = 'none';
    copyBtn.style.display = 'none';
    resultContainer.innerHTML = '';
    document.querySelector('.spinner-svg').classList.remove('hidden');
    analyzeBtn.disabled = true;
    document.getElementById('btnText').textContent = 'Đang phân tích...';

    try {
      // Get current active tab
      let [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });

      if (tab.url.startsWith('chrome://') || tab.url.startsWith('edge://')) {
        throw new Error('Không thể phân tích trên trang hệ thống. Vui lòng mở trang web tuyển dụng (LinkedIn, TopCV,...) để quét JD.');
      }

      // Execute script to extract JD
      const injectionResults = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: extractJobDescription,
      });

      const jobDescription = injectionResults[0].result;

      if (!jobDescription || jobDescription.length < 50) {
        throw new Error(
          'Không tìm thấy nội dung JD đủ dài trên trang này. Vui lòng mở đúng trang chi tiết công việc.',
        );
      }
      
      // Fetch CV from storage
      const storageResult = await chrome.storage.local.get(['userCV']);
      const currentCV = storageResult.userCV || DEFAULT_CV.trim();

      // Call Gemini API
      const selectedModel = modelSelect.value;
      const analysisResult = await analyzeWithGemini(apiKey, jobDescription, currentCV, selectedModel);

      // Render Result
      currentRawResult = analysisResult;
      resultContainer.innerHTML = marked.parse(analysisResult);
      resultContainer.style.display = 'block';
      copyBtn.style.display = 'inline-block';
      
    } catch (error) {
      errorContainer.textContent = 'Lỗi: ' + error.message;
      errorContainer.style.display = 'block';
    } finally {
      document.querySelector('.spinner-svg').classList.add('hidden');
      analyzeBtn.disabled = false;
      document.getElementById('btnText').textContent = 'Quét JD & Phân tích';
    }
  });

  // --- BULK SCAN LOGIC ---
  const bulkScanBtn = document.getElementById('bulkScanBtn');
  const bulkKeyword = document.getElementById('bulkKeyword');
  const bulkLocation = document.getElementById('bulkLocation');
  const bulkProgress = document.getElementById('bulk-progress');
  const bulkSpinner = document.querySelector('.bulk-spinner-svg');
  const bulkBtnText = document.getElementById('bulkBtnText');

  bulkScanBtn.addEventListener('click', async () => {
    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      document.getElementById('api-error').classList.remove('hidden');
      return;
    }

    bulkScanBtn.disabled = true;
    bulkSpinner.classList.remove('hidden');
    bulkBtnText.textContent = 'Đang quét...';
    bulkProgress.classList.remove('hidden');
    bulkProgress.textContent = 'Đang lấy danh sách Job...';
    bulkProgress.style.color = '#4b5563'; // gray-600

    try {
      const keywords = bulkKeyword.value.trim() || "Junior Java Developer";
      const location = bulkLocation.value.trim() || "Australia";
      const limit = 5; // Fixed 5 for now to avoid long wait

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

        // Sleep 4s between requests to avoid rate limit
        if (i < jobs.length - 1) {
          bulkProgress.textContent = `Nghỉ 4s tránh quá tải API...`;
          await new Promise(r => setTimeout(r, 4100));
        }
      }

      // Sort by score descending
      rankedResults.sort((a, b) => b.score - a.score);

      // Generate Markdown
      let mdContent = `# 🚀 Bảng Xếp Hạng Job Tương Thích (Target: ${location})\n\n`;
      mdContent += `*Cập nhật: ${new Date().toLocaleString()}*\n\n`;
      mdContent += `| Điểm Match | Vị Trí | Công Ty | Đánh Giá Nhanh | Link Ứng Tuyển |\n`;
      mdContent += `| :---: | :--- | :--- | :--- | :--- |\n`;

      rankedResults.forEach(j => {
        const scoreColor = j.score >= 80 ? '🔥' : j.score >= 60 ? '👍' : '❌';
        mdContent += `| **${j.score}%** ${scoreColor} | ${j.title} | ${j.company} | ${j.reason} | [Apply Here](${j.link}) |\n`;
      });

      // Create Download
      const blob = new Blob([mdContent], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      chrome.downloads.download({
        url: url,
        filename: 'ranked_jobs.md',
        saveAs: true
      });

      bulkProgress.textContent = 'Hoàn tất! File đã được tải xuống.';
      bulkProgress.style.color = '#10b981'; // emerald-500
    } catch (error) {
      bulkProgress.textContent = 'Lỗi: ' + error.message;
      bulkProgress.style.color = '#ef4444'; // red-500
    } finally {
      bulkSpinner.classList.add('hidden');
      bulkScanBtn.disabled = false;
      bulkBtnText.textContent = 'Quét Hàng Loạt & Xuất File';
    }
  });
});

// Function to run in the context of the webpage
function extractJobDescription() {
  // Clone body to avoid mutating actual page
  const clone = document.body.cloneNode(true);

  // Remove unnecessary elements
  const elementsToRemove = clone.querySelectorAll(
    'script, style, noscript, nav, footer, header, svg, img, button, input, iframe',
  );
  elementsToRemove.forEach((el) => el.remove());

  // Extract text
  let text = clone.innerText || clone.textContent;

  // Clean up extra whitespace and empty lines
  text = text.replace(/\s+/g, ' ').trim();

  // Limit to ~4000 characters to save tokens, usually JD is within this limit
  return text.substring(0, 4000);
}

// Function to call Gemini API
async function analyzeWithGemini(apiKey, jdText, currentCV, modelName) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

  const prompt = `
Bạn là một chuyên gia Nhân sự và ATS (Applicant Tracking System).
Dưới đây là thông tin Job Description (JD) được trích xuất từ trang tuyển dụng:
---
${jdText}
---

Và đây là thông tin CV của tôi:
---
${currentCV}
---

Hãy phân tích và trả về kết quả định dạng Markdown rõ ràng, gồm đúng 5 phần sau:
1. **Điểm Match Score**: (Đánh giá % độ khớp của CV so với JD).
2. **Top 5 từ khóa ATS**: (Quan trọng nhất từ JD).
3. **Profile Summary (gợi ý)**: (Viết lại đoạn tóm tắt hồ sơ dưới 40 từ, bám sát JD).
4. **Kinh nghiệm tinh chỉnh**: (Gợi ý 2-3 Bullet points kinh nghiệm được tinh chỉnh để match từ khóa của JD).
5. **Chuẩn bị phỏng vấn**: (Gợi ý 2-3 câu hỏi kỹ thuật hoặc lỗ hổng kiến thức cần chuẩn bị dựa theo JD).
`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.7,
      },
    }),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(
      errorData.error?.message ||
        'Lỗi kết nối đến Gemini API. Hãy kiểm tra lại API Key.',
    );
  }

  const data = await response.json();
  return data.candidates[0].content.parts[0].text;
}

// --- BULK SCAN HELPER FUNCTIONS ---

async function searchLinkedInJobs(keywords, location, limit = 5) {
  const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(location)}&start=0`;
  
  const res = await fetch(url);
  const html = await res.text();
  
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const jobs = [];

  const listItems = doc.querySelectorAll('li');
  for (let i = 0; i < listItems.length; i++) {
    if (jobs.length >= limit) break;
    const el = listItems[i];
    
    const titleEl = el.querySelector('.base-search-card__title');
    const companyEl = el.querySelector('.base-search-card__subtitle');
    const linkEl = el.querySelector('.base-card__full-link');
    const cardEl = el.querySelector('.base-card');

    const title = titleEl ? titleEl.textContent.trim() : '';
    const company = companyEl ? companyEl.textContent.trim() : '';
    const link = linkEl ? linkEl.getAttribute('href').split('?')[0] : '';
    const entityUrn = cardEl ? cardEl.getAttribute('data-entity-urn') : '';
    const jobId = entityUrn ? entityUrn.split(':').pop() : '';

    if (title && link) {
      jobs.push({ title, company, link, jobId });
    }
  }

  return jobs;
}

async function getJobDetail(job) {
  if (!job.jobId) return job.title;
  try {
    const url = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${job.jobId}`;
    const res = await fetch(url);
    const html = await res.text();
    
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    
    const elementsToRemove = doc.querySelectorAll('script, style');
    elementsToRemove.forEach(el => el.remove());
    
    const contentEl = doc.querySelector('.show-more-less-html__markup');
    if (!contentEl) return job.title;
    
    let text = contentEl.textContent || contentEl.innerText;
    return text.replace(/\s+/g, ' ').trim().substring(0, 3000);
  } catch {
    return job.title;
  }
}

async function evaluateJobBulk(apiKey, job, jdText, currentCV, modelName) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

  const prompt = `
  Analyze candidate fit for this job.
  
  [JD]:
  Title: ${job.title} at ${job.company}
  Description: ${jdText}
  
  [CV]:
  ${currentCV}
  `;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              score: { type: "INTEGER", description: "Match score from 0 to 100" },
              reason: { type: "STRING", description: "Short summary why in Vietnamese under 30 words" },
              key_skills: { 
                type: "ARRAY", 
                items: { type: "STRING" },
                description: "Key skills required by the job"
              }
            },
            required: ["score", "reason", "key_skills"]
          }
        }
      })
    });
    
    if (!res.ok) {
        throw new Error(`API Error: ${res.status}`);
    }
    const data = await res.json();
    const text = data.candidates[0].content.parts[0].text;
    return JSON.parse(text);
  } catch (err) {
    return { score: 0, reason: "Lỗi phân tích: " + err.message, key_skills: [] };
  }
}

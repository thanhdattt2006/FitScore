import { searchLinkedInJobs, getJobDetail } from './api/linkedin.js';
import { evaluateJobBulk } from './api/gemini.js';

let isCancelled = false;
let currentAbortController = null;
let keepAliveTimer = null;

function startKeepAlive() {
  stopKeepAlive();
  // Chrome MV3 kills service worker after 30s of inactivity.
  // Pinging Chrome API every 15s keeps the worker active during bulk scan.
  keepAliveTimer = setInterval(() => {
    chrome.runtime.getPlatformInfo(() => {});
  }, 15000);
}

function stopKeepAlive() {
  if (keepAliveTimer) {
    clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

// State management to avoid memory leak and allow popup to query status
async function updateState(state) {
  await chrome.storage.local.set({ bulkScanState: state });
  // Try to send message to popup if it is open
  try {
    chrome.runtime.sendMessage({ type: 'BULK_SCAN_PROGRESS', state });
  } catch (err) {
    // Popup might be closed, ignore
  }
}

async function runBulkScan(payload) {
  isCancelled = false;
  currentAbortController = new AbortController();
  const signal = currentAbortController.signal;
  startKeepAlive();

  const { apiKey, keywords, location, currentCV, selectedModel, limit = 10, timeFilter, workplaceType, experienceLevel, minScore = 0 } = payload;
  
  await updateState({ status: 'running', message: 'Đang tìm kiếm danh sách Job trên LinkedIn...', progress: 0, isFinished: false, isError: false });

  try {
    const jobs = await searchLinkedInJobs(keywords, location, limit, timeFilter, workplaceType, experienceLevel, signal);
    if (jobs.length === 0) {
      throw new Error('Không tìm thấy job nào trên LinkedIn theo tiêu chí tìm kiếm.');
    }

    await updateState({ status: 'running', message: `Tìm thấy ${jobs.length} jobs. Bắt đầu phân tích độ khớp...`, progress: 5, isFinished: false, isError: false });

    const rankedResults = [];

    for (let i = 0; i < jobs.length; i++) {
      if (isCancelled) break;
      
      const job = jobs[i];
      const progressPercent = Math.round(((i + 0.5) / jobs.length) * 100);
      await updateState({ 
        status: 'running', 
        message: `Đang phân tích [${i + 1}/${jobs.length}]: ${job.title}...`, 
        progress: progressPercent, 
        isFinished: false, 
        isError: false 
      });
      
      const jdText = await getJobDetail(job, signal);
      if (isCancelled) break;

      const evalResult = await evaluateJobBulk(apiKey, job, jdText, currentCV, selectedModel, signal);
      if (isCancelled) break;

      rankedResults.push({
        ...job,
        score: typeof evalResult.score === 'number' ? evalResult.score : 0,
        reason: evalResult.reason || "Không đánh giá được",
        matchedSkills: evalResult.matched_skills || [],
        missingSkills: evalResult.missing_skills || [],
        coreGap: evalResult.core_gap || evalResult.reason || "Chưa rõ",
        actionAdvice: evalResult.action_advice || "Chuẩn bị kỹ JD trước khi ứng tuyển"
      });

      if (i < jobs.length - 1 && !isCancelled) {
        await updateState({ 
          status: 'running', 
          message: `Đã xong ${i + 1}/${jobs.length}. Nghỉ 2.5s tránh quá tải API...`, 
          progress: progressPercent, 
          isFinished: false, 
          isError: false 
        });
        for (let j = 0; j < 25; j++) {
          if (isCancelled) break;
          await new Promise(r => setTimeout(r, 100));
        }
      }
    }

    if (rankedResults.length === 0) {
      if (isCancelled) {
        await updateState({ status: 'error', message: 'Đã hủy! Không có job nào được phân tích.', progress: 0, isFinished: true, isError: true });
        return;
      }
    }

    rankedResults.sort((a, b) => b.score - a.score);

    // Lọc theo ngưỡng điểm tối thiểu nếu có cài đặt
    const totalScanned = rankedResults.length;
    const finalResults = minScore > 0 ? rankedResults.filter(j => j.score >= minScore) : rankedResults;

    const workplaceLabels = { '1': 'On-site', '2': 'Remote', '3': 'Hybrid' };
    const expLabels = { '1': 'Internship', '2': 'Entry level', '3': 'Associate', '4': 'Mid-Senior' };
    
    const filterInfo = [
      keywords ? `Từ khóa: ${keywords}` : '',
      location ? `Khu vực: ${location}` : '',
      workplaceLabels[workplaceType] ? `Hình thức: ${workplaceLabels[workplaceType]}` : '',
      expLabels[experienceLevel] ? `Cấp bậc: ${expLabels[experienceLevel]}` : '',
      minScore > 0 ? `Lọc điểm ≥ ${minScore}%` : ''
    ].filter(Boolean).join(' | ');

    // 1. Tạo nội dung Markdown
    let mdContent = `# Bảng Xếp Hạng Job Tương Thích (MatchCV)\n\n`;
    if (filterInfo) mdContent += `*${filterInfo}*\n\n`;
    mdContent += `*Thời gian quét: ${new Date().toLocaleString('vi-VN')} | Đã phân tích: ${totalScanned} jobs*\n\n`;
    
    if (isCancelled) {
      mdContent += `> ⚠️ **LƯU Ý:** Tiến trình đã bị người dùng hủy giữa chừng. Đã xử lý ${totalScanned}/${jobs.length} jobs.\n\n`;
    }
    if (minScore > 0 && finalResults.length < totalScanned) {
      mdContent += `> ℹ️ Đã lọc ${totalScanned - finalResults.length} jobs có điểm dưới ${minScore}%. Hiển thị ${finalResults.length} jobs đạt chuẩn bên dưới.\n\n`;
    }

    mdContent += `| Điểm Match | Vị Trí | Công Ty | Kỹ Năng Khớp | Điểm Thiếu Cụ Thể | Lỗ Hổng Lớn Nhất | Lời Khuyên Ứng Tuyển | Link |\n`;
    mdContent += `| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n`;

    finalResults.forEach(j => {
      const scoreTag = j.score >= 80 ? '🔥 Cao' : j.score >= 60 ? '👍 T.Bình' : '⚠️ Thấp';
      const matched = j.matchedSkills && j.matchedSkills.length ? j.matchedSkills.join(', ') : 'Chưa rõ';
      const missing = j.missingSkills && j.missingSkills.length ? j.missingSkills.join(', ') : 'Không đáng kể';
      mdContent += `| **${j.score}%** (${scoreTag}) | ${j.title} | ${j.company} | ${matched} | ${missing} | ${j.coreGap} | ${j.actionAdvice} | [Apply Here](${j.link}) |\n`;
    });

    // 2. Lưu kết quả Markdown vào storage để đọc trực tiếp trong extension
    await chrome.storage.local.set({ 
      latestBulkMarkdown: mdContent, 
      latestScanDate: new Date().toLocaleString('vi-VN') 
    });

    // 3. Tải file tự động
    try {
      const mdBase64 = btoa(unescape(encodeURIComponent(mdContent)));
      chrome.downloads.download({ 
        url: `data:text/markdown;base64,${mdBase64}`, 
        filename: 'ranked_jobs.md', 
        saveAs: false 
      });
    } catch (dlErr) {
      console.warn('Lỗi tải file tự động:', dlErr);
    }

    const finishMsg = isCancelled
      ? `Đã dừng! Đã phân tích và lưu ${finalResults.length} jobs.`
      : `Hoàn tất! Đã phân tích ${totalScanned} jobs (${finalResults.length} jobs phù hợp).`;

    await updateState({ status: 'success', message: finishMsg, progress: 100, isFinished: true, isError: false });

  } catch (error) {
    if (error.name === 'AbortError' || isCancelled) {
      await updateState({ status: 'error', message: 'Đã hủy tiến trình thành công!', progress: 0, isFinished: true, isError: true });
    } else {
      await updateState({ status: 'error', message: 'Lỗi: ' + error.message, progress: 0, isFinished: true, isError: true });
    }
  } finally {
    stopKeepAlive();
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'START_BULK_SCAN') {
    runBulkScan(request.payload);
    sendResponse({ success: true });
  } else if (request.type === 'STOP_BULK_SCAN') {
    isCancelled = true;
    if (currentAbortController) {
      try { currentAbortController.abort(); } catch (e) {}
    }
    stopKeepAlive();
    updateState({ status: 'error', message: 'Đang xử lý ngắt tiến trình...', progress: 0, isFinished: true, isError: true });
    sendResponse({ success: true });
  }
});

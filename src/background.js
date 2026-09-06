import { searchLinkedInJobs, getJobDetail } from './api/linkedin.js';
import { evaluateJobBulk } from './api/gemini.js';

let isCancelled = false;
let currentAbortController = null;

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

  const { apiKey, keywords, location, currentCV, selectedModel, limit, timeFilter, workplaceType } = payload;
  
  await updateState({ status: 'running', message: 'Đang lấy danh sách Job...', progress: 0, isFinished: false, isError: false });

  try {
    const jobs = await searchLinkedInJobs(keywords, location, limit, timeFilter, workplaceType, signal);
    if (jobs.length === 0) {
      throw new Error('Không tìm thấy job nào!');
    }

    await updateState({ status: 'running', message: `Tìm thấy ${jobs.length} jobs. Bắt đầu phân tích...`, progress: 5, isFinished: false, isError: false });

    const rankedResults = [];

    for (let i = 0; i < jobs.length; i++) {
      if (isCancelled) break;
      
      const job = jobs[i];
      const progressPercent = Math.round(((i + 0.5) / jobs.length) * 100);
      await updateState({ status: 'running', message: `Đang phân tích [${i + 1}/${jobs.length}]: ${job.title}...`, progress: progressPercent, isFinished: false, isError: false });
      
      const jdText = await getJobDetail(job, signal);
      if (isCancelled) break;

      const evalResult = await evaluateJobBulk(apiKey, job, jdText, currentCV, selectedModel, signal);
      if (isCancelled) break;

      rankedResults.push({
        ...job,
        score: evalResult.score || 0,
        reason: evalResult.reason || "Không đánh giá được",
        keySkills: evalResult.key_skills || []
      });

      if (i < jobs.length - 1 && !isCancelled) {
        await updateState({ status: 'running', message: `Nghỉ 3s tránh quá tải API...`, progress: progressPercent, isFinished: false, isError: false });
        // Sleep in chunks to allow interruption
        for(let j=0; j<30; j++) {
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

    const workplaceLabels = { '1': 'On-site', '2': 'Remote', '3': 'Hybrid' };
    const workplaceText = workplaceLabels[workplaceType] ? ` | Hình thức: ${workplaceLabels[workplaceType]}` : '';

    let mdContent = `# Bảng Xếp Hạng Job Tương Thích (Target: ${location}${workplaceText})\n\n`;
    mdContent += `*Cập nhật: ${new Date().toLocaleString()}*\n\n`;
    
    if (isCancelled) {
       mdContent += `> **LƯU Ý:** Tiến trình đã bị người dùng hủy giữa chừng. Chỉ có ${rankedResults.length} Jobs được phân tích.\n\n`;
    }

    mdContent += `| Điểm Match | Vị Trí | Công Ty | Đánh Giá Nhanh | Link Ứng Tuyển |\n`;
    mdContent += `| :---: | :--- | :--- | :--- | :--- |\n`;

    rankedResults.forEach(j => {
      const scoreColor = j.score >= 80 ? '(High)' : j.score >= 60 ? '(Medium)' : '(Low)';
      mdContent += `| **${j.score}%** ${scoreColor} | ${j.title} | ${j.company} | ${j.reason} | [Apply Here](${j.link}) |\n`;
    });

    const base64Content = btoa(unescape(encodeURIComponent(mdContent)));
    const dataUrl = `data:text/markdown;base64,${base64Content}`;

    chrome.downloads.download({ url: dataUrl, filename: 'ranked_jobs.md', saveAs: true });

    if (isCancelled) {
       await updateState({ status: 'success', message: `Đã hủy! File (${rankedResults.length} jobs) đã được tải.`, progress: 100, isFinished: true, isError: false });
    } else {
       await updateState({ status: 'success', message: 'Hoàn tất! File đã được tải xuống.', progress: 100, isFinished: true, isError: false });
    }
  } catch (error) {
    if (error.name === 'AbortError' || isCancelled) {
       await updateState({ status: 'error', message: 'Đã hủy lệnh thành công!', progress: 0, isFinished: true, isError: true });
    } else {
       await updateState({ status: 'error', message: 'Lỗi: ' + error.message, progress: 0, isFinished: true, isError: true });
    }
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'START_BULK_SCAN') {
    // Start without blocking the response
    runBulkScan(request.payload);
    sendResponse({ success: true });
  } else if (request.type === 'STOP_BULK_SCAN') {
    isCancelled = true;
    if (currentAbortController) {
      try { currentAbortController.abort(); } catch (e) {}
    }
    updateState({ status: 'error', message: 'Đang xử lý ngắt tiến trình...', progress: 0, isFinished: true, isError: true });
    sendResponse({ success: true });
  }
});

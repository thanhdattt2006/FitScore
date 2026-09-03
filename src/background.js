import { searchLinkedInJobs, getJobDetail } from './api/linkedin.js';
import { evaluateJobBulk } from './api/gemini.js';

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
  const { apiKey, keywords, location, currentCV, selectedModel, limit } = payload;
  
  await updateState({ status: 'running', message: 'Đang lấy danh sách Job...', isFinished: false, isError: false });

  try {
    const jobs = await searchLinkedInJobs(keywords, location, limit);
    if (jobs.length === 0) {
      throw new Error('Không tìm thấy job nào!');
    }

    await updateState({ status: 'running', message: `Tìm thấy ${jobs.length} jobs. Bắt đầu phân tích...`, isFinished: false, isError: false });

    const rankedResults = [];

    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i];
      await updateState({ status: 'running', message: `Đang phân tích [${i + 1}/${jobs.length}]: ${job.title}...`, isFinished: false, isError: false });
      
      const jdText = await getJobDetail(job);
      const evalResult = await evaluateJobBulk(apiKey, job, jdText, currentCV, selectedModel);

      rankedResults.push({
        ...job,
        score: evalResult.score || 0,
        reason: evalResult.reason || "Không đánh giá được",
        keySkills: evalResult.key_skills || []
      });

      if (i < jobs.length - 1) {
        await updateState({ status: 'running', message: `Nghỉ 3s tránh quá tải API...`, isFinished: false, isError: false });
        await new Promise(r => setTimeout(r, 3000));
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

    const base64Content = btoa(unescape(encodeURIComponent(mdContent)));
    const dataUrl = `data:text/markdown;base64,${base64Content}`;

    chrome.downloads.download({ url: dataUrl, filename: 'ranked_jobs.md', saveAs: true });

    await updateState({ status: 'success', message: 'Hoàn tất! File đã được tải xuống.', isFinished: true, isError: false });
  } catch (error) {
    await updateState({ status: 'error', message: 'Lỗi: ' + error.message, isFinished: true, isError: true });
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'START_BULK_SCAN') {
    // Start without blocking the response
    runBulkScan(request.payload);
    sendResponse({ success: true });
  }
});

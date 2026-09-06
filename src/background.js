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

  const { apiKey, keywords, location, currentCV, selectedModel, limit, timeFilter, workplaceType, experienceLevel, minScore = 0, exportFormat = 'md' } = payload;
  
  await updateState({ status: 'running', message: 'Đang lấy danh sách Job...', progress: 0, isFinished: false, isError: false });

  try {
    const jobs = await searchLinkedInJobs(keywords, location, limit, timeFilter, workplaceType, experienceLevel, signal);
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
        matchedSkills: evalResult.matched_skills || evalResult.key_skills || [],
        missingSkills: evalResult.missing_skills || []
      });

      if (i < jobs.length - 1 && !isCancelled) {
        await updateState({ status: 'running', message: `Nghỉ 3s tránh quá tải API...`, progress: progressPercent, isFinished: false, isError: false });
        for (let j = 0; j < 30; j++) {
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
      location ? `Khu vực: ${location}` : '',
      workplaceLabels[workplaceType] ? `Hình thức: ${workplaceLabels[workplaceType]}` : '',
      expLabels[experienceLevel] ? `Cấp bậc: ${expLabels[experienceLevel]}` : '',
      minScore > 0 ? `Lọc điểm ≥ ${minScore}%` : ''
    ].filter(Boolean).join(' | ');

    // 1. Tạo nội dung Markdown
    let mdContent = `# Bảng Xếp Hạng Job Tương Thích\n\n`;
    if (filterInfo) mdContent += `*${filterInfo}*\n\n`;
    mdContent += `*Thời gian quét: ${new Date().toLocaleString()}*\n\n`;
    
    if (isCancelled) {
      mdContent += `> **LƯU Ý:** Tiến trình đã bị người dùng hủy giữa chừng. Đã phân tích ${totalScanned} jobs.\n\n`;
    }
    if (minScore > 0 && finalResults.length < totalScanned) {
      mdContent += `> Đã lọc ${totalScanned - finalResults.length} jobs có điểm dưới ${minScore}%. Còn lại ${finalResults.length} jobs phù hợp.\n\n`;
    }

    mdContent += `| Điểm Match | Vị Trí | Công Ty | Đánh Giá Khách Quan | Kỹ Năng Còn Thiếu | Link Ứng Tuyển |\n`;
    mdContent += `| :---: | :--- | :--- | :--- | :--- | :--- |\n`;

    finalResults.forEach(j => {
      const scoreTag = j.score >= 80 ? '(Cao)' : j.score >= 60 ? '(Trung bình)' : '(Thấp)';
      const missing = j.missingSkills && j.missingSkills.length ? j.missingSkills.join(', ') : 'Không đáng kể';
      mdContent += `| **${j.score}%** ${scoreTag} | ${j.title} | ${j.company} | ${j.reason} | ${missing} | [Apply Here](${j.link}) |\n`;
    });

    // 2. Xuất file theo định dạng người dùng chọn (md / csv / both)
    if (exportFormat === 'md' || exportFormat === 'both') {
      const mdBase64 = btoa(unescape(encodeURIComponent(mdContent)));
      chrome.downloads.download({ url: `data:text/markdown;base64,${mdBase64}`, filename: 'ranked_jobs.md', saveAs: true });
    }

    if (exportFormat === 'csv' || exportFormat === 'both') {
      const csvHeaders = ['"Điểm Match"', '"Vị Trí"', '"Công Ty"', '"Đánh Giá Khách Quan"', '"Kỹ Năng Đã Khớp"', '"Kỹ Năng Còn Thiếu"', '"Link Ứng Tuyển"'];
      const escapeCsv = (str) => `"${(str || '').toString().replace(/"/g, '""')}"`;
      const csvRows = finalResults.map(j => [
        escapeCsv(`${j.score}%`),
        escapeCsv(j.title),
        escapeCsv(j.company),
        escapeCsv(j.reason),
        escapeCsv(j.matchedSkills.join(', ')),
        escapeCsv(j.missingSkills.join(', ')),
        escapeCsv(j.link)
      ].join(','));
      
      const csvContent = '\uFEFF' + [csvHeaders.join(','), ...csvRows].join('\r\n');
      const csvBase64 = btoa(unescape(encodeURIComponent(csvContent)));
      chrome.downloads.download({ url: `data:text/csv;charset=utf-8;base64,${csvBase64}`, filename: 'ranked_jobs.csv', saveAs: true });
    }

    const downloadMsg = exportFormat === 'both' ? 'file Markdown & CSV' : exportFormat === 'csv' ? 'file CSV' : 'file Markdown';
    if (isCancelled) {
      await updateState({ status: 'success', message: `Đã hủy! Đã tải ${downloadMsg} (${finalResults.length} jobs).`, progress: 100, isFinished: true, isError: false });
    } else {
      await updateState({ status: 'success', message: `Hoàn tất! Đã tải ${downloadMsg} (${finalResults.length} jobs).`, progress: 100, isFinished: true, isError: false });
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

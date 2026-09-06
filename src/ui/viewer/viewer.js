/**
 * Markdown Viewer Service & Controller
 * Cho phép đọc bảng Markdown kết quả quét ngầm hoặc mở file .md tùy ý trong tab riêng biệt
 */

let currentMarkdown = '';

document.addEventListener('DOMContentLoaded', async () => {
  const viewerContent = document.getElementById('viewerContent');
  const viewerEmptyState = document.getElementById('viewerEmptyState');
  const openFileBtn = document.getElementById('openFileBtn');
  const viewerFileInput = document.getElementById('viewerFileInput');
  const copyMdBtn = document.getElementById('copyMdBtn');
  const downloadMdBtn = document.getElementById('downloadMdBtn');

  function renderMarkdown(mdText) {
    if (!mdText || !mdText.trim()) {
      viewerEmptyState.classList.remove('hidden');
      viewerContent.classList.add('hidden');
      return;
    }
    currentMarkdown = mdText;
    viewerContent.innerHTML = window.marked ? window.marked.parse(mdText) : mdText;
    viewerContent.classList.remove('hidden');
    viewerEmptyState.classList.add('hidden');
  }

  // 1. Tự động load kết quả quét mới nhất từ storage
  const storage = await chrome.storage.local.get(['latestBulkMarkdown']);
  if (storage.latestBulkMarkdown) {
    renderMarkdown(storage.latestBulkMarkdown);
  } else {
    renderMarkdown('');
  }

  // 2. Mở file từ máy tính
  if (openFileBtn && viewerFileInput) {
    openFileBtn.addEventListener('click', () => {
      viewerFileInput.value = '';
      viewerFileInput.click();
    });

    viewerFileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        renderMarkdown(evt.target.result);
      };
      reader.readAsText(file);
    });
  }

  // 3. Copy Markdown thô
  if (copyMdBtn) {
    copyMdBtn.addEventListener('click', () => {
      if (!currentMarkdown) return;
      navigator.clipboard.writeText(currentMarkdown).then(() => {
        const originalText = copyMdBtn.textContent;
        copyMdBtn.textContent = '✅ Đã Copy';
        setTimeout(() => {
          copyMdBtn.textContent = originalText;
        }, 2000);
      });
    });
  }

  // 4. Tải file Markdown
  if (downloadMdBtn) {
    downloadMdBtn.addEventListener('click', () => {
      if (!currentMarkdown) return;
      const base64 = btoa(unescape(encodeURIComponent(currentMarkdown)));
      chrome.downloads.download({
        url: `data:text/markdown;base64,${base64}`,
        filename: 'ranked_jobs.md',
        saveAs: true
      });
    });
  }
});

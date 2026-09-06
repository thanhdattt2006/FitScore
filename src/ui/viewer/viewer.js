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
  const clearCacheBtn = document.getElementById('clearCacheBtn');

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

  // 2. Xóa cache kết quả cũ
  if (clearCacheBtn) {
    clearCacheBtn.addEventListener('click', async () => {
      await chrome.storage.local.remove(['latestBulkMarkdown', 'latestScanDate']);
      renderMarkdown('');
    });
  }

  // 3. Mở file từ máy tính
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
});

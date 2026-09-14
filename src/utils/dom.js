/**
 * DOM Utils
 * Xử lý HTML DOM trên trang tuyển dụng
 */

// Function to run in the context of the webpage to extract active tab JD
export function extractJobDescription() {
  // Ưu tiên các selector chứa nội dung JD cụ thể trên LinkedIn, TopCV, VietnamWorks, ITviec,...
  const jdSelectors = [
    '.jobs-description',
    '#job-details',
    '.jobs-description__content',
    '.job-description',
    '.job-detail',
    '.job-data',
    '.job_description',
    'article',
    '[data-automation="jobDescription"]',
    'main'
  ];

  let targetElement = null;
  for (const selector of jdSelectors) {
    const el = document.querySelector(selector);
    if (el && el.innerText && el.innerText.trim().length > 100) {
      targetElement = el;
      break;
    }
  }

  // Nếu tìm thấy vùng JD đặc thù thì ưu tiên lấy trực tiếp innerText sạch
  if (targetElement && targetElement.innerText && targetElement.innerText.trim().length > 100) {
    const cleanText = targetElement.innerText.replace(/\s+/g, ' ').trim();
    if (cleanText.length > 80) {
      return cleanText.substring(0, 4000);
    }
  }

  // Fallback quét từ body nếu không tìm được selector chuẩn
  const clone = document.body.cloneNode(true);
  const elementsToRemove = clone.querySelectorAll(
    'script, style, noscript, nav, footer, header, svg, img, button, input, iframe, [role="navigation"]'
  );
  elementsToRemove.forEach((el) => el.remove());

  let text = clone.innerText || clone.textContent || '';
  text = text.replace(/\s+/g, ' ').trim();

  return text.substring(0, 4000);
}

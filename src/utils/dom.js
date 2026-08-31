/**
 * DOM Utils
 * Xử lý HTML DOM
 */

// Function to run in the context of the webpage to extract active tab JD
export function extractJobDescription() {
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

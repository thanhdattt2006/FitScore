# Coding Conventions & Architecture

## 1. Clean Architecture (SOLID & DRY)
- Code must be split into logic modules: 
  - `src/api/` for external network calls (Gemini, LinkedIn).
  - `src/utils/` for helpers (DOM manipulation, Local Storage).
  - `src/ui/` for interface scripts and HTML templates.
- **Do not** write massive monolithic files. Any file exceeding 200 lines should be evaluated for refactoring.
- **Do not** duplicate code. Extract reusable logic into helper functions.

## 2. JavaScript Rules
- Always use **ES6 Modules** (`import` and `export`). Use `<script type="module">` in HTML.
- Avoid global variables. Encapsulate logic.
- Use `async/await` instead of raw Promises where possible for better readability.
- Handle all potential errors gracefully and present a friendly message on the UI.
- Use `chrome.storage.local` appropriately instead of raw `localStorage` when storing structural data.

## 3. UI/UX Rules
- Keep the UI lightweight. We do NOT use heavy icon libraries or SVG icons. Use simple semantic HTML and text, or system basic emojis only if absolutely necessary (but prefer plain text).
- Avoid inline styles. Use the centralized `src/assets/style.css` file.
- Do NOT use NPM packages (`node_modules`) in the production extension folder to keep the package size in the kilobyte range.

# Project Context

This is the **MatchCV** (also known as Quick ATS Job Tailor) Chrome Extension project.

## Project Goal
To evaluate how well a candidate's CV matches a job description (JD) using Gemini API, and to perform bulk scraping of LinkedIn jobs to evaluate match scores.

## Key Technologies
- **Vanilla JavaScript (ES6 Modules)**: We do not use React/Vue or Node.js logic directly in the extension. 
- **Vanilla CSS**: We use lightweight, plain CSS (`src/assets/style.css`). We do NOT use TailwindCSS or any heavy CSS framework to keep the extension ultra-lightweight.
- **Chrome Extension Manifest V3**: Strict adherence to V3 guidelines.
- **DOMParser**: Used instead of `cheerio` for extracting Job Descriptions since this runs directly in the browser environment.
- **Gemini API**: Core AI for ATS evaluation.

## Additional Rules
Please adhere to the coding conventions and commit rules outlined in the following files:
- Check `CONVENTION.md` for coding types and guidelines.
- Check `RULE.md` for our strict professional Git commit rules.

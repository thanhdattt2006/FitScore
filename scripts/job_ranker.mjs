import fs from 'fs';
import * as cheerio from 'cheerio';

// 1. Đọc API Key từ file key.json đã tạo trước đó
let GEMINI_API_KEY = process.env.GEMINI_API_KEY;
try {
  const keyData = JSON.parse(fs.readFileSync('key.json', 'utf8'));
  if (keyData.GEMINI_API_KEY && keyData.GEMINI_API_KEY !== 'YOUR_API_KEY_HERE') {
    GEMINI_API_KEY = keyData.GEMINI_API_KEY;
  }
} catch (e) {}

if (!GEMINI_API_KEY) {
  console.error("❌ Lỗi: Không tìm thấy API Key! Vui lòng điền key vào file key.json.");
  process.exit(1);
}

const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.7-flash:generateContent?key=${GEMINI_API_KEY}`;

// Profile cơ bản của bạn
const BASE_CV = `
Võ Cao Thành Đạt - Backend Developer
- Skills: Java, Spring Boot, MySQL, Redis, WebRTC, Docker, PHP (CI3/Laravel).
- Exp: Backend Intern at GSS (TRACER healthcare) - 15+ production data-integrity bugs fixed, CSV ingestion, permission logic.
- Projects: mitmit (Spring Boot, Redis, WebRTC real-time matching), Vietnote (Laravel, Docker, MySQL).
- English: Fluent communication (300+ international tours led).
`;

// Lấy danh sách jobs từ endpoint công khai của LinkedIn
async function searchLinkedInJobs(keywords, location, limit = 10, workplaceType = '') {
  let url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(location)}&start=0`;
  if (workplaceType) {
    url += `&f_WT=${encodeURIComponent(workplaceType)}`;
  }
  
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36' }
  });
  
  const html = await res.text();
  const $ = cheerio.load(html);
  const jobs = [];

  $('li').each((_, el) => {
    if (jobs.length >= limit) return;
    const title = $(el).find('.base-search-card__title').text().trim();
    const company = $(el).find('.base-search-card__subtitle').text().trim();
    const link = $(el).find('.base-card__full-link').attr('href')?.split('?')[0];
    const jobId = $(el).find('.base-card').attr('data-entity-urn')?.split(':').pop();

    if (title && link) {
      jobs.push({ title, company, link, jobId });
    }
  });

  return jobs;
}

// Lấy nội dung chi tiết của từng Job
async function getJobDetail(job) {
  if (!job.jobId) return job.title;
  try {
    const url = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${job.jobId}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36' }
    });
    const html = await res.text();
    const $ = cheerio.load(html);
    $('script, style').remove();
    return $('.show-more-less-html__markup').text().replace(/\s+/g, ' ').trim().slice(0, 3000);
  } catch {
    return job.title;
  }
}

// Gọi Gemini chấm điểm Match Score với JSON Schema
async function evaluateJob(job, jdText) {
  const prompt = `
  You are a strict, brutally honest, and objective Technical Recruiter.
  Evaluate the candidate's CV against this job posting with ZERO flattery and realistic expectations.
  Deduct points heavily if core required skills, technologies, frameworks, or experience levels are missing.
  A score of 80%+ is strictly reserved for candidates who fulfill all core requirements.
  If key tech stack components or required experience are absent, the score MUST be below 50%.
  
  [JD]:
  Title: ${job.title} at ${job.company}
  Description: ${jdText}
  
  [CV]:
  ${BASE_CV}
  `;

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              score: { type: "INTEGER", description: "Strict, objective match score from 0 to 100 without score inflation." },
              reason: { type: "STRING", description: "Brutally honest, concise summary in Vietnamese under 30 words explaining why (mention missing skills if score is low)." },
              matched_skills: { 
                type: "ARRAY", 
                items: { type: "STRING" },
                description: "Key skills from JD that the candidate actually possesses"
              },
              missing_skills: {
                type: "ARRAY",
                items: { type: "STRING" },
                description: "Critical skills or experience required by JD that are absent in CV"
              },
              core_gap: {
                type: "STRING",
                description: "The single biggest flaw or missing requirement causing score deduction in Vietnamese under 25 words"
              },
              action_advice: {
                type: "STRING",
                description: "Specific, actionable advice for the candidate to address gaps or prepare in Vietnamese under 25 words"
              }
            },
            required: ["score", "reason", "matched_skills", "missing_skills", "core_gap", "action_advice"]
          }
        }
      })
    });
    
    if (!res.ok) {
        throw new Error(`API Error: ${res.status}`);
    }
    const data = await res.json();
    const text = data.candidates[0].content.parts[0].text;
    return JSON.parse(text);
  } catch (err) {
    console.error("Lỗi phân tích Gemini:", err.message);
    return { score: 0, reason: "Lỗi phân tích", matched_skills: [], missing_skills: [], core_gap: "Lỗi kết nối", action_advice: "Kiểm tra lại mạng" };
  }
}

// Hàm đọc/ghi cache để chống trùng lặp
const CACHE_FILE = 'scanned_jobs.json';
function loadCache() {
  try { return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } 
  catch { return {}; }
}
function saveCache(cache) {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
}

// 4. Main Flow
async function main() {
  const KEYWORDS = "Fresher Java Developer";
  const LOCATION = "Ho Chi Minh"; // Hoặc "Hong Kong", "Singapore", "Worldwide"
  const WORKPLACE = "2"; // 1: On-site, 2: Remote, 3: Hybrid, "": All
  const LIMIT = 5; // Quét 5 jobs

  console.log(`[1/4] Đang quét danh sách job: "${KEYWORDS}" tại "${LOCATION}" (Workplace: ${WORKPLACE || 'All'})...`);
  const jobs = await searchLinkedInJobs(KEYWORDS, LOCATION, LIMIT, WORKPLACE);
  console.log(`-> Tìm thấy ${jobs.length} jobs.`);

  const rankedResults = [];
  const cache = loadCache();

  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    console.log(`[2/4] [${i + 1}/${jobs.length}] Đang xử lý: ${job.title} - ${job.company}...`);
    
    if (cache[job.jobId]) {
      console.log(`   -> Đã có trong Cache! Bỏ qua API để tiết kiệm Quota.`);
      rankedResults.push({ ...job, ...cache[job.jobId] });
      continue;
    }

    const jdText = await getJobDetail(job);
    const evalResult = await evaluateJob(job, jdText);

    const resultToSave = {
      score: evalResult.score,
      reason: evalResult.reason,
      matchedSkills: evalResult.matched_skills || evalResult.key_skills || [],
      missingSkills: evalResult.missing_skills || [],
      coreGap: evalResult.core_gap || evalResult.reason || "Không rõ",
      actionAdvice: evalResult.action_advice || "Chuẩn bị kỹ JD trước khi ứng tuyển"
    };

    rankedResults.push({ ...job, ...resultToSave });
    
    // Lưu ngay vào cache sau mỗi job
    cache[job.jobId] = resultToSave;
    saveCache(cache);

    // Sleep 4.1s tránh rate limit (15 request/minute)
    console.log(`   -> Xong! Đang nghỉ 4s tránh Google Rate Limit...`);
    await new Promise(r => setTimeout(r, 4100));
  }

  // Sắp xếp điểm giảm dần
  rankedResults.sort((a, b) => b.score - a.score);

  // Xuất file Markdown
  let mdContent = `# 🚀 Bảng Xếp Hạng Job Tương Thích (Target: ${LOCATION})\n\n`;
  mdContent += `*Cập nhật: ${new Date().toLocaleString()}*\n\n`;
  mdContent += `| Điểm Match | Vị Trí | Công Ty | Kỹ Năng Khớp | Điểm Thiếu Cụ Thể | Lỗ Hổng Lớn Nhất | Lời Khuyên Ứng Tuyển | Link |\n`;
  mdContent += `| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n`;

  rankedResults.forEach(j => {
    const scoreColor = j.score >= 80 ? '🔥' : j.score >= 60 ? '👍' : '❌';
    const matched = j.matchedSkills && j.matchedSkills.length ? j.matchedSkills.join(', ') : 'Chưa rõ';
    const missing = j.missingSkills && j.missingSkills.length ? j.missingSkills.join(', ') : 'Không đáng kể';
    mdContent += `| **${j.score}%** ${scoreColor} | ${j.title} | ${j.company} | ${matched} | ${missing} | ${j.coreGap} | ${j.actionAdvice} | [Apply Here](${j.link}) |\n`;
  });

  fs.writeFileSync('ranked_jobs.md', mdContent);
  console.log('\n[Xong] Đã xuất toàn bộ kết quả vào file: ranked_jobs.md');
}

main();

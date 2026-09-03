/**
 * Gemini API Service
 * Xử lý mọi thao tác gọi API đến Google Gemini
 */

export async function analyzeWithGemini(apiKey, jdText, currentCV, modelName) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

  const prompt = `
Bạn là một chuyên gia Nhân sự và ATS (Applicant Tracking System).
Dưới đây là thông tin Job Description (JD) được trích xuất từ trang tuyển dụng:
---
${jdText}
---

Và đây là thông tin CV của tôi:
---
${currentCV}
---

Hãy phân tích và trả về kết quả định dạng Markdown rõ ràng, gồm đúng 5 phần sau:
1. **Điểm Match Score**: (Đánh giá % độ khớp của CV so với JD).
2. **Top 5 từ khóa ATS**: (Quan trọng nhất từ JD).
3. **Profile Summary (gợi ý)**: (Viết lại đoạn tóm tắt hồ sơ dưới 40 từ, bám sát JD).
4. **Kinh nghiệm tinh chỉnh**: (Gợi ý 2-3 Bullet points kinh nghiệm được tinh chỉnh để match từ khóa của JD).
5. **Chuẩn bị phỏng vấn**: (Gợi ý 2-3 câu hỏi kỹ thuật hoặc lỗ hổng kiến thức cần chuẩn bị dựa theo JD).
`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.7,
      },
    }),
  });

  if (!response.ok) {
    const errorData = await response.json();
    throw new Error(
      errorData.error?.message ||
        'Lỗi kết nối đến Gemini API. Hãy kiểm tra lại API Key.',
    );
  }

  const data = await response.json();
  return data.candidates[0].content.parts[0].text;
}

export async function evaluateJobBulk(apiKey, job, jdText, currentCV, modelName, signal = null) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

  const prompt = `
  Analyze candidate fit for this job.
  
  [JD]:
  Title: ${job.title} at ${job.company}
  Description: ${jdText}
  
  [CV]:
  ${currentCV}
  `;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({ 
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              score: { type: "INTEGER", description: "Match score from 0 to 100" },
              reason: { type: "STRING", description: "Short summary why in Vietnamese under 30 words" },
              key_skills: { 
                type: "ARRAY", 
                items: { type: "STRING" },
                description: "Key skills required by the job"
              }
            },
            required: ["score", "reason", "key_skills"]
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
    return { score: 0, reason: "Lỗi phân tích: " + err.message, key_skills: [] };
  }
}

export async function cleanAndStructureCV(apiKey, rawText, modelName) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

  const prompt = `
Bạn là một AI chuyên xử lý dữ liệu hồ sơ (CV). Nhiệm vụ của bạn là dọn dẹp và tổ chức lại nội dung CV thô được trích xuất từ PDF.

Dữ liệu thô:
---
${rawText}
---

Hãy giải quyết theo các quy tắc sau:
1. Làm sạch văn bản (Clean Typography): Tự động phát hiện và nối các từ bị lỗi giãn cách khoảng trắng do trích xuất PDF (Ví dụ: "Đ ạ t" -> "Đạt", "Vi ệ t" -> "Việt", "P R O J E C T S" -> "PROJECTS").
2. Trung thực tuyệt đối: Chỉ trích xuất thông tin có trong văn bản, không tự suy diễn, không thêm bớt công nghệ hoặc số liệu không tồn tại.
3. Phân loại chính xác (Categorization): Gom nhóm chính xác thông tin cá nhân, kỹ năng, kinh nghiệm, dự án vào đúng trường.
4. Định dạng đầu ra: Chỉ trả về duy nhất chuỗi JSON hợp lệ, không giải thích mở đầu hay kết luận.

Cấu trúc JSON bắt buộc:
{
  "personal_info": { "name": "", "title": "", "contact": "" },
  "summary": "",
  "education": [],
  "experience": [
     { "role": "", "company": "", "duration": "", "details": "" }
  ],
  "projects": [
     { "name": "", "duration": "", "technologies": "", "details": "" }
  ],
  "skills": { "languages": "", "frameworks": "", "databases": "", "tools": "" }
}
`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json"
      }
    })
  });

  if (!response.ok) {
    throw new Error('Lỗi gọi API dọn dẹp CV: ' + response.status);
  }

  const data = await response.json();
  return data.candidates[0].content.parts[0].text;
}


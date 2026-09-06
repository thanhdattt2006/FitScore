/**
 * Gemini API Service
 * Xử lý mọi thao tác gọi API đến Google Gemini
 */

export async function analyzeWithGemini(apiKey, jdText, currentCV, modelName) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;

  const prompt = `
Bạn là một Giám đốc Tuyển dụng Kỹ thuật (Technical Recruiter) và chuyên gia ATS kỳ cựu, nổi tiếng là KHẮT KHE, TRUNG THỰC và CỰC KỲ KHÁCH QUAN.
Quy tắc vàng: TUYỆT ĐỐI KHÔNG NỊNH NỌT, KHÔNG TÂNG BỐC, KHÔNG DÙNG LỜI KHEN SÁO RỖNG. Đánh giá thực tế như một nhà tuyển dụng khắt khe đứng trước hàng trăm hồ sơ.

Dưới đây là thông tin Job Description (JD):
---
${jdText}
---

Và đây là thông tin CV của ứng viên:
---
${currentCV}
---

Hãy phân tích thẳng thắn và trả về kết quả định dạng Markdown gồm đúng 5 phần sau:
1. **Điểm Match Score**: [Số]% (Chấm điểm thực tế 0-100%. Nếu thiếu các công nghệ bắt buộc hoặc kinh nghiệm chưa tới, hãy thẳng tay trừ điểm nặng dưới 50%. Điểm >= 80% CHỈ dành cho ứng viên thực sự đáp ứng đầy đủ yêu cầu). Kèm 1 câu nhận xét thẳng thắn về cơ hội cạnh tranh thực tế của ứng viên.
2. **Kỹ năng đã đáp ứng (Matched Skills)**: Liệt kê các kỹ năng/công nghệ cốt lõi trong JD mà CV đã chứng minh được.
3. **Lỗ hổng & Kỹ năng còn thiếu (Skill Gaps)**: Vạch rõ các yêu cầu quan trọng trong JD mà CV chưa có hoặc còn yếu (đây là lý do chính khiến ứng viên có thể bị loại ở vòng ATS hoặc phỏng vấn).
4. **Gợi ý tinh chỉnh CV (Honest Tailoring)**: Gợi ý 2-3 bullet points kinh nghiệm bám sát những gì ứng viên ĐÃ LÀM để làm nổi bật từ khóa của JD, TUYỆT ĐỐI không bịa đặt kinh nghiệm giả.
5. **Dự đoán câu hỏi phỏng vấn hóc búa**: 2-3 câu hỏi kỹ thuật phỏng vấn sẽ xoáy sâu vào các điểm yếu hoặc lỗ hổng công nghệ của ứng viên để kiểm tra thực lực.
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
  You are a strict, brutally honest, and objective Technical Recruiter.
  Evaluate the candidate's CV against this job posting with ZERO flattery and realistic expectations.
  Deduct points heavily if core required skills, technologies, frameworks, or experience levels are missing.
  A score of 80%+ is strictly reserved for candidates who fulfill all core requirements.
  If key tech stack components or required experience are absent, the score MUST be below 50%.
  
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
    return { score: 0, reason: "Lỗi phân tích: " + err.message, matched_skills: [], missing_skills: [], core_gap: "Lỗi kết nối API", action_advice: "Kiểm tra lại kết nối hoặc API Key" };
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


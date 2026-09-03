<details open>
<summary>🇻🇳 <b>Tiếng Việt (Vietnamese)</b></summary>

<br>

# Quick ATS Job Tailor

**Quick ATS Job Tailor** là một tiện ích mở rộng trên Google Chrome (Chrome Extension) giúp bạn tự động đánh giá độ phù hợp (Match Score) giữa CV của bạn và mô tả công việc (JD) trên LinkedIn bằng sức mạnh của AI (Google Gemini). Ngoài ra, extension hỗ trợ tính năng **Bulk Scan** (Quét hàng loạt) để phân tích hàng chục công việc cùng lúc, tiết kiệm tối đa thời gian tìm việc.

## Hướng dẫn cài đặt và sử dụng

### 1. Tải dự án về máy (Clone Project)
Mở Terminal/Command Prompt và chạy lệnh sau để clone source code về máy:
```bash
git clone https://github.com/thanhdattt2006/FitScore.git
```
*(Nếu bạn tải file ZIP, hãy giải nén ra một thư mục riêng).*

### 2. Lấy API Key của Google Gemini (Miễn phí)
1. Truy cập vào trang web [Google AI Studio](https://aistudio.google.com/).
2. Đăng nhập bằng tài khoản Google của bạn.
3. Nhìn sang thanh menu bên trái, chọn mục **Get API key**.
4. Nhấn nút **Create API key** và sao chép chuỗi mã (API Key) vừa được tạo. Hãy giữ bí mật mã này.

### 3. Cài đặt tiện ích vào Chrome
1. Mở trình duyệt Chrome, gõ lên thanh địa chỉ (URL): `chrome://extensions/` và nhấn Enter.
2. Ở góc trên cùng bên phải, bật công tắc **Developer mode** (Chế độ dành cho nhà phát triển).
3. Sau khi bật, bạn sẽ thấy 3 nút mới xuất hiện ở góc trái. Nhấn vào nút **Load unpacked** (Tải tiện ích đã giải nén).
4. Tìm đến thư mục dự án bạn vừa clone về (thư mục chứa file `manifest.json`) và nhấn **Select Folder**. Tiện ích lúc này sẽ xuất hiện trong danh sách của Chrome.

### 4. Cấu hình và Bắt đầu sử dụng
1. Nhấn vào biểu tượng "mảnh ghép" (Extensions) trên góc phải Chrome và ghim (Pin) **Quick ATS Job Tailor** ra ngoài.
2. Mở tiện ích lên, dán **Gemini API Key** vừa copy ở bước 2 vào ô trống và nhấn **Test** để hệ thống kiểm tra.
3. Nhấn vào nút **⚙ Cài đặt CV** góc trên bên phải để dán nội dung CV (Tiếng Anh/Tiếng Việt) của bạn vào hệ thống.
4. **Cách dùng 1 (Single Scan):** Truy cập vào một bài đăng việc làm trên LinkedIn, mở tiện ích và nhấn **Quét JD & Phân tích**.
5. **Cách dùng 2 (Bulk Scan):** Ngay trong giao diện chính, nhập tên công việc (VD: React Developer), chọn bộ lọc thời gian/số lượng và nhấn **Quét Hàng Loạt**. Ngồi đợi AI làm việc và nhận file báo cáo so sánh (Markdown) tải về tự động.

</details>

---

<details>
<summary>🇬🇧 <b>English</b></summary>

<br>

# Quick ATS Job Tailor

**Quick ATS Job Tailor** is a Google Chrome Extension that automatically evaluates the Match Score between your Resume (CV) and a Job Description (JD) on LinkedIn using the power of AI (Google Gemini). Additionally, the extension supports a **Bulk Scan** feature to analyze dozens of jobs simultaneously, saving you massive amounts of job-hunting time.

## Installation & Usage Guide

### 1. Clone the Project
Open your Terminal/Command Prompt and run the following command to clone the source code:
```bash
git clone https://github.com/thanhdattt2006/FitScore.git
```
*(If you downloaded a ZIP file, extract it into a separate folder).*

### 2. Get a Google Gemini API Key (Free)
1. Visit the [Google AI Studio](https://aistudio.google.com/) website.
2. Sign in with your Google account.
3. On the left sidebar menu, click on **Get API key**.
4. Click the **Create API key** button and copy the generated API Key. Keep this key secret.

### 3. Install the Extension in Chrome
1. Open Google Chrome, type `chrome://extensions/` into the URL address bar, and hit Enter.
2. In the top right corner, toggle on **Developer mode**.
3. Once enabled, new buttons will appear in the top left. Click on **Load unpacked**.
4. Navigate to the project folder you just cloned (the one containing `manifest.json`) and click **Select Folder**. The extension will now appear in your Chrome extensions list.

### 4. Configuration and Usage
1. Click the "puzzle piece" (Extensions) icon in the top right of Chrome and pin **Quick ATS Job Tailor** to your toolbar.
2. Open the extension, paste your **Gemini API Key** from step 2 into the input field, and click **Test** to verify.
3. Click the **⚙ Cài đặt CV (Settings)** icon in the top right to paste your Resume/CV content.
4. **Usage 1 (Single Scan):** Navigate to a specific job posting on LinkedIn, open the extension, and click **Quét JD & Phân tích (Scan & Analyze)**.
5. **Usage 2 (Bulk Scan):** In the main popup, enter a job title (e.g., React Developer), select your preferred time/limit filters, and click **Quét Hàng Loạt (Bulk Scan)**. Sit back while the AI works and wait for the comparison report (Markdown) to automatically download.

</details>

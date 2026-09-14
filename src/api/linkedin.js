/**
 * LinkedIn API Service
 * Xử lý cào dữ liệu từ LinkedIn guest endpoints
 */

export async function searchLinkedInJobs(keywords, location, limit = 10, timeFilter = '', workplaceType = '', experienceLevel = '', signal = null) {
  const jobs = [];
  let start = 0;
  const maxPages = Math.ceil(limit / 10);

  for (let page = 0; page < maxPages; page++) {
    if (jobs.length >= limit) break;

    let url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(location)}&start=${start}`;
    
    if (timeFilter) {
      url += `&f_TPR=${encodeURIComponent(timeFilter)}`;
    }

    if (workplaceType) {
      url += `&f_WT=${encodeURIComponent(workplaceType)}`;
    }

    if (experienceLevel) {
      url += `&f_E=${encodeURIComponent(experienceLevel)}`;
    }
    
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) break;
      const html = await res.text();
      
      const listItems = html.split('<li');
      if (listItems.length <= 1) break; // Không còn kết quả
      
      let foundInPage = 0;
      for (let i = 1; i < listItems.length; i++) {
        if (jobs.length >= limit) break;
        const itemHtml = listItems[i];
        
        const titleMatch = itemHtml.match(/class="[^"]*base-search-card__title[^"]*"[^>]*>([\s\S]*?)<\/(?:h3|h4)>/);
        const title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '').trim() : '';
        
        const companyMatch = itemHtml.match(/class="[^"]*base-search-card__subtitle[^"]*"[^>]*>([\s\S]*?)<\/(?:h3|h4)>/);
        const company = companyMatch ? companyMatch[1].replace(/<[^>]+>/g, '').trim() : '';
        
        const linkMatch = itemHtml.match(/class="[^"]*base-card__full-link[^"]*"[^>]*href="([^"?]+)[^"]*"/);
        const link = linkMatch ? linkMatch[1].trim() : '';
        
        const urnMatch = itemHtml.match(/data-entity-urn="([^"]+)"/);
        const entityUrn = urnMatch ? urnMatch[1] : '';
        const jobId = entityUrn ? entityUrn.split(':').pop() : '';

        if (title && link) {
          // Tránh trùng lặp jobId
          if (!jobs.some(existing => existing.jobId && existing.jobId === jobId)) {
            jobs.push({ title, company, link, jobId });
            foundInPage++;
          }
        }
      }

      if (foundInPage === 0) break;
      start += 10;
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      break;
    }
  }

  return jobs;
}

export async function getJobDetail(job, signal = null) {
  if (!job.jobId) return job.title;
  try {
    const url = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${job.jobId}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return job.title;
    const html = await res.text();
    
    // 1. Tìm toàn bộ vùng section chứa JD
    let rawContent = '';
    const sectionMatch = html.match(/<section[^>]*class="[^"]*show-more-less-html[^"]*"[^>]*>([\s\S]*?)<\/section>/i);
    if (sectionMatch) {
      rawContent = sectionMatch[1];
    } else {
      const markupMatch = html.match(/class="[^"]*show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
      if (markupMatch) {
        rawContent = markupMatch[1];
      }
    }

    if (!rawContent) return job.title;

    let text = rawContent;
    text = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ');
    text = text.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ');
    text = text.replace(/<button\b[^<]*(?:(?!<\/button>)<[^<]*)*<\/button>/gi, ' ');
    text = text.replace(/<[^>]+>/g, ' ');
    text = text.replace(/\s+/g, ' ').trim();
    
    return text.substring(0, 4000) || job.title;
  } catch {
    return job.title;
  }
}

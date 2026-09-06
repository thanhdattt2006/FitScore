/**
 * LinkedIn API Service
 * Xử lý cào dữ liệu từ LinkedIn guest endpoints
 */

export async function searchLinkedInJobs(keywords, location, limit = 5, timeFilter = '', workplaceType = '', experienceLevel = '', signal = null) {
  let url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(location)}&start=0`;
  
  if (timeFilter) {
    url += `&f_TPR=${encodeURIComponent(timeFilter)}`;
  }

  if (workplaceType) {
    url += `&f_WT=${encodeURIComponent(workplaceType)}`;
  }

  if (experienceLevel) {
    url += `&f_E=${encodeURIComponent(experienceLevel)}`;
  }
  
  const res = await fetch(url, { signal });
  const html = await res.text();
  
  const jobs = [];
  const listItems = html.split('<li');
  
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
      jobs.push({ title, company, link, jobId });
    }
  }

  return jobs;
}

export async function getJobDetail(job, signal = null) {
  if (!job.jobId) return job.title;
  try {
    const url = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${job.jobId}`;
    const res = await fetch(url, { signal });
    const html = await res.text();
    
    const contentMatch = html.match(/class="[^"]*show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    if (!contentMatch) return job.title;
    
    let text = contentMatch[1];
    
    text = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ');
    text = text.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ');
    text = text.replace(/<[^>]+>/g, ' ');
    text = text.replace(/\s+/g, ' ').trim();
    
    return text.substring(0, 3000);
  } catch {
    return job.title;
  }
}

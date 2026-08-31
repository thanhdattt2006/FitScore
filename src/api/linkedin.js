/**
 * LinkedIn API Service
 * Xử lý cào dữ liệu từ LinkedIn guest endpoints
 */

export async function searchLinkedInJobs(keywords, location, limit = 5) {
  const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(keywords)}&location=${encodeURIComponent(location)}&start=0`;
  
  const res = await fetch(url);
  const html = await res.text();
  
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const jobs = [];

  const listItems = doc.querySelectorAll('li');
  for (let i = 0; i < listItems.length; i++) {
    if (jobs.length >= limit) break;
    const el = listItems[i];
    
    const titleEl = el.querySelector('.base-search-card__title');
    const companyEl = el.querySelector('.base-search-card__subtitle');
    const linkEl = el.querySelector('.base-card__full-link');
    const cardEl = el.querySelector('.base-card');

    const title = titleEl ? titleEl.textContent.trim() : '';
    const company = companyEl ? companyEl.textContent.trim() : '';
    const link = linkEl ? linkEl.getAttribute('href').split('?')[0] : '';
    const entityUrn = cardEl ? cardEl.getAttribute('data-entity-urn') : '';
    const jobId = entityUrn ? entityUrn.split(':').pop() : '';

    if (title && link) {
      jobs.push({ title, company, link, jobId });
    }
  }

  return jobs;
}

export async function getJobDetail(job) {
  if (!job.jobId) return job.title;
  try {
    const url = `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${job.jobId}`;
    const res = await fetch(url);
    const html = await res.text();
    
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    
    const elementsToRemove = doc.querySelectorAll('script, style');
    elementsToRemove.forEach(el => el.remove());
    
    const contentEl = doc.querySelector('.show-more-less-html__markup');
    if (!contentEl) return job.title;
    
    let text = contentEl.textContent || contentEl.innerText;
    return text.replace(/\s+/g, ' ').trim().substring(0, 3000);
  } catch {
    return job.title;
  }
}

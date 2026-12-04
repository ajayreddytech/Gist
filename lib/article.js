// Reads the readable text of a news article from its link. Best effort: returns "" when it cannot.
export async function fetchArticleText(url) {
  if (!url || !/^https?:\/\//.test(url)) return '';
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: { 'User-Agent': 'Gist/1.0 (news reader)', Accept: 'text/html' },
      redirect: 'follow',
    });
    if (!res.ok) return '';
    const html = await res.text();
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
    return text.slice(0, 6000);
  } catch {
    return '';
  }
}


// Fills in article text for many stories at once, within a time budget. Stories that time out keep their short text.
export async function enrichWithArticles(stories, { budgetMs = 12000, concurrency = 12 } = {}) {
  const deadline = Date.now() + budgetMs;
  const queue = stories.filter((s) => s.link);
  const worker = async () => {
    while (queue.length && Date.now() < deadline) {
      const s = queue.shift();
      s.articleText = await fetchArticleText(s.link);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  return stories;
}

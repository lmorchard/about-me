import Parser from 'rss-parser';
import * as cheerio from 'cheerio';

const cmp = (a, b) => a.localeCompare(b);

function extractThumbnail(item) {
  // Check enclosure
  if (item.enclosure?.url) {
    return item.enclosure.url;
  }
  // Check media content / media:thumbnail
  if (item['media:content']?.$.url) {
    return item['media:content'].$.url;
  }
  if (item['media:thumbnail']?.$.url) {
    return item['media:thumbnail'].$.url;
  }
  // Check HTML in content:encoded or description for first <img>
  const htmlContent = item['content:encoded'] || item.content || item.description || '';
  if (htmlContent) {
    const $ = cheerio.load(htmlContent);
    const imgSrc = $('img').first().attr('src');
    if (imgSrc) {
      return imgSrc;
    }
  }
  return '';
}

export default async function fetchData(config) {
  const { siteTitle, baseURL, indexURL, feedURL = `${baseURL}/index.rss` } = config;
  const maxPosts = config.maxPosts || 15;

  // Try JSON first if configured
  if (indexURL) {
    try {
      const resp = await fetch(indexURL);
      if (resp.ok) {
        const contentType = resp.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const posts = await resp.json();
          if (Array.isArray(posts)) {
            return {
              siteTitle,
              baseURL,
              posts: posts
                .slice(0, maxPosts)
                .sort((b, a) => cmp(a.date || '', b.date || ''))
                .map(({ title, summary, thumbnail, date, path }) => ({
                  title,
                  summary,
                  thumbnail,
                  date,
                  url: `${baseURL}/${path}`,
                })),
            };
          }
        }
      }
    } catch (_err) {
      // Fallback to RSS feed below
    }
  }

  // Fallback to RSS feed
  const parser = new Parser();
  try {
    const feed = await parser.parseURL(feedURL);
    const posts = (feed.items || [])
      .slice(0, maxPosts)
      .map((item) => {
        const title = item.title || '';
        const url = item.link || '';
        const date = item.isoDate || item.pubDate || '';
        const summary = item.contentSnippet || item.summary || '';
        const thumbnail = extractThumbnail(item);
        return {
          title,
          summary,
          thumbnail,
          date,
          url,
        };
      });

    return {
      siteTitle,
      baseURL,
      posts,
    };
  } catch (err) {
    console.error(`Failed to fetch blog feed from ${feedURL}:`, err.message);
    return {
      siteTitle,
      baseURL,
      posts: [],
      error: err.message,
    };
  }
}

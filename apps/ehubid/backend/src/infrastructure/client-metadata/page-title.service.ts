import { logger } from '../logger/index.js';

// Auto-detects a relying-party client's human-readable display name by fetching
// its homepage and reading the server-rendered <title> tag — works for any
// framework that renders <title> in the initial HTML (Next.js metadata, plain
// SSR templates, etc.), not just Next.js. Falls back silently (returns null)
// on network failure, timeout, or a missing/empty <title>.

const FETCH_TIMEOUT_MS = 3_000;
const MAX_BYTES_TO_SCAN = 65_536;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CacheEntry {
  title: string | null;
  fetchedAt: number;
}

const titleCache = new Map<string, CacheEntry>();

const decodeHtmlEntities = (value: string): string =>
  value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');

const extractTitle = (html: string): string | null => {
  const match = /<title[^>]*>([^<]*)<\/title>/i.exec(html);
  if (match === null) {
    return null;
  }

  const title = decodeHtmlEntities(match[1] ?? '').trim();
  return title.length > 0 ? title : null;
};

const readHeadWithCap = async (response: Response): Promise<string> => {
  const reader = response.body?.getReader();
  if (reader === undefined) {
    return '';
  }

  const decoder = new TextDecoder();
  let receivedBytes = 0;
  let text = '';

  try {
    while (receivedBytes < MAX_BYTES_TO_SCAN) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      receivedBytes += value.byteLength;
      text += decoder.decode(value, { stream: true });

      if (/<\/title>/i.test(text)) {
        break;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  return text;
};

const fetchTitleOnce = async (url: string): Promise<string | null> => {
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal, redirect: 'follow' });
    if (!response.ok) {
      return null;
    }

    const html = await readHeadWithCap(response);
    return extractTitle(html);
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutHandle);
  }
};

// In this project's local dev setup, ehubid's backend runs inside
// Docker while relying-party apps (e.g. thuvienso-thieutoan) run directly on
// the host — so "localhost"/"127.0.0.1" from inside the container doesn't
// reach them. Retry via Docker Desktop's host.docker.internal in that case;
// this is a no-op fallback path in production, where clients use real domains.
const toHostDockerInternal = (originUrl: string): string | null => {
  try {
    const parsed = new URL(originUrl);
    if (parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') {
      return null;
    }

    parsed.hostname = 'host.docker.internal';
    return parsed.toString();
  } catch {
    return null;
  }
};

export const fetchClientDisplayName = async (originUrl: string): Promise<string | null> => {
  const cached = titleCache.get(originUrl);
  if (cached !== undefined && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.title;
  }

  let title = await fetchTitleOnce(originUrl);

  if (title === null) {
    const dockerFallbackUrl = toHostDockerInternal(originUrl);
    if (dockerFallbackUrl !== null) {
      title = await fetchTitleOnce(dockerFallbackUrl);
    }
  }

  titleCache.set(originUrl, { title, fetchedAt: Date.now() });

  if (title === null) {
    logger.debug('Could not auto-detect client display name from page title.', {
      module: 'client-metadata',
      operation: 'fetchClientDisplayName',
    });
  }

  return title;
};

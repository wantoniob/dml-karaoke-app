import { normalizeText } from '../utils/text';

export interface ExternalLyricsLinks {
  google: string;
  letrasCom: string;
  genius: string;
}

export interface LyricsResult {
  found: boolean;
  lyrics: string | null;
  source: 'LRCLIB' | 'Lyrics.ovh' | null;
  matchedTitle?: string;
  matchedArtist?: string;
  externalLinks: ExternalLyricsLinks;
}

interface LrcLibRecord {
  id?: number;
  trackName?: string;
  artistName?: string;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
  instrumental?: boolean;
}

const sessionCache = new Map<string, LyricsResult>();

function cleanQueryPart(value: string): string {
  return value
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(feat\.?|ft\.?|featuring)\b.*/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripLrcTimestamps(synced: string): string {
  return synced
    .split('\n')
    .map((line) => line.replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*/g, '').trimEnd())
    .join('\n')
    .trim();
}

function extractLyricsText(record: LrcLibRecord | null | undefined): string | null {
  if (!record) return null;
  if (record.plainLyrics && record.plainLyrics.trim().length > 20) {
    return record.plainLyrics.trim();
  }
  if (record.syncedLyrics && record.syncedLyrics.trim().length > 20) {
    const stripped = stripLrcTimestamps(record.syncedLyrics);
    if (stripped.length > 20) return stripped;
  }
  return null;
}

export function buildExternalLyricsLinks(title: string, artist: string): ExternalLyricsLinks {
  const cleanTitle = title.trim();
  const cleanArtist = artist.trim();
  const googleQuery = encodeURIComponent(`letra ${cleanTitle} ${cleanArtist}`);
  const letrasQuery = encodeURIComponent(`${cleanTitle} ${cleanArtist}`);
  const geniusQuery = encodeURIComponent(`${cleanTitle} ${cleanArtist}`);

  return {
    google: `https://www.google.com/search?q=${googleQuery}`,
    letrasCom: `https://www.letras.com/?q=${letrasQuery}`,
    genius: `https://genius.com/search?q=${geniusQuery}`,
  };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 7000, signal?: AbortSignal): Promise<T | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      window.clearTimeout(timer);
      return null;
    }
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function scoreCandidate(record: LrcLibRecord, targetTitle: string, targetArtist: string): number {
  const recTitle = normalizeText(record.trackName || '');
  const recArtist = normalizeText(record.artistName || '');
  const normTitle = normalizeText(targetTitle);
  const normArtist = normalizeText(targetArtist);

  if (!extractLyricsText(record)) return -1;

  let score = 0;

  if (recTitle === normTitle) score += 60;
  else if (recTitle.includes(normTitle) || normTitle.includes(recTitle)) score += 35;
  else {
    const titleTokens = normTitle.split(/\s+/).filter((t) => t.length > 1);
    const matched = titleTokens.filter((t) => recTitle.includes(t)).length;
    if (titleTokens.length > 0) {
      score += Math.round((matched / titleTokens.length) * 30);
    }
  }

  if (normArtist) {
    if (recArtist === normArtist) score += 50;
    else if (recArtist.includes(normArtist) || normArtist.includes(recArtist)) score += 32;
    else {
      const artistTokens = normArtist.split(/\s+/).filter((t) => t.length > 1);
      const matched = artistTokens.filter((t) => recArtist.includes(t)).length;
      if (artistTokens.length > 0) {
        score += Math.round((matched / artistTokens.length) * 24);
      }
    }
  }

  // Prefer non-karaoke/original plainLyrics when scores tie
  if (record.plainLyrics && record.plainLyrics.trim().length > 20) score += 3;

  return score;
}

async function searchLrcLib(
  title: string,
  artist: string,
  signal?: AbortSignal
): Promise<{ lyrics: string; matchedTitle?: string; matchedArtist?: string } | null> {
  const cleanTitle = cleanQueryPart(title);
  const cleanArtist = cleanQueryPart(artist);

  // 1. Exact lookup on LRCLIB
  const exactParams = new URLSearchParams({
    track_name: cleanTitle || title,
    artist_name: cleanArtist || artist,
  });
  const exact = await fetchJsonWithTimeout<LrcLibRecord>(
    `https://lrclib.net/api/get?${exactParams.toString()}`,
    6500,
    signal
  );
  const exactLyrics = extractLyricsText(exact);
  if (exactLyrics) {
    return {
      lyrics: exactLyrics,
      matchedTitle: exact?.trackName,
      matchedArtist: exact?.artistName,
    };
  }

  if (signal?.aborted) return null;

  // 2. Structured search on LRCLIB (tolerates accents, case, punctuation differences)
  const searchParams = new URLSearchParams({
    track_name: cleanTitle || title,
    artist_name: cleanArtist || artist,
  });
  let candidates = await fetchJsonWithTimeout<LrcLibRecord[]>(
    `https://lrclib.net/api/search?${searchParams.toString()}`,
    6500,
    signal
  );

  // 3. Broader free-text search on LRCLIB if structured search yielded nothing usable
  if (!Array.isArray(candidates) || candidates.every((c) => !extractLyricsText(c))) {
    if (signal?.aborted) return null;
    const broadParams = new URLSearchParams({
      q: `${cleanTitle || title} ${cleanArtist || artist}`.trim(),
    });
    candidates = await fetchJsonWithTimeout<LrcLibRecord[]>(
      `https://lrclib.net/api/search?${broadParams.toString()}`,
      6500,
      signal
    );
  }

  if (Array.isArray(candidates) && candidates.length > 0) {
    let best: LrcLibRecord | null = null;
    let bestScore = -1;
    for (const item of candidates) {
      const s = scoreCandidate(item, cleanTitle || title, cleanArtist || artist);
      if (s > bestScore) {
        bestScore = s;
        best = item;
      }
    }

    // Require a reasonable relevance threshold so we don't show a completely unrelated song
    if (best && bestScore >= 38) {
      const bestLyrics = extractLyricsText(best);
      if (bestLyrics) {
        return {
          lyrics: bestLyrics,
          matchedTitle: best.trackName,
          matchedArtist: best.artistName,
        };
      }
    }
  }

  return null;
}

async function searchLyricsOvh(
  title: string,
  artist: string,
  signal?: AbortSignal
): Promise<string | null> {
  const cleanTitle = cleanQueryPart(title) || title;
  const cleanArtist = cleanQueryPart(artist) || artist;
  if (!cleanTitle || !cleanArtist) return null;

  const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTitle)}`;
  const data = await fetchJsonWithTimeout<{ lyrics?: string }>(url, 6000, signal);
  if (data?.lyrics && data.lyrics.trim().length > 20) {
    // Clean occasional "Paroles de la chanson ..." prefix returned by lyrics.ovh
    return data.lyrics
      .replace(/^Paroles de la chanson .*?\r?\n/i, '')
      .replace(/\r\n/g, '\n')
      .trim();
  }
  return null;
}

export async function fetchSongLyrics(
  title: string,
  artist: string,
  options?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<LyricsResult> {
  const cacheKey = `${normalizeText(title)}::${normalizeText(artist)}`;
  const externalLinks = buildExternalLyricsLinks(title, artist);

  if (!options?.forceRefresh && sessionCache.has(cacheKey)) {
    return sessionCache.get(cacheKey)!;
  }

  // Primary: LRCLIB (free, fast, great Spanish + English coverage)
  const lrcHit = await searchLrcLib(title, artist, options?.signal);
  if (lrcHit) {
    const result: LyricsResult = {
      found: true,
      lyrics: lrcHit.lyrics,
      source: 'LRCLIB',
      matchedTitle: lrcHit.matchedTitle,
      matchedArtist: lrcHit.matchedArtist,
      externalLinks,
    };
    sessionCache.set(cacheKey, result);
    return result;
  }

  if (options?.signal?.aborted) {
    return { found: false, lyrics: null, source: null, externalLinks };
  }

  // Secondary: Lyrics.ovh (free public fallback)
  const ovhLyrics = await searchLyricsOvh(title, artist, options?.signal);
  if (ovhLyrics) {
    const result: LyricsResult = {
      found: true,
      lyrics: ovhLyrics,
      source: 'Lyrics.ovh',
      externalLinks,
    };
    sessionCache.set(cacheKey, result);
    return result;
  }

  const notFound: LyricsResult = {
    found: false,
    lyrics: null,
    source: null,
    externalLinks,
  };
  if (!options?.signal?.aborted) {
    sessionCache.set(cacheKey, notFound);
  }
  return notFound;
}

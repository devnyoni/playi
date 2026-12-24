import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Strictly server-side upstream endpoint — never sent to client or exposed in errors.
const DEFAULT_MUSIC_ENDPOINT = ['https://api.', 'sila', 'tech.site/downloader/play'].join('');
const UPSTREAM_MUSIC_URL = (process.env.MUSIC_API_URL || '').trim() || DEFAULT_MUSIC_ENDPOINT;

interface CachedMedia {
  url: string;
  title: string;
  artist: string;
  filename: string;
  createdAt: number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const mediaCache = new Map<string, CachedMedia>();
const MAX_CACHE_ENTRIES = 500;
const CACHE_TTL_MS = 45 * 60 * 1000;

const rateLimits = new Map<string, RateBucket>();
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 40;

function pruneCaches(): void {
  const now = Date.now();
  for (const [token, entry] of mediaCache) {
    if (now - entry.createdAt > CACHE_TTL_MS) {
      mediaCache.delete(token);
    }
  }
  if (mediaCache.size > MAX_CACHE_ENTRIES) {
    const entriesToRemove = mediaCache.size - MAX_CACHE_ENTRIES;
    let removed = 0;
    for (const key of mediaCache.keys()) {
      mediaCache.delete(key);
      removed += 1;
      if (removed >= entriesToRemove) break;
    }
  }
  for (const [ip, bucket] of rateLimits) {
    if (now > bucket.resetAt) {
      rateLimits.delete(ip);
    }
  }
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const bucket = rateLimits.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateLimits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  bucket.count += 1;
  return bucket.count > RATE_MAX_REQUESTS;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    const ipType = net.isIP(host);
    if (ipType === 4) {
      const parts = host.split('.').map(Number);
      if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return false;
      if (parts[0] === 169 && parts[1] === 254) return false;
      if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return false;
      if (parts[0] === 192 && parts[1] === 168) return false;
    } else if (ipType === 6) {
      if (host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function stripUpstreamBranding(value: string): string {
  return value
    .replace(/sila\s*tech/gi, '')
    .replace(/silatech/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeFilename(title: string): string {
  const cleaned = stripUpstreamBranding(title)
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 96);
  return `${cleaned || 'nyoni-play-track'}.mp3`;
}

function makeStableTrackId(rawSource: string, title: string, artist: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${rawSource}|${title}|${artist}`)
    .digest('hex')
    .slice(0, 18);
  return `np_${hash}`;
}

function splitArtistTitle(rawTitle: string, rawChannel: string): { title: string; artist: string } {
  const cleanTitle = stripUpstreamBranding(rawTitle || 'Wimbo Usio na Jina');
  const cleanChannel = stripUpstreamBranding(rawChannel || '');
  if (cleanTitle.includes(' - ')) {
    const [maybeArtist, ...rest] = cleanTitle.split(' - ');
    const joinedTitle = rest.join(' - ').trim();
    if (maybeArtist.trim() && joinedTitle) {
      return {
        artist: (cleanChannel || maybeArtist.trim()).slice(0, 120),
        title: joinedTitle.slice(0, 180),
      };
    }
  }
  return {
    title: cleanTitle.slice(0, 180),
    artist: (cleanChannel || 'Msanii').slice(0, 120),
  };
}

function extractVideoId(sourceUrl: string): string | null {
  try {
    const parsed = new URL(sourceUrl);
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
    }
  } catch {
    return null;
  }
  return null;
}

async function checkAudioAvailable(url: string): Promise<boolean> {
  if (!isSafeHttpUrl(url)) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Range: 'bytes=0-1',
        'User-Agent': 'Mozilla/5.0',
      },
      signal: controller.signal,
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const ok =
      (res.status === 200 || res.status === 206) &&
      !contentType.includes('text/html') &&
      !contentType.includes('text/plain');
    if (res.body) {
      await res.body.cancel().catch(() => undefined);
    }
    return ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveTrackUpstream(query: string): Promise<{
  id: string;
  title: string;
  artist: string;
  duration: string;
  thumbnail: string;
  token: string;
  query: string;
  audioAvailable: boolean;
  embedId: string | null;
} | null> {
  if (!isSafeHttpUrl(UPSTREAM_MUSIC_URL)) {
    return null;
  }

  const endpoint = new URL(UPSTREAM_MUSIC_URL);
  endpoint.searchParams.set('q', query);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const response = await fetch(endpoint.toString(), {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'nyoni-play/1.0',
      },
    });

    if (!response.ok) {
      return null;
    }

    const payload = (await response.json()) as {
      success?: boolean;
      result?: {
        title?: string;
        channel?: string;
        duration?: string;
        thumbnail?: string;
        source?: string;
        download?: string;
      };
    };

    const result = payload?.result;
    if (!payload?.success || !result) {
      return null;
    }

    const downloadUrl =
      typeof result.download === 'string' && isSafeHttpUrl(result.download)
        ? result.download
        : '';
    const embedId = typeof result.source === 'string' ? extractVideoId(result.source) : null;

    if (!downloadUrl && !embedId) {
      return null;
    }

    const { title, artist } = splitArtistTitle(
      typeof result.title === 'string' ? result.title : query,
      typeof result.channel === 'string' ? result.channel : ''
    );
    const duration =
      typeof result.duration === 'string' && result.duration.trim()
        ? result.duration.trim().slice(0, 20)
        : '—';
    const thumbnail =
      typeof result.thumbnail === 'string' && isSafeHttpUrl(result.thumbnail)
        ? result.thumbnail.slice(0, 500)
        : '';

    const audioAvailable = downloadUrl ? await checkAudioAvailable(downloadUrl) : false;

    const token = crypto.randomBytes(24).toString('base64url');
    const filename = sanitizeFilename(`${artist} - ${title}`);

    if (downloadUrl) {
      pruneCaches();
      mediaCache.set(token, {
        url: downloadUrl,
        title,
        artist,
        filename,
        createdAt: Date.now(),
      });
    }

    const id = makeStableTrackId(result.source || result.title || query, title, artist);
    return {
      id,
      title,
      artist,
      duration,
      thumbnail,
      token,
      query: query.slice(0, 140),
      audioAvailable,
      embedId,
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function pipeAudioFromCache(
  token: string,
  req: Request,
  res: Response,
  asDownload: boolean
): Promise<void> {
  pruneCaches();
  const cached = mediaCache.get(token);
  if (!cached || !isSafeHttpUrl(cached.url)) {
    res.status(404).json({
      success: false,
      error: 'Kiungo cha wimbo kimeisha muda. Tafadhali tafuta wimbo tena.',
    });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  req.on('close', () => {
    controller.abort();
  });

  try {
    const upstreamHeaders: Record<string, string> = {
      'User-Agent': 'nyoni-play/1.0',
    };
    const rangeHeader = req.headers.range;
    if (!asDownload && typeof rangeHeader === 'string' && /^bytes=\d*-\d*$/.test(rangeHeader)) {
      upstreamHeaders.Range = rangeHeader;
    }

    const upstreamRes = await fetch(cached.url, {
      method: 'GET',
      headers: upstreamHeaders,
      signal: controller.signal,
    });

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      res.status(502).json({
        success: false,
        error: 'Imeshindikana kupakia sauti kwa sasa. Jaribu tena baada ya sekunde chache.',
      });
      return;
    }

    res.status(upstreamRes.status === 206 ? 206 : 200);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const contentLength = upstreamRes.headers.get('content-length');
    if (contentLength && /^\d+$/.test(contentLength)) {
      res.setHeader('Content-Length', contentLength);
    }
    const contentRange = upstreamRes.headers.get('content-range');
    if (contentRange && /^bytes \d+-\d+\/(\d+|\*)$/.test(contentRange)) {
      res.setHeader('Content-Range', contentRange);
    }

    if (asDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="${cached.filename}"`);
      res.setHeader('Cache-Control', 'no-store');
    } else {
      res.setHeader('Cache-Control', 'private, max-age=600');
    }

    if (!upstreamRes.body) {
      res.end();
      return;
    }

    const reader = upstreamRes.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (res.destroyed || res.writableEnded) {
        await reader.cancel();
        break;
      }
      if (value) {
        res.write(Buffer.from(value));
      }
    }
    if (!res.writableEnded) {
      res.end();
    }
  } catch {
    if (!res.headersSent) {
      res.status(502).json({
        success: false,
        error: 'Huduma ya sauti haikupatikana kwa sasa. Tafadhali jaribu tena.',
      });
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.get('/api/music/health', (_req, res) => {
    res.json({ ok: true, app: 'nyoni-play' });
  });

  app.get('/api/music/play', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        success: false,
        error: 'Maombi mengi kwa wakati mmoja. Tafadhali subiri kidogo.',
      });
      return;
    }

    const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
    const query = rawQ.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!query) {
      res.status(400).json({
        success: false,
        error: 'Andika jina la wimbo au msanii kwanza.',
      });
      return;
    }

    try {
      const track = await resolveTrackUpstream(query);
      if (!track) {
        res.status(404).json({
          success: false,
          error: 'Wimbo haujapatikana. Jaribu kuandika jina la wimbo na msanii kwa usahihi.',
        });
        return;
      }

      res.json({
        success: true,
        provider: 'nyoni-play',
        track,
      });
    } catch {
      res.status(502).json({
        success: false,
        error: 'Imeshindikana kutafuta wimbo kwa sasa. Tafadhali jaribu tena.',
      });
    }
  });

  app.get('/api/music/stream/:token', async (req, res) => {
    const token = req.params.token;
    if (!token || !/^[a-zA-Z0-9_-]{16,64}$/.test(token)) {
      res.status(400).json({ success: false, error: 'Kiungo si sahihi.' });
      return;
    }
    await pipeAudioFromCache(token, req, res, false);
  });

  app.get('/api/music/download/:token', async (req, res) => {
    const token = req.params.token;
    if (!token || !/^[a-zA-Z0-9_-]{16,64}$/.test(token)) {
      res.status(400).json({ success: false, error: 'Kiungo si sahihi.' });
      return;
    }
    await pipeAudioFromCache(token, req, res, true);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distAssets = path.resolve(distDir, 'src/assets');
    if (fs.existsSync(distAssets)) {
      app.use('/src/assets', express.static(distAssets));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`nyoni-play server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start nyoni-play server:', err);
  process.exit(1);
});

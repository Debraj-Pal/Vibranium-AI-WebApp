import type { IncomingMessage, ServerResponse } from 'http';
import app from '../server.ts';

function normalizeApiRequestUrl(
  req: IncomingMessage & { url?: string; query?: Record<string, string | string[]> }
) {
  const headers = req.headers || {};
  const originalUri =
    (headers['x-vercel-original-uri'] as string) ||
    (headers['x-forwarded-uri'] as string) ||
    (headers['x-rewrite-url'] as string);

  if (originalUri && originalUri.startsWith('/api')) {
    req.url = originalUri;
    return;
  }

  if (req.url && req.url.startsWith('/api/') && !req.url.startsWith('/api/index')) {
    return;
  }

  // Reconstruct from catch-all [...path] query parameter if Vercel stripped the prefix
  const pathParam = req.query?.path;
  if (pathParam) {
    const joined = Array.isArray(pathParam) ? pathParam.join('/') : pathParam;
    const rawUrl = req.url || '';
    const qIdx = rawUrl.indexOf('?');
    const searchParams = new URLSearchParams(qIdx >= 0 ? rawUrl.slice(qIdx + 1) : '');
    searchParams.delete('path');
    const qs = searchParams.toString();
    req.url = `/api/${joined}${qs ? `?${qs}` : ''}`;
    return;
  }

  if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? req.url : `/${req.url}`}`;
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  normalizeApiRequestUrl(req as any);
  return app(req as any, res as any);
}

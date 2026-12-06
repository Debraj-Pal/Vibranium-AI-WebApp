import type { IncomingMessage, ServerResponse } from 'http';
import app from '../server.ts';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const headers = req.headers || {};
  const originalUri =
    (headers['x-vercel-original-uri'] as string) ||
    (headers['x-forwarded-uri'] as string) ||
    (headers['x-rewrite-url'] as string);

  if (originalUri && originalUri.startsWith('/api')) {
    req.url = originalUri;
  } else if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? req.url : `/${req.url}`}`;
  }

  return app(req as any, res as any);
}

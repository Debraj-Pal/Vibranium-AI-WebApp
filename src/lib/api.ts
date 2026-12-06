/**
 * Resolves the primary API endpoint URL.
 */
export function getApiUrl(endpoint: string): string {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  
  // Custom server override if declared
  const customServer = (import.meta as any).env?.VITE_API_SERVER_URL;
  if (customServer && typeof customServer === 'string' && customServer.trim() !== '') {
    const cleanServer = customServer.endsWith('/') ? customServer.slice(0, -1) : customServer;
    return `${cleanServer}${cleanEndpoint}`;
  }

  // All API requests route to same-origin /api endpoints
  return cleanEndpoint;
}

/**
 * Safe fetch wrapper that guarantees API responses are valid JSON,
 * preventing HTML index.html fallback leaks from causing JSON parse crashes.
 */
export async function safeApiFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const primaryUrl = getApiUrl(cleanEndpoint);

  try {
    const res = await fetch(primaryUrl, options);
    
    // Check if the response returned an HTML document or non-JSON error page (e.g. Vite SPA fallback, Vercel 500/404)
    const contentType = res.headers.get('content-type') || '';
    if (cleanEndpoint.startsWith('/api') && !contentType.includes('application/json')) {
      const rawText = await res.text().catch(() => '');
      const isHtml = contentType.includes('text/html') || rawText.trim().startsWith('<');
      if (isHtml) {
        console.warn(`[safeApiFetch] Intercepted unexpected HTML response (${res.status}) from ${primaryUrl}.`);
        return new Response(
          JSON.stringify({
            error: `Backend server communication issue (HTTP ${res.status}): Endpoint returned an HTML page instead of JSON. Please verify deployment & try again.`
          }),
          {
            status: res.ok ? 502 : res.status,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      }

      if (!res.ok) {
        const snippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 180);
        console.warn(`[safeApiFetch] Intercepted non-JSON error (${res.status}) from ${primaryUrl}: ${snippet}`);
        return new Response(
          JSON.stringify({
            error: snippet ? `Backend error (HTTP ${res.status}): ${snippet}` : `Backend returned HTTP ${res.status}.`
          }),
          {
            status: res.status,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      }
    }

    return res;
  } catch (err: any) {
    console.error(`[safeApiFetch] Network error for ${primaryUrl}:`, err);
    return new Response(
      JSON.stringify({
        error: err?.message || "Failed to communicate with backend server."
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}

/**
 * Returns a valid public HTTP origin for generating shareable chat links across Web & Mobile apps.
 */
export function getPublicOrigin(): string {
  if (typeof window !== 'undefined' && window.location.origin) {
    return window.location.origin;
  }
  return '';
}

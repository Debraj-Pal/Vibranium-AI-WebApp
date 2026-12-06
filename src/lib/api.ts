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
    
    // Check if the response returned an HTML document (e.g. Vite SPA fallback or 404 page)
    const contentType = res.headers.get('content-type') || '';
    if (cleanEndpoint.startsWith('/api') && contentType.includes('text/html')) {
      console.warn(`[safeApiFetch] Intercepted unexpected HTML response from ${primaryUrl} for API endpoint.`);
      return new Response(
        JSON.stringify({
          error: `Backend server communication issue: Endpoint returned an HTML page instead of JSON. Please try again in a moment.`
        }),
        {
          status: 502,
          headers: { 'Content-Type': 'application/json' }
        }
      );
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

/**
 * Shared /api proxy handler for both Cloudflare Workers and Cloudflare Pages Functions.
 * Proxies /api requests to Google Apps Script Web App URL (env.GAS_WEBAPP_URL)
 * so the React SPA avoids CORS preflight issues and 302 redirect latency.
 */
export async function handleApiRequest(request, env) {
  const url = new URL(request.url);

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      },
    });
  }

  const gasUrl = env?.GAS_WEBAPP_URL;
  if (!gasUrl) {
    return new Response(
      JSON.stringify({
        ok: false,
        error:
          'GAS_WEBAPP_URL belum dikonfigurasi pada Cloudflare environment (Settings -> Variables and Secrets).',
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }

  const targetUrl = new URL(gasUrl);
  url.searchParams.forEach((value, key) => {
    targetUrl.searchParams.set(key, value);
  });

  const body =
    request.method === 'GET' || request.method === 'HEAD' ? undefined : await request.text();

  const upstream = await fetch(targetUrl.toString(), {
    method: request.method,
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body,
    redirect: 'follow',
  });

  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};

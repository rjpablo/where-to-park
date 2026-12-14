// 301 to the same path and query on the new origin. deploy.sh writes ./target.ts
// (gitignored) because EAS server functions do not inline EXPO_PUBLIC_* values.
import { TARGET } from './target';

export function redirectResponse(request: Request): Response {
  const url = new URL(request.url);
  return new Response(null, {
    status: 301,
    headers: { Location: TARGET + url.pathname + url.search, 'Cache-Control': 'public, max-age=3600' },
  });
}

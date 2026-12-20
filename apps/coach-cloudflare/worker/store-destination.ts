// The iOS app handles the same exact URLs after authentication.
// A browser gets a public landing page; never forward parameters.
const pages = new Map([
  ['/open/run', '/ios-app'],
  ['/open/coach', '/ai-running-coach'],
  ['/open/plan', '/ios-app#features'],
  ['/open/progress', '/ios-app#progress'],
  ['/open/recap', '/running-year-in-review'],
]);

export function storeDestination(request: Request): Response | undefined {
  if (request.method !== 'GET' && request.method !== 'HEAD') return;
  const page = pages.get(new URL(request.url).pathname);
  if (page) return new Response(null, {status: 302, headers: {
    Location: 'https://aitracker.run' + page,
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  }});
}

import { defineMiddleware } from 'astro:middleware';
import { env } from 'cloudflare:workers';
import { checkAccess, isSameOrigin } from './lib/access';

export const onRequest = defineMiddleware(async ({ request }, next) => {
  // DEV is false in every build, so this bypass can't reach production
  if (!import.meta.env.DEV) {
    const refused = await checkAccess(request, { teamDomain: env.ACCESS_TEAM_DOMAIN, aud: env.ACCESS_AUD });
    if (refused) return refused;
  }
  if (!isSameOrigin(request)) return new Response('Forbidden', { status: 403 });

  const response = await next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'same-origin');
  if (!response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'private, no-store');
  return response;
});

import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface AccessConfig {
  teamDomain?: string;
  aud?: string;
}

const keySets = new Map<string, JWTVerifyGetKey>();

function remoteKeys(issuer: string): JWTVerifyGetKey {
  let keys = keySets.get(issuer);
  if (!keys) {
    keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer));
    keySets.set(issuer, keys);
  }
  return keys;
}

/** Returns the response that refuses the request, or null when the Access token is valid. */
export async function checkAccess(
  request: Request,
  { teamDomain, aud }: AccessConfig,
  getKeys: (issuer: string) => JWTVerifyGetKey = remoteKeys,
): Promise<Response | null> {
  if (!teamDomain || !aud) return new Response('Cloudflare Access is not configured.', { status: 503 });

  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) return new Response('Forbidden', { status: 403 });

  // accepts "team.cloudflareaccess.com" with or without https:// and a trailing slash
  const issuer = `https://${teamDomain.trim().replace(/^https:\/\//, '').replace(/\/+$/, '')}`;
  try {
    await jwtVerify(token, getKeys(issuer), { issuer, audience: aud.trim(), algorithms: ['RS256'] });
    return null;
  } catch (error) {
    console.warn('Access token rejected:', error instanceof Error ? error.message : error);
    return new Response('Forbidden', { status: 403 });
  }
}

/** Requests that change data must come from the site itself. */
export function isSameOrigin(request: Request): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return true;
  return request.headers.get('Origin') === new URL(request.url).origin;
}

import { beforeAll, describe, expect, test } from 'bun:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWTVerifyGetKey } from 'jose';
import { checkAccess, isSameOrigin } from './access';

const issuer = 'https://team.cloudflareaccess.com';
const config = { teamDomain: 'team.cloudflareaccess.com', aud: 'app-aud' };
let key: CryptoKey;
let otherKey: CryptoKey;
let keys: JWTVerifyGetKey;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  key = pair.privateKey;
  otherKey = (await generateKeyPair('RS256')).privateKey;
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), alg: 'RS256' }] });
});

const sign = (o: { aud?: string; iss?: string; exp?: string; key?: CryptoKey } = {}) =>
  new SignJWT({})
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(o.iss ?? issuer)
    .setAudience(o.aud ?? 'app-aud')
    .setIssuedAt()
    .setExpirationTime(o.exp ?? '5m')
    .sign(o.key ?? key);

const status = async (token?: string, cfg: Parameters<typeof checkAccess>[1] = config) => {
  const headers = token ? { 'Cf-Access-Jwt-Assertion': token } : undefined;
  return (await checkAccess(new Request('https://jobs.akibh.dev/', { headers }), cfg, () => keys))?.status ?? null;
};

describe('checkAccess', () => {
  test('refuses everything until configured', async () => {
    expect(await status(await sign(), {})).toBe(503);
    expect(await status(await sign(), { teamDomain: config.teamDomain })).toBe(503);
    expect(await status(await sign(), { aud: config.aud })).toBe(503);
  });

  test('accepts a valid token, with or without https:// in the team domain', async () => {
    expect(await status(await sign())).toBeNull();
    expect(await status(await sign(), { ...config, teamDomain: `${issuer}/` })).toBeNull();
  });

  test('rejects missing, malformed, expired, foreign and wrongly signed tokens', async () => {
    expect(await status()).toBe(403);
    expect(await status('nope')).toBe(403);
    expect(await status(await sign({ exp: '-1m' }))).toBe(403);
    expect(await status(await sign({ aud: 'another-app' }))).toBe(403);
    expect(await status(await sign({ iss: 'https://evil.cloudflareaccess.com' }))).toBe(403);
    expect(await status(await sign({ key: otherKey }))).toBe(403);
  });
});

test('isSameOrigin only lets the site itself change data', () => {
  const req = (method: string, origin?: string) =>
    new Request('https://jobs.akibh.dev/api/cards', { method, headers: origin ? { Origin: origin } : undefined });
  expect(isSameOrigin(req('GET'))).toBe(true);
  expect(isSameOrigin(req('POST', 'https://jobs.akibh.dev'))).toBe(true);
  expect(isSameOrigin(req('POST', 'https://evil.example'))).toBe(false);
  expect(isSameOrigin(req('DELETE'))).toBe(false);
});

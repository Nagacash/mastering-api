import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signPayload, verifySignature } from '@/lib/hmac';
import { billedMinutes } from '@/lib/billing';
import { parseParams } from '@/lib/params';
import { ApiError } from '@/lib/errors';
import { GET as presets } from '@/app/api/v1/presets/route';
import { GET as quote } from '@/app/api/v1/quote/route';

test('HMAC: valid signature verifies; tampered body and stale timestamp fail', () => {
  const secret = 'whsec_test';
  const body = '{"event":"master.completed"}';
  const now = 1_800_000_000;
  const header = signPayload(secret, body, now);
  assert.equal(verifySignature(secret, header, body, 300, now), true);
  assert.equal(verifySignature(secret, header, body + ' ', 300, now), false);
  assert.equal(verifySignature(secret, header, body, 300, now + 301), false);
  assert.equal(verifySignature('whsec_other', header, body, 300, now), false);
});

test('quote: billedMinutes = round(seconds / 60, 2)', () => {
  assert.equal(billedMinutes(90), 1.5);
  assert.equal(billedMinutes(100), 1.67);
  assert.equal(billedMinutes(0.4), 0.01);
});

test('params: mode sets default target; out-of-range target is a 422', () => {
  assert.equal(parseParams({ mode: 'podcast' }).targetLufs, -16);
  assert.equal(parseParams({ mode: 'film' }).targetLufs, -24);
  assert.throws(() => parseParams({ targetLufs: '0' }), (e: unknown) => e instanceof ApiError && e.status === 422);
  assert.throws(() => parseParams({ preset: 'nope' }), (e: unknown) => e instanceof ApiError && e.code === 'unknown_preset');
});

test('origin guard: a request with an Origin header gets 403 forbidden in the standard envelope', async () => {
  // presets is public, but the origin check applies to every /api/v1 route.
  const res = await presets(new Request('https://x.test/api/v1/presets', { headers: { origin: 'https://evil.test' } }), {});
  assert.equal(res.status, 403);
  const body = (await res.json()) as { error: Record<string, string> };
  assert.equal(body.error.code, 'forbidden');
  for (const k of ['code', 'message', 'hint', 'docs']) assert.ok(body.error[k], `missing ${k}`);
});

test('quote route: returns billed minutes and rejects bad input with a 422 envelope', async () => {
  const ok = await quote(new Request('https://x.test/api/v1/quote?seconds=90'), {});
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as { billedMinutes: number }).billedMinutes, 1.5);

  const bad = await quote(new Request('https://x.test/api/v1/quote?seconds=abc'), {});
  assert.equal(bad.status, 422);
  assert.equal(((await bad.json()) as { error: { code: string } }).error.code, 'validation_failed');
});

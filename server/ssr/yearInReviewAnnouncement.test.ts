import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { yearInReviewAnnouncement } from './yearInReviewAnnouncement';
import { hasYearInReviewBanner } from '../../shared/yearInReviewAnnouncement';
import { sanitizeReturnTo } from '../../shared/upgradeIntent';
import { webIntroCutoff, webIntroOpen } from '../../shared/webIntroDeadline';

test('the free recap strip uses marketing routes, independent of the December offer cutoff', () => {
  assert.equal(new Date(webIntroCutoff).toISOString(), '2027-01-01T04:59:00.000Z');
  assert.equal(webIntroOpen(webIntroCutoff - 1), true);
  assert.equal(webIntroOpen(webIntroCutoff), false);
  for (const path of ['/', '/ios-app', '/pricing/', '/tools/shoes/compare/a-vs-b', '/garmin/setup', '/blog/my-run', '/features'])
    assert.ok(hasYearInReviewBanner(path), path);
  for (const path of ['/auth', '/dashboard', '/year-in-review', '/running-year-in-review', '/settings', '/admin', '/activity/1', '/ios-app/privacy', '/terms', '/api/stripe/web-intro-offer', '/tools/foo.png'])
    assert.equal(hasYearInReviewBanner(path), false, path);
});

test('the recap is an exact, approved post-sign-in destination', () => {
  assert.equal(sanitizeReturnTo('/year-in-review'), '/year-in-review');
  for (const path of ['/year-in-review/other', '/year-in-review?redirect=//example.com', '//example.com/year-in-review'])
    assert.equal(sanitizeReturnTo(path), null, path);
});

test('marketing HTML gets a single free recap CTA and keeps its existing cache policy', async t => {
  t.mock.method(Date,"now",()=>Date.parse("2026-12-12T12:00:00Z"));
  const app = express().use(yearInReviewAnnouncement);
  app.get('/tools/document', (_req, res) => res.json({ label: 'sample' }));
  app.all('*', (req, res) => res.set('Cache-Control', 'public, max-age=300')
    .status(req.path.endsWith('missing') ? 404 : 200).type('html')
    .send('<html><body class="site"><main>Original</main></body></html>'));
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise<void>(resolve => server.close(() => resolve())); });
  const read = (path: string, method = 'GET') => fetch('http://127.0.0.1:' + (server.address() as AddressInfo).port + path, { method });
  for (const path of ['/', '/pricing', '/ios-app', '/tools/race-predictor']) {
    const response = await read(path), html = await response.text();
    assert.equal(response.headers.get('cache-control'), 'public, max-age=300');
    assert.match(html, /<body class="site"><aside[^>]*data-year-in-review-banner/);
    assert.equal(html.split('data-year-in-review-banner').length, 2);
    assert.match(html, /href="\/running-year-in-review"/);
    assert.match(html, /Free, no trial needed\./);
    assert.doesNotMatch(html, /launch-expiry|December web exclusive|pricing#web-offer/);
  }
  for (const path of ['/dashboard', '/year-in-review', '/tools/missing', '/tools/document'])
    assert.doesNotMatch(await (await read(path)).text(), /data-year-in-review-banner/);
  assert.doesNotMatch(await (await read('/pricing', 'POST')).text(), /data-year-in-review-banner/);
});

import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

import {storeDestination} from '../worker/store-destination';

test('Apple association opens only email sign-in and named navigation destinations', () => {
  const association = JSON.parse(readFileSync(new URL('../public/.well-known/apple-app-site-association', import.meta.url), 'utf8'));
  assert.deepEqual(association.applinks.details, [{
    appIDs: ['DB5JRGGB6A.run.aitracker.coach'],
    components: [{'/': '/auth/magic-link', comment: 'Email sign-in only'},
      ...['run','coach','plan','progress','recap'].map(name => ({'/':'/open/'+name}))],
  }]);
  const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  assert.match(headers, /Content-Type: application\/json/);
});

test('browser fallback redirects to a public page without forwarding private values', () => {
  const request = (path:string) => new Request('https://new.aitracker.run'+path);
  for (const name of ['run','coach','plan','progress','recap']) {
    const result=storeDestination(request('/open/'+name+'?token=private&next=other'));
    assert.equal(result?.status,302);
    assert.ok(result.headers.get('Location')?.startsWith('https://aitracker.run/'));
    assert.ok(!result.headers.get('Location')?.includes('?'));
    assert.equal(result.headers.get('Referrer-Policy'),'no-referrer');
  }
  for (const path of ['/auth/magic-link','/open/delete','/open/coach/other','/api/session'])
    assert.equal(storeDestination(request(path)),undefined);
});

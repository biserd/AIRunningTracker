import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_STORE_URL } from '../../shared/iosAppContent';
import { productPages, storeLink, storeLinkForPage, type StoreIntent } from '../../shared/storeLinks';

test('only explicit, public, verified Apple pages can replace the default', () => {
  const ids = Object.values(productPages);
  assert.equal(new Set(ids).size,14);
  for (const id of ids) assert.match(id,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
  const live = new Set<StoreIntent>(['gps','recap','race','garmin','ipad']);
  const empty = new Set<StoreIntent>();
  for (const [path, key] of [['/','gps'],['/running-year-in-review','recap'],['/tools/race-predictor','race'],['/garmin/setup','garmin']] as const) {
    assert.equal(storeLinkForPage(path, empty), APP_STORE_URL);
    assert.equal(storeLinkForPage(path+'?token=private#ignore',live), APP_STORE_URL+'?ppid='+productPages[key]);
  }
  assert.equal(storeLink('ipad',live),APP_STORE_URL+'?ppid='+productPages.ipad);
  for(const path of ['/garmin/recovery','/unmapped','//attacker.test','/garmin/other']) assert.equal(storeLinkForPage(path,live),APP_STORE_URL);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {assignInternalTesters, chooseInternalGroup} from './testflight-testers.mjs';

const group = (id, name, options = {}) => ({
  id, attributes: {name, isInternalGroup: true, hasAccessToAllBuilds: false, ...options},
});
const testerGroup = group('team', 'Testers');
const external = group('public', 'Testers', {isInternalGroup: false});
const catchAll = group('all', 'App Store Connect Users', {hasAccessToAllBuilds: true});
const build = {appID: 'app', buildID: 'ready', state: 'VALID'};

test('uses the named internal group, never an external group or the Apple catch-all', () => {
  assert.equal(chooseInternalGroup([external, catchAll, testerGroup]), testerGroup);
  assert.equal(chooseInternalGroup([external, catchAll, group('qa', 'Run Analytics QA')]).id, 'qa');
  assert.throws(() => chooseInternalGroup([external, catchAll]), /No unambiguous/);
  assert.throws(() => chooseInternalGroup([testerGroup, group('duplicate', 'Internal Testers')]), /No unambiguous/);
});

test('adds only the processed build and re-reads the group to verify', async () => {
  const calls = [];
  const api = async (method, path, body) => {
    calls.push({method, path, body});
    if (path.startsWith('/v1/apps/app/betaGroups?')) return {data: [external, testerGroup]};
    assert.match(path, /^\/v1\/betaGroups\/team\/relationships\/builds/);
    if (method === 'POST') return null;
    return {data: calls.length === 4 ? [{type: 'builds', id: 'ready'}] : []};
  };
  assert.deepEqual(await assignInternalTesters(api, build), {groupID: 'team', groupName: 'Testers'});
  assert.deepEqual(calls.map(call => call.method), ['GET', 'GET', 'POST', 'GET']);
  assert.deepEqual(calls[2].body, {data: [{type: 'builds', id: 'ready'}]});
});

test('checks app membership and follows only Apple pagination before mutating', async () => {
  const api = async (method, path) => {
    assert.equal(method, 'GET');
    if (path.startsWith('/v1/apps/app/betaGroups?')) return {data: [testerGroup]};
    return {data: [], links: {next: 'https://untrusted.invalid/not-apple'}};
  };
  await assert.rejects(assignInternalTesters(api, build), /Unexpected TestFlight group build pagination/);
  await assert.rejects(assignInternalTesters(api, {...build, state: 'PROCESSING'}), /verified, processed/);
});

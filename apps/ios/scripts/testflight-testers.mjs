// Assign only to one existing, unambiguous internal testing group. No new
// tester invitations, public link changes, or App Review actions.
const catchAll = 'app store connect users';
const namedTesters = new Set(['testers', 'internal testers']);
const normalize = name => name.trim().toLowerCase();

export function chooseInternalGroup(groups) {
  const internal = groups.filter(group => group.attributes?.isInternalGroup === true &&
    group.attributes.publicLinkEnabled !== true && typeof group.attributes.name === 'string' && group.id);
  const matching = internal.filter(group => namedTesters.has(normalize(group.attributes.name)));
  if (matching.length === 1) return matching[0];
  const dedicated = internal.filter(group => normalize(group.attributes.name) !== catchAll);
  if (matching.length === 0 && dedicated.length === 1) return dedicated[0];
  const names = internal.map(group => group.attributes.name);
  throw new Error('No unambiguous existing internal Testers group. Internal groups: ' + JSON.stringify(names));
}

async function hasBuild(api, path, buildID) {
  // Links are followed only on this exact Apple relationship.
  let page = path + '?limit=200';
  for (let i = 0; i < 20; i++) {
    const response = await api('GET', page);
    if (!Array.isArray(response.data)) throw new Error('Could not read the TestFlight group’s builds');
    if (response.data.some(build => build.type === 'builds' && build.id === buildID)) return true;
    if (!response.links?.next) return false;
    const next = new URL(response.links.next, 'https://api.appstoreconnect.apple.com');
    if (next.origin !== 'https://api.appstoreconnect.apple.com' || next.pathname !== path) {
      throw new Error('Unexpected TestFlight group build pagination');
    }
    page = next.pathname + next.search;
  }
  throw new Error('Could not confirm all TestFlight group builds');
}

export async function assignInternalTesters(api, result, {
  attempts = 8, sleep = ms => new Promise(done => setTimeout(done, ms)),
} = {}) {
  if (result.state !== 'VALID' || !result.appID || !result.buildID) throw new Error('A verified, processed build is required');
  const base = '/v1/apps/' + encodeURIComponent(result.appID);
  const groups = await api('GET', base + '/betaGroups?limit=200&fields%5BbetaGroups%5D=name,isInternalGroup,hasAccessToAllBuilds,publicLinkEnabled');
  if (!Array.isArray(groups.data) || groups.links?.next) throw new Error('Could not confirm the app’s complete internal groups');
  const group = chooseInternalGroup(groups.data);
  const relationship = '/v1/betaGroups/' + encodeURIComponent(group.id) + '/relationships/builds';
  const existing = await hasBuild(api, relationship, result.buildID);
  if (!existing && !group.attributes.hasAccessToAllBuilds) {
    // Apple can list a processed build before the group relationship sees it.
    for (let retry = 0; ; retry++) {
      try {
        await api('POST', relationship, {data: [{type: 'builds', id: result.buildID}]});
        break;
      } catch (error) {
        if (retry >= 5 || !/HTTP 404 \(NOT_FOUND/.test(error.message)) throw error;
        await sleep(15000);
        if (await hasBuild(api, relationship, result.buildID)) break;
      }
    }
  }
  for (let i = 0; i < attempts; i++) {
    if ((i === 0 && existing) || await hasBuild(api, relationship, result.buildID)) {
      return {groupID: group.id, groupName: group.attributes.name};
    }
    if (i + 1 < attempts) await sleep(5000);
  }
  throw new Error('Apple has not confirmed the build in the chosen TestFlight group');
}

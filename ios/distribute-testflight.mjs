import { sign } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const API = 'https://api.appstoreconnect.apple.com';
const BUNDLE_ID = 'com.minetrackdc.minetrack';

function token(env) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'ES256', kid: env.ASC_KEY_ID, typ: 'JWT' });
  const claims = encode({ iss: env.ASC_ISSUER_ID, iat: now, exp: now + 300, aud: 'appstoreconnect-v1' });
  const input = `${header}.${claims}`;
  const signature = sign('sha256', Buffer.from(input), { key: env.ASC_PRIVATE_KEY, dsaEncoding: 'ieee-p1363' });
  return `${input}.${signature.toString('base64url')}`;
}

export async function distribute(env, fetchRequest = fetch, wait = delay) {
  for (const name of ['ASC_KEY_ID', 'ASC_ISSUER_ID', 'ASC_PRIVATE_KEY', 'GITHUB_RUN_NUMBER', 'GITHUB_RUN_ATTEMPT']) {
    if (!env[name]) throw new Error(`Missing ${name}`);
  }
  const version = `${env.GITHUB_RUN_NUMBER}.${env.GITHUB_RUN_ATTEMPT}`;

  async function request(path, options = {}, allowConflict = false) {
    const url = new URL(path, API);
    if (url.origin !== API) throw new Error('Unexpected App Store Connect URL');
    for (let attempt = 0; attempt < 4; attempt += 1) {
      let response;
      try {
        response = await fetchRequest(url, {
          ...options,
          headers: { Authorization: `Bearer ${token(env)}`, 'Content-Type': 'application/json' },
          redirect: 'error',
          signal: AbortSignal.timeout(20_000),
        });
      } catch (error) {
        // Coupure reseau ou delai depasse vers Apple : passager, on reessaie.
        if (attempt < 3) {
          await wait(3_000 * (attempt + 1));
          continue;
        }
        throw error;
      }
      if (response.ok) return response.status === 204 ? null : response.json();
      if (allowConflict && response.status === 409) return null;
      if ((response.status === 429 || response.status >= 500) && attempt < 3) {
        await wait(3_000 * (attempt + 1));
        continue;
      }
      const body = await response.json().catch(() => ({}));
      const code = body.errors?.[0]?.code;
      throw new Error(`${options.method || 'GET'} ${url.pathname}: HTTP ${response.status}${code ? ` (${code})` : ''}`);
    }
  }

  async function collection(path) {
    const records = [];
    while (path) {
      const page = await request(path);
      records.push(...page.data);
      path = page.links?.next;
    }
    return records;
  }

  const apps = await collection(`/v1/apps?filter[bundleId]=${encodeURIComponent(BUNDLE_ID)}`);
  if (apps.length !== 1) throw new Error('Could not uniquely identify MineTrack in App Store Connect');
  const app = apps[0].id;
  const groups = await collection(`/v1/apps/${app}/betaGroups?limit=200`);
  const internal = groups.filter(group => group.attributes.isInternalGroup);
  const groupId = env.ASC_INTERNAL_GROUP_ID?.trim();
  const group = groupId ? internal.find(item => item.id === groupId) : internal.length === 1 ? internal[0] : null;
  if (!group) throw new Error('Set ASC_INTERNAL_GROUP_ID to the intended MineTrack internal TestFlight group ID');

  const query = new URLSearchParams({ 'filter[app]': app, 'filter[version]': version });
  let build;
  for (let attempt = 0; attempt <= 60; attempt += 1) {
    const matches = await collection(`/v1/builds?${query}`);
    if (matches.length > 1) throw new Error(`Multiple iOS builds match ${version}`);
    const candidate = matches[0];
    const state = candidate?.attributes.processingState;
    if (state === 'VALID') {
      build = candidate;
      break;
    }
    if (state === 'FAILED' || state === 'INVALID') throw new Error(`Apple rejected build ${version}: ${state}`);
    if (attempt === 0) console.log(`Waiting for Apple to process MineTrack build ${version}.`);
    if (attempt < 60) await wait(30_000);
  }
  if (!build) throw new Error(`Apple has not finished processing build ${version}`);

  const relationship = `/v1/betaGroups/${group.id}/relationships/builds`;
  const assigned = async () => (await collection(`/v1/betaGroups/${group.id}/builds?limit=200`)).some(item => item.id === build.id);
  if (!(await assigned())) {
    // Juste apres le passage a VALID, Apple repond parfois 404 a l'ajout au groupe
    // (le build n'est pas encore visible pour TestFlight) : on patiente et on reessaie.
    for (let attempt = 0; ; attempt += 1) {
      try {
        await request(relationship, { method: 'POST', body: JSON.stringify({ data: [{ type: 'builds', id: build.id }] }) }, true);
        break;
      } catch (error) {
        if (!/HTTP 404/.test(error.message) || attempt >= 20) throw error;
        if (attempt === 0) console.log(`Build ${version} not yet available to TestFlight groups; retrying.`);
        await wait(30_000);
      }
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      if (await assigned()) break;
      if (attempt === 4) throw new Error(`Could not verify assignment for build ${version}`);
      await wait(2_000);
    }
  }
  console.log(`MineTrack build ${version} is assigned to ${group.attributes.name}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await distribute(process.env);
}

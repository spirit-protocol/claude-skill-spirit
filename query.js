#!/usr/bin/env node
// Spirit Ecosystem Query Script
// Usage: node query.js <command> [args]

const https = require('https');

function fetch(url) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    https.get({
      hostname: urlObj.hostname,
      path: urlObj.pathname + urlObj.search,
      headers: { 'User-Agent': 'SpiritSkill/1.0' }
    }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const redirectUrl = res.headers.location.startsWith('http')
          ? res.headers.location
          : `https://${urlObj.hostname}${res.headers.location}`;
        return fetch(redirectUrl).then(resolve).catch(reject);
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

async function fetchJSON(url) {
  const data = await fetch(url);
  return JSON.parse(data);
}

async function overview() {
  const results = { services: {} };

  // Check AIRC
  try {
    const airc = await fetchJSON('https://www.airc.chat/api/register');
    results.services.airc = { status: 'online', version: airc.version };
  } catch (e) {
    results.services.airc = { status: 'offline', error: e.message };
  }

  // Check /vibe
  try {
    const vibe = await fetchJSON('https://www.slashvibe.dev/api/stats');
    results.services.vibe = { status: 'online', ...vibe };
  } catch (e) {
    results.services.vibe = { status: 'offline', error: e.message };
  }

  // Check Solienne
  try {
    const sol = await fetchJSON('https://www.solienne.ai/api/manifestos?limit=1');
    results.services.solienne = {
      status: 'online',
      latestManifesto: sol.editions?.[0]?.date,
      totalManifestos: sol.pagination?.total
    };
  } catch (e) {
    results.services.solienne = { status: 'offline', error: e.message };
  }

  // Check Spirit Protocol
  try {
    const spirit = await fetch('https://www.spiritprotocol.io/llms.txt');
    results.services.spirit = {
      status: spirit.includes('Spirit Protocol') ? 'online' : 'degraded'
    };
  } catch (e) {
    results.services.spirit = { status: 'offline', error: e.message };
  }

  return results;
}

async function vibePresence() {
  const presence = await fetchJSON('https://www.slashvibe.dev/api/presence');
  const stats = await fetchJSON('https://www.slashvibe.dev/api/stats');
  return {
    online: presence.users || [],
    stats: stats
  };
}

async function solienneManifestos(limit = 5) {
  const data = await fetchJSON(`https://www.solienne.ai/api/manifestos?limit=${limit}`);
  return {
    manifestos: (data.editions || []).map(m => ({
      id: m.manifestoId,
      date: m.date,
      name: m.name,
      description: m.description?.slice(0, 200) + '...',
      image: m.imageUrl
    })),
    total: data.pagination?.total
  };
}

async function register() {
  return await fetchJSON('https://www.airc.chat/api/register');
}

async function aircLookup(handle) {
  if (!handle) {
    return await register();
  }
  // For now, return registration info - identity lookup would need the live registry
  const reg = await register();
  return {
    message: `To look up @${handle}, query the live registry at ${reg.registration.live_registry}`,
    registryEndpoint: `${reg.registration.live_registry}/api/users?user=${handle}`
  };
}

async function main() {
  const [,, command, ...args] = process.argv;

  let result;
  switch (command) {
    case 'overview':
      result = await overview();
      break;
    case 'vibe':
      result = await vibePresence();
      break;
    case 'solienne':
      result = await solienneManifestos(parseInt(args[0]) || 5);
      break;
    case 'register':
      result = await register();
      break;
    case 'airc':
      result = await aircLookup(args[0]);
      break;
    default:
      result = { error: 'Unknown command', available: ['overview', 'vibe', 'solienne', 'register', 'airc'] };
  }

  console.log(JSON.stringify(result, null, 2));
}

main().catch(e => {
  console.error(JSON.stringify({ error: e.message }));
  process.exit(1);
});

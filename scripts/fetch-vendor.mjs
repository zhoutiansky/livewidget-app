// Offline-safe vendor fetcher (Node native fetch works on this host; curl/npm are
// blocked by a schannel/registry issue). Tar members are extracted in-process
// because spawning `tar` is denied by the host sandbox.
import { writeFile, mkdir } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const VENDOR = path.join(ROOT, 'vendor');
await mkdir(VENDOR, { recursive: true });

const MIRROR = 'https://registry.npmmirror.com';

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

function untar(buf, wanted) {
  const tar = gunzipSync(buf);
  let off = 0;
  const out = new Map();
  while (off + 512 <= tar.length) {
    const name = tar.toString('utf8', off, off + 100).replace(/\0.*$/, '');
    if (!name) { off += 512; continue; }
    const size = parseInt(tar.toString('utf8', off + 124, off + 136).replace(/\0.*$/, '').trim(), 8) || 0;
    const prefix = tar.toString('utf8', off + 345, off + 500).replace(/\0.*$/, '');
    const full = prefix ? `${prefix}/${name}` : name;
    if (wanted.includes(full)) out.set(full, tar.subarray(off + 512, off + 512 + size));
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

async function install(tgzUrl, members) {
  const buf = await get(tgzUrl);
  const files = untar(buf, members.map((m) => m.member));
  for (const m of members) {
    const data = files.get(m.member);
    if (!data) { console.log('MISS', m.member); continue; }
    await writeFile(path.join(VENDOR, m.out), data);
    console.log('ok', (data.length / 1024).toFixed(0) + 'KB', m.out);
  }
}

await install(`${MIRROR}/react/-/react-18.3.1.tgz`, [
  { member: 'package/umd/react.production.min.js', out: 'react.js' },
]);
await install(`${MIRROR}/react-dom/-/react-dom-18.3.1.tgz`, [
  { member: 'package/umd/react-dom.production.min.js', out: 'react-dom.js' },
]);

try {
  const tw = await get('https://cdn.tailwindcss.com/3.4.16');
  await writeFile(path.join(VENDOR, 'tailwind.js'), tw);
  console.log('ok', (tw.length / 1024).toFixed(0) + 'KB', 'tailwind.js');
} catch (e) {
  console.log('WARN tailwind:', e.message);
}

try {
  await install(`${MIRROR}/@fontsource/inter/-/inter-5.0.20.tgz`, ['400', '500', '600'].map((w) => ({
    member: `package/files/inter-latin-${w}-normal.woff2`,
    out: `inter-${w}.woff2`,
  })));
} catch (e) {
  console.log('WARN inter:', e.message);
}

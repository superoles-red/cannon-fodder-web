// Prepare a capability URL for this copy. Only the sealed data belongs in web/.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { linkSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const base = 'https://superoles-red.github.io/cannon-fodder-web/';
const urlFile = join(root, '.local/full-game-url.txt');
const dataDir = join(root, 'web/campaigns');
if (!process.argv[2]) throw Error('Pass the path to the original CF_ENG.DAT');
const data = readFileSync(process.argv[2]);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
if (hash(data) !== '737387eecaa297e2fb1838ef7a70d74e35be73251ef468b8121b47d29577c817') {
  throw Error('Unsupported Cannon Fodder data');
}

mkdirSync(dirname(urlFile), { recursive: true, mode: 0o700 });
mkdirSync(dataDir, { recursive: true });
// Install a complete URL exactly once, so retries keep existing bookmarks valid.
const temp = urlFile + '.' + randomBytes(8).toString('hex');
writeFileSync(temp, base + '?campaign#play=' + randomBytes(32).toString('base64url') + '\n', { mode: 0o600, flag: 'wx' });
try {
  linkSync(temp, urlFile);
} catch (err) {
  if (err.code !== 'EEXIST') throw err;
} finally {
  unlinkSync(temp);
}
const saved = new URL(readFileSync(urlFile, 'utf8').trim());
const match = /^#play=([A-Za-z0-9_-]{43})$/.exec(saved.hash);
if (!match || saved.origin + saved.pathname !== base) throw Error('Invalid saved personal URL');
const key = Buffer.from(match[1], 'base64url');
const output = join(dataDir, hash(key).slice(0, 32) + '.bin');
let existing;
try {
  existing = readFileSync(output);
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}
if (existing) {
  const decipher = createDecipheriv('aes-256-gcm', key, existing.subarray(0, 12));
  decipher.setAuthTag(existing.subarray(-16));
  const decoded = Buffer.concat([decipher.update(existing.subarray(12, -16)), decipher.final()]);
  if (!decoded.equals(data)) throw Error('Saved campaign verification failed');
} else {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const packet = Buffer.concat([iv, cipher.update(data), cipher.final(), cipher.getAuthTag()]);
  const staged = output + '.' + randomBytes(8).toString('hex') + '.tmp';
  writeFileSync(staged, packet, { flag: 'wx' });
  renameSync(staged, output);
}
console.log('Campaign ready. Personal link saved to .local/full-game-url.txt');

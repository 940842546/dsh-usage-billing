// 复刻 dsh-app-boot 的 unmetRequirements，验证清单能否通过各版本门禁
import { createRequire } from 'node:module';
const require = createRequire('C:/Users/rika/AppData/Local/npm-cache/_npx/c8633a242642d858/node_modules/');
const semver = require('semver');
import { readFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync('C:/Users/rika/Documents/deepseek-harness/dsh-usage-billing/package.json', 'utf8'));

function satisfies(runtimeVersion, range) {
  return range.trim() !== '' && semver.satisfies(runtimeVersion, range, { includePrerelease: true });
}

function unmetRequirements(fields, runtimeVersion) {
  const engines = Object.hasOwn(fields, 'engines') ? fields.engines : {};
  if (Object.hasOwn(engines, 'dsh')) {
    const range = engines.dsh;
    if (typeof range !== 'string') throw new Error('engines.dsh must be a string');
    return satisfies(runtimeVersion, range) ? {} : { 'engines.dsh': range };
  }
  if (!Object.hasOwn(fields, 'peerDependencies')) return {};
  const unmet = {};
  for (const [name, range] of Object.entries(fields.peerDependencies)) {
    if (name !== '@deepseek-ai/dsh' && !name.startsWith('@deepseek-ai/dsh-')) continue;
    if (!satisfies(runtimeVersion, range)) unmet[name] = range;
  }
  return unmet;
}

const versions = [
  '0.1.0-rc.5', '0.1.0-rc.6', '0.1.5', '0.2.0-rc.1', '0.2.2-rc.1', '0.2.2-rc.2',
  '0.2.3-alpha.4', '0.3.0-alpha.1', '0.3.0-rc.1', '0.3.0', '0.4.0', '1.0.0',
];
let blocked = 0;
for (const v of versions) {
  const unmet = unmetRequirements(manifest, v);
  const ok = Object.keys(unmet).length === 0;
  if (!ok) blocked++;
  console.log(v.padEnd(15), ok ? 'PASS ' : 'BLOCK', ok ? '' : JSON.stringify(unmet));
}
console.log(`\nmanifest: engines.dsh=${manifest.engines.dsh}  peers=${JSON.stringify(manifest.peerDependencies)}`);
console.log(`blocked ${blocked} of ${versions.length} (expected: only 0.1.0-rc.5, the pre-floor version)`);
process.exit(blocked === 1 ? 0 : 1);

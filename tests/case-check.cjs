// node tests/case-check.cjs [b01 b02 ...]. Each fixture starts its own browser profile.
const {readdirSync} = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {chromium} = require('playwright');

const files = readdirSync(__dirname).filter(name => /^case-[bf]\d{2}\.cjs$/.test(name)).sort();
const requested = process.argv.slice(2).map(id => 'case-' + id.toLowerCase() + '.cjs');
const tests = requested.length ? requested : files;
if (tests.some(test => !files.includes(test))) throw new Error('Unknown batch. Available tests: '+files.join(', '));
const browser = process.env.CHROME_PATH || process.env.CASE_BROWSER || chromium.executablePath();
const env = {...process.env, CHROME_PATH:browser, CASE_BROWSER:browser};
const failed = [];
for (const file of tests) {
  console.log('\nRunning ' + file);
  const result = spawnSync(process.execPath,[path.join(__dirname,file)],{env,stdio:'inherit'});
  if (result.status !== 0) failed.push(file);
}
console.log('\n'+(tests.length-failed.length)+'/'+tests.length+' batch checks passed.');
if (failed.length) {
  console.error('Failed: '+failed.join(', '));
  process.exitCode=1;
}

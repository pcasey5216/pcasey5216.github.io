// Create one training artifact. No recursive copy, hosting or changes to the checked-in entry.
// Run from the project root: node case-src/demo.cjs ../CASE-demo
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const entry = 'Cost_Analysis_Simulation_Engine.html';
const project = fs.realpathSync(path.resolve(__dirname, '..'));

function assertOutsideProject(location) {
  const relative = path.relative(project, location);
  if (!path.isAbsolute(relative) && !relative.startsWith('..' + path.sep)) {
    throw Error('Choose a new destination outside the repository.');
  }
}

function assertDemoPath(destination) {
  if (!destination || path.basename(destination) !== entry) {
    throw Error('Use node case-src/demo.cjs <new-folder-outside-repository>.');
  }
  const parent = fs.realpathSync(path.dirname(path.resolve(destination)));
  assertOutsideProject(path.join(parent, entry));
  if (fs.existsSync(destination)) throw Error('The demo file already exists.');
}

function demoHtml(html) {
  // Exclude the feature before hashing inline scripts. Hiding its UI would leave links in the file.
  const section = /\/\* CASE companion start \*\/[\s\S]*?\/\* CASE companion end \*\//g;
  if ((html.match(section) || []).length < 2) throw Error('Expected the companion setup and navigation sections.');
  html = html.replace(section, '')
    .replace(/^\s*<link rel="canonical" [^>]*>/m, '')
    .replace(/^#desk #(?:caseReference|referenceStatus)\b.*$/gm, '')
    .replace(/(<title>CASE[^<]*)( \(v[\d.]+\)<\/title>)/, '$1 / Training demo$2');
  // A profile used with the full build may already hold an imported reference, its named
  // scenarios, a saved pin or pre-v4 keys. Keep demo reads, writes, resets and locks separate.
  // This avoids accidental carry-over. Sites handling different trust levels need distinct origins.
  html = html.replace(/(["'`])(?=case_v\d+_|costtool_|CET_helpLastSectionId|case_run_evidence_v\d+:)/g, '$1demo:');
  const forbidden = /case-reference-example|Working-estimate-example|Fiscal-input-example|Example-POST-reports|Estimate-reconciliation|setupCaseReference|referencePreview|referenceReconciliation|referenceReports|CASE companion (?:start|end)|\bACE\d{4,}\b|889652446/i;
  if (forbidden.test(html)) throw Error('Reference material remains in the demo. Review the distribution source.');
  for (const token of ['RAVENSHIELD', 'Fictional program example', 'demo:case_v4_0_state', 'demo:case_run_evidence_v1:']) {
    if (!html.includes(token)) throw Error('Missing demo component: ' + token);
  }
  return html;
}

function writeDemo(folder) {
  if (!folder || folder.startsWith('-')) throw Error('Choose a new demo folder outside the repository.');
  const target = path.resolve(folder);
  const directory = path.join(fs.realpathSync(path.dirname(target)), path.basename(target));
  assertOutsideProject(directory);
  // Always start empty. Never merge the artifact with a previous distribution or its cached assets.
  fs.mkdirSync(directory);
  const output = path.join(directory, entry);
  assertDemoPath(output);
  execFileSync(process.execPath, [path.join(__dirname, 'build.cjs'), output, '--demo'], {stdio:'inherit'});
  if (fs.readdirSync(directory).length !== 1 || !fs.statSync(output).isFile()) throw Error('Unexpected demo contents.');
  console.log('Training demo created locally at ' + output);
  return output;
}

module.exports = {entry, demoHtml, writeDemo, assertDemoPath};
if (require.main === module) writeDemo(process.argv[2]);

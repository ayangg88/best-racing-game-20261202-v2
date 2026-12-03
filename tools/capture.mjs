// Solar Apex screenshot driver: opens each ?shot= preset from shots.json in
// headless Chromium at 1280x720 and saves a JPEG per shot. The game/ folder
// must already be served locally (node serve.ts, port 8080 by default).
// Run: node tools/capture.mjs [--port 8080]
// Reports failed requests, page errors and console errors; exits 1 on any.
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/playwright-work/node_modules/playwright-core');

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const portArg = process.argv.indexOf('--port');
const port = portArg === -1 ? 8080 : Number(process.argv[portArg + 1]) || 8080;
const executablePath = process.env.CHROMIUM_PATH;

const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
mkdirSync(join(root, 'screenshots'), { recursive: true });

const browser = await chromium.launch({
  executablePath,
  args: ['--no-sandbox', '--disable-gpu-sandbox', '--use-gl=swiftshader'],
});
const failed = [];
for (const shot of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('requestfailed', (request) => failed.push(`${shot.name}: ${request.url()} ${request.failure()?.errorText}`));
  page.on('pageerror', (error) => failed.push(`${shot.name}: pageerror ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') failed.push(`${shot.name}: console ${message.text()}`);
  });
  await page.goto(`http://127.0.0.1:${port}/${shot.query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 20000 });
  await page.waitForTimeout(600);
  const out = join(root, 'screenshots', shot.name);
  await page.screenshot({ path: out, type: 'jpeg', quality: 88 });
  console.log('saved', shot.name);
  await page.close();
}
await browser.close();
if (failed.length) {
  console.log('FAILED REQUESTS / ERRORS:');
  for (const entry of failed) console.log(' -', entry);
  process.exitCode = 1;
} else {
  console.log('0 failed requests');
}

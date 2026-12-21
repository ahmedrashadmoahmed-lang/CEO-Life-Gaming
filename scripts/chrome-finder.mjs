import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Cross-platform Chrome / Chromium / Edge locator for headless WebGL testing
 * and store asset rendering. Respects CHROME_PATH if provided.
 */
export function findChrome() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const platformCandidates = {
    win32: [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      process.env.LOCALAPPDATA
        ? path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')
        : null,
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    ],
    darwin: [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
    ],
    linux: [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser'
    ]
  };

  for (const candidate of platformCandidates[process.platform] || []) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  const locator = process.platform === 'win32' ? 'where' : 'which';
  const pathNames = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'msedge'];
  for (const name of pathNames) {
    try {
      const out = execFileSync(locator, [name], { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
      const first = out.split(/\r?\n/).map(line => line.trim()).find(Boolean);
      if (first && fs.existsSync(first)) {
        return first;
      }
    } catch (_) {
      // Not found on PATH; continue searching.
    }
  }

  throw new Error(
    'Could not locate Chrome or Chromium. Install Google Chrome / Chromium or set the CHROME_PATH environment variable.'
  );
}

/**
 * Standard headless Chrome arguments safe for Windows, macOS, and Linux CI.
 */
export function getHeadlessChromeArgs(port, userDataDir, extraArgs = []) {
  const args = [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions'
  ];

  if (process.platform === 'linux' || process.env.CI) {
    args.push('--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage');
  }

  return [...args, ...extraArgs];
}

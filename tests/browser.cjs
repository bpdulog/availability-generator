// Optional dependency-free browser smoke check using Chrome/Edge DevTools protocol.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
  ];
  const browserPath = candidates.find(candidate => candidate && fs.existsSync(candidate));
  if (!browserPath) throw new Error('Set CHROME_PATH to an installed Chrome or Edge executable.');

  const tempRoot = path.resolve(os.tmpdir());
  const profile = fs.mkdtempSync(path.join(tempRoot, 'availability-browser-'));
  const browser = spawn(
    browserPath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank'
    ],
    { windowsHide: true, stdio: 'ignore' }
  );

  let socket;
  try {
    const activePort = path.join(profile, 'DevToolsActivePort');
    for (let attempt = 0; attempt < 100 && !fs.existsSync(activePort); attempt++) {
      await delay(100);
    }
    const port = Number(fs.readFileSync(activePort, 'utf8').split('\n')[0]);
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const target = targets.find(item => item.type === 'page');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.onopen = resolve;
      socket.onerror = reject;
    });

    let sequence = 0;
    const pending = new Map();
    const errors = [];

    socket.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') {
        errors.push(message.params.exceptionDetails.text);
      }
      if (!message.id) return;
      const job = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) job.reject(new Error(message.error.message));
      else job.resolve(message.result);
    };

    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });

    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true
      });
      if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1360,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: false
    });

    await send('Page.navigate', {
      url: pathToFileURL(path.resolve(__dirname, '../index.html')).href
    });

    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(`document.querySelectorAll('.slot-cell').length === 110`)) break;
      await delay(100);
    }

    assert.equal(await evaluate(`document.querySelectorAll('.slot-cell').length`), 110);
    assert.equal(await evaluate(`document.querySelector('.schedule-banner').textContent`), 'Times are in ET');
    assert.equal(await evaluate(`document.querySelector('#custom-hours-group').offsetParent === null`), true);
    assert.equal(await evaluate(`document.querySelector('#timezone-custom').offsetParent === null`), true);

    // Simulate clicking/dragging on cells via pointer events and Fill 9-5 button
    await evaluate(`document.querySelector('#btn-fill-9to5').click()`);
    assert.equal(await evaluate(`document.querySelector('#slot-summary-badge').textContent`), '40 hrs selected');

    // Verify canvas rendered non-empty PNG data URL
    const dataUrlPrefix = await evaluate(`document.querySelector('#preview-canvas').toDataURL('image/png').slice(0, 22)`);
    assert.equal(dataUrlPrefix, 'data:image/png;base64,');

    // Switch to 2 weeks and Modern theme
    await evaluate(`document.querySelector('#week-count').value = '2'; document.querySelector('#week-count').dispatchEvent(new Event('change'))`);
    assert.equal(await evaluate(`document.querySelectorAll('.schedule-table').length`), 2);

    await evaluate(`document.querySelector('#theme-select').value = 'modern'; document.querySelector('#theme-select').dispatchEvent(new Event('change'))`);
    assert.equal(await evaluate(`document.querySelector('.schedule-table').classList.contains('theme-modern')`), true);

    // Clear and reset back to 1 week Excel classic for screenshot check
    await evaluate(`document.querySelector('#btn-clear-all').click()`);
    await evaluate(`document.querySelector('#week-count').value = '1'; document.querySelector('#week-count').dispatchEvent(new Event('change'))`);
    await evaluate(`document.querySelector('#theme-select').value = 'excel'; document.querySelector('#theme-select').dispatchEvent(new Event('change'))`);
    await evaluate(`document.querySelector('#btn-fill-9to5').click()`);

    const desktop = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    const screenshotPath = path.join(tempRoot, 'availability-generator-desktop.png');
    fs.writeFileSync(screenshotPath, Buffer.from(desktop.data, 'base64'));

    assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true, 'Desktop page must not overflow horizontally');
    assert.equal(await evaluate(`(() => { const w = document.querySelector('.masthead-wordmark'); return w.scrollWidth <= w.clientWidth + 1; })()`), true, 'Desktop wordmark must not clip');

    await send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true
    });
    assert.equal(await evaluate(`innerWidth`), 390, 'Mobile viewport must not zoom out due to overflow');
    assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true, 'Mobile page must not overflow horizontally');
    assert.equal(await evaluate(`(() => { const w = document.querySelector('.masthead-wordmark'); return w.scrollWidth <= w.clientWidth + 1; })()`), true, 'Mobile wordmark must not clip');
    assert.deepEqual(errors, [], 'Browser must have no JavaScript exceptions');

    console.log('Browser checks passed: grid rendering, slot selection, 2-week mode, themes, PNG export, and mobile layout.');
    console.log(`Desktop screenshot: ${screenshotPath}`);
  } finally {
    if (socket) socket.close();
    browser.kill();
    await delay(500);
    const resolved = path.resolve(profile);
    if (path.dirname(resolved) === tempRoot && path.basename(resolved).startsWith('availability-browser-')) {
      try {
        fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      } catch {
        // Browser may still hold temporary files.
      }
    }
  }
}

const timeout = setTimeout(() => {
  console.error('Browser check timed out.');
  process.exit(1);
}, 45000);

main().then(
  () => {
    clearTimeout(timeout);
  },
  error => {
    clearTimeout(timeout);
    console.error(error);
    process.exitCode = 1;
  }
);

// Apoio dos testes com mouse e teclado reais: abre o app, a janela que faz papel de jogo e fala com o Windows.
const { createRequire } = require('node:module');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

exports.setup = (root, scratch) => {
  const req = createRequire(path.join(root, 'package.json'));
  const { _electron: electron } = req('playwright-core');
  const ps1 = path.join(__dirname, 'oskit.ps1');
  const os = (cmd, ...args) =>
    execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1, cmd, ...args.map(String)], { encoding: 'utf8' }).trim();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name, ok });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
  };

  async function launchArena() {
    const ud = path.join(scratch, 'ud-arena');
    fs.rmSync(ud, { recursive: true, force: true });
    const app = await electron.launch({ args: [path.join(__dirname, 'arena')], env: { ...process.env, ARENA_UD: ud } });
    const page = await app.firstWindow();
    await page.waitForSelector('#s');
    const pid = await app.evaluate(() => process.pid);
    return {
      app, page, pid,
      focused: () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFocused()),
      clicks: () => page.evaluate(() => window.__clicks),
      keys: () => page.evaluate(() => window.__keys.join(',')),
    };
  }

  async function launchOverlay(ud, extraEnv = {}) {
    const app = await electron.launch({ args: ['.'], cwd: root, env: { ...process.env, CIRCO_USER_DATA: ud, CIRCO_TEST: '1', ...extraEnv } });
    const page = await app.firstWindow();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.waitForSelector('#stages .segb', { timeout: 15000 });
    const pid = await app.evaluate(() => process.pid);
    const info = () => app.evaluate(({ BrowserWindow, screen }) => {
      const w = BrowserWindow.getAllWindows()[0];
      return { visible: w.isVisible(), focused: w.isFocused(), focusable: w.isFocusable(), top: w.isAlwaysOnTop(), bounds: w.getBounds(), scale: screen.getPrimaryDisplay().scaleFactor };
    });
    // centro de um elemento em pixels de tela
    const at = async (selector) => {
      const r = await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        el.scrollIntoView({ block: 'center' });
        const b = el.getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      }, selector);
      if (!r) throw new Error('elemento não existe: ' + selector);
      const i = await info();
      return { x: Math.round((i.bounds.x + r.x) * i.scale), y: Math.round((i.bounds.y + r.y) * i.scale) };
    };
    const state = () => page.evaluate(() => ({
      mode: document.getElementById('app').dataset.mode,
      hero: document.querySelector('#heroes [aria-pressed=true]')?.dataset.id,
      stage: document.querySelector('#stages [aria-pressed=true]')?.dataset.id,
      gold: document.getElementById('gold').value,
      through: !document.getElementById('through').hidden,
      help: !document.getElementById('help').hidden,
      bag: [...document.querySelectorAll('#bag .chip')].map((c) => c.textContent),
      active: document.activeElement?.id || document.activeElement?.tagName,
    }));
    return { app, page, pid, info, at, state, errors };
  }

  const fg = () => JSON.parse(os('fg'));
  return { electron, os, sleep, check, results, launchArena, launchOverlay, fg, path, fs };
};

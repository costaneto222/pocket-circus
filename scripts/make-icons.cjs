// Gera os ícones do app a partir de SVG desenhado aqui mesmo.
// Uso: npm run icons   (roda dentro do Electron, que faz o desenho)
const { app, BrowserWindow } = require('electron');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');

const root = resolve(__dirname, '..');
const INK = '#f8eef0';
const RED = '#c4162f';
const TEAL = '#2cc4b8';
const DARK = '#1c0c12';

// Tenda de circo: ícone do app e do instalador.
const appIcon = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="116" fill="${DARK}"/>
  <rect x="9" y="9" width="494" height="494" rx="108" fill="none" stroke="${RED}" stroke-width="14"/>
  <path d="M256 66v70" stroke="${INK}" stroke-width="12" stroke-linecap="round"/>
  <path d="M262 68l78 25-78 25z" fill="${TEAL}"/>
  <path d="M112 296h36v152h-16a20 20 0 0 1-20-20z" fill="${RED}"/>
  <path d="M148 296h72v152h-72z" fill="${INK}"/>
  <path d="M220 296h72v152h-72z" fill="${RED}"/>
  <path d="M292 296h72v152h-72z" fill="${INK}"/>
  <path d="M364 296h36v132a20 20 0 0 1-20 20h-16z" fill="${RED}"/>
  <path d="M228 448v-58a28 28 0 0 1 56 0v58z" fill="${DARK}"/>
  <path d="M256 128 76 300h72z" fill="${RED}"/>
  <path d="M256 128 148 300h72z" fill="${INK}"/>
  <path d="M256 128 220 300h72z" fill="${RED}"/>
  <path d="M256 128 292 300h72z" fill="${INK}"/>
  <path d="M256 128 364 300h72z" fill="${RED}"/>
  <path d="M76 300a36 36 0 0 0 72 0z" fill="${RED}"/>
  <path d="M148 300a36 36 0 0 0 72 0z" fill="${INK}"/>
  <path d="M220 300a36 36 0 0 0 72 0z" fill="${RED}"/>
  <path d="M292 300a36 36 0 0 0 72 0z" fill="${INK}"/>
  <path d="M364 300a36 36 0 0 0 72 0z" fill="${RED}"/>
</svg>`;

// Versão simples para a bandeja (16 e 32 px): só a silhueta da tenda.
const trayIcon = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <path d="M256 28 24 300h464z" fill="#e3213f"/>
  <path d="M256 28 176 300h160z" fill="#ffffff"/>
  <path d="M72 300h368v150a30 30 0 0 1-30 30H102a30 30 0 0 1-30-30z" fill="#e3213f"/>
  <path d="M176 300h160v180H176z" fill="#ffffff"/>
  <path d="M24 300a58 58 0 0 0 116 0zM372 300a58 58 0 0 0 116 0z" fill="#e3213f"/>
</svg>`;

// A mesma tenda com um ponto dourado: há versão nova esperando (src/main/main.ts troca o ícone).
const trayUpdateIcon = trayIcon.replace(
  '</svg>',
  `  <circle cx="376" cy="376" r="136" fill="${DARK}"/>
  <circle cx="376" cy="376" r="104" fill="#ffd23f"/>
</svg>`,
);

const jobs = [
  { svg: appIcon, size: 512, out: join(root, 'build', 'icon.png') },
  { svg: appIcon, size: 256, out: join(root, 'assets', 'icon.png') },
  { svg: trayIcon, size: 32, out: join(root, 'assets', 'tray@2x.png') },
  { svg: trayIcon, size: 16, out: join(root, 'assets', 'tray.png') },
  { svg: trayUpdateIcon, size: 32, out: join(root, 'assets', 'tray-update@2x.png') },
  { svg: trayUpdateIcon, size: 16, out: join(root, 'assets', 'tray-update.png') },
];

app.disableHardwareAcceleration();
// Sem isto o Electron encerra ao fechar a primeira janela de desenho.
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  mkdirSync(join(root, 'build'), { recursive: true });
  mkdirSync(join(root, 'assets'), { recursive: true });
  for (const job of jobs) {
    const win = new BrowserWindow({
      width: 512,
      height: 512,
      show: false,
      frame: false,
      transparent: true,
      useContentSize: true,
      webPreferences: { offscreen: true },
    });
    const page = `<html><body style="margin:0;background:transparent;overflow:hidden">${job.svg.replace('<svg ', '<svg width="512" height="512" ')}</body></html>`;
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(page));
    await new Promise((r) => setTimeout(r, 300));
    const shot = await win.webContents.capturePage();
    const png = shot.resize({ width: job.size, height: job.size, quality: 'best' }).toPNG();
    writeFileSync(job.out, png);
    console.log(`${job.out} (${job.size}px, origem ${shot.getSize().width}x${shot.getSize().height})`);
    win.destroy();
  }
  app.quit();
});

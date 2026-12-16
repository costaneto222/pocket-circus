// Janela de teste que faz o papel do "jogo" atrás do overlay.
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
if (process.env.ARENA_UD) app.setPath('userData', process.env.ARENA_UD);
app.whenReady().then(() => {
  const win = new BrowserWindow({ x: 0, y: 40, width: 1500, height: 960, title: 'ARENA-JOGO-TESTE', backgroundColor: '#113355' });
  win.setMenu(null);
  win.loadFile(path.join(__dirname, 'index.html'));
});
app.on('window-all-closed', () => app.quit());

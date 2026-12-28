// Janela de teste que faz o papel do "jogo" atrás do overlay.
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
if (process.env.ARENA_UD) app.setPath('userData', process.env.ARENA_UD);
app.whenReady().then(() => {
  const win = new BrowserWindow({ x: 0, y: 40, width: 1500, height: 960, title: 'ARENA-JOGO-TESTE', backgroundColor: '#113355' });
  win.setMenu(null);
  // Com outro programa em primeiro plano (o navegador de quem está no PC), o Windows abre esta janela atrás dele e
  // o primeiro clique do teste cairia nesse programa. Entrar e sair do "sempre no topo" põe a janela na frente sem
  // roubar o foco: quem dá o foco continua sendo o clique de verdade do teste.
  const toFront = () => {
    win.setAlwaysOnTop(true);
    win.setAlwaysOnTop(false);
  };
  toFront();
  void win.loadFile(path.join(__dirname, 'index.html')).then(toFront);
});
app.on('window-all-closed', () => app.quit());

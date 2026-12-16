// Caixa-preta, sem Playwright ligado ao app: esconder -> mostrar -> clicar na engrenagem, várias vezes.
// Conta quantas vezes o painel não está na tela logo depois de "mostrar" e quantas vezes o clique é ignorado.
// Regressão do defeito "janela encoberta" do Chromium (ver o comentário em src/main/main.ts).
const path = require('node:path'); const fs = require('node:fs');
const { spawn } = require('node:child_process');
const [scratch, exe, rounds, root, extraArg] = process.argv.slice(2);
const k = require('./lib.cjs').setup(root, scratch);
const red = (s) => { const [r, g, b] = s.split(',').map(Number); return r > 110 && g < 70 && b < 90; };
(async () => {
  const ud = path.join(scratch, 'ud-rep'); fs.rmSync(ud, { recursive: true, force: true }); fs.mkdirSync(ud, { recursive: true });
  fs.writeFileSync(path.join(ud, 'window.json'), JSON.stringify({ v: 1, tipSeen: true }));
  const env = { ...process.env, CIRCO_USER_DATA: ud }; delete env.ELECTRON_RUN_AS_NODE; delete env.CIRCO_TEST;
  const arena = await k.launchArena(); k.os('click', 1200, 600); await k.sleep(400);
  const child = spawn(exe, extraArg ? extraArg.split('|') : [], { env, stdio: 'ignore' });
  const wx = 12, wy = 96; let late = 0, noMenu = 0;
  try {
    await k.sleep(6000);
    for (let i = 1; i <= Number(rounds); i++) {
      k.os('click', wx + 155, wy + 179); await k.sleep(400);   // cursor sobre o painel, como no roteiro
      k.os('keys', 'ESC'); await k.sleep(600);
      k.os('keys', 'ctrl+shift+O'); await k.sleep(600);
      const hidden = !red(k.os('pixel', wx + 100, wy + 8));
      k.os('keys', 'ctrl+shift+O'); await k.sleep(600);
      const shown = red(k.os('pixel', wx + 100, wy + 8));
      const before = k.os('pixel', wx + 160, wy + 300);
      k.os('click', wx + 207, wy + 23); await k.sleep(500);
      const after = k.os('pixel', wx + 160, wy + 300);
      const menu = before !== after;
      const shownLater = red(k.os('pixel', wx + 100, wy + 8));
      if (!shown) late++; if (!menu) noMenu++;
      console.log(`rodada ${i}: escondeu=${hidden} na tela após mostrar=${shown} menu abriu=${menu} na tela depois=${shownLater}`);
      if (menu) { k.os('click', wx + 207, wy + 23); await k.sleep(300); }
      if (!shownLater) { k.os('keys', 'ctrl+shift+O'); await k.sleep(600); }
      k.os('click', 1200, 600); await k.sleep(300);
    }
    console.log(`RESUMO: painel atrasado ${late}/${rounds}, menu não abriu ${noMenu}/${rounds}`);
    process.exitCode = late || noMenu ? 1 : 0;
  } finally { await arena.app.close().catch(() => {}); child.kill(); await k.sleep(400); }
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });

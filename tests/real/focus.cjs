// Foco: Mouse e teclado de verdade, com a arena fazendo papel de jogo.
const path = require('node:path'); const fs = require('node:fs');
const root = process.argv[2], scratch = process.argv[3];
const k = require('./lib.cjs').setup(root, scratch);
(async () => {
  const shots = path.join(scratch, 'shots');
  const arena = await k.launchArena();
  let ov;
  try {
    k.os('click', 1200, 600); await k.sleep(400);
    let f = k.fg();
    k.check('arena é a janela ativa', f.pid === arena.pid, JSON.stringify(f));
    if (f.pid !== arena.pid) throw new Error('não consegui ativar a arena; abortando para não digitar em outra janela');
    const clicks0 = await arena.clicks();

    const ud = path.join(scratch, 'ud-real1'); fs.rmSync(ud, { recursive: true, force: true });
    ov = await k.launchOverlay(ud);
    await k.sleep(600);
    let i = await ov.info();
    console.log('overlay', JSON.stringify(i));
    f = k.fg();
    k.check('abrir o overlay não tira o foco do jogo', f.pid === arena.pid, JSON.stringify(f));
    k.check('overlay visível, no topo, sem pegar foco em clique', i.visible && i.top && !i.focusable);
    const cap = async (name) => {
      const b = (await ov.info()).bounds, s = i.scale;
      k.os('capture', Math.max(0, b.x - 10) * s, Math.max(0, b.y - 10) * s, (b.width + 20) * s, (b.height + 20) * s, path.join(shots, name + '.png'));
    };
    await cap('r1-first-run');

    let p = await ov.at('[data-act="dismiss-help"]');
    k.os('click', p.x, p.y); await k.sleep(300);
    let s = await ov.state(); f = k.fg();
    k.check('clique real em "Entendi" fecha a dica', s.help === false);
    k.check('…e o jogo continua com o foco', f.pid === arena.pid, JSON.stringify(f));

    p = await ov.at('#hero-btn');
    k.os('click', p.x, p.y); await k.sleep(300);
    f = k.fg();
    k.check('clique real em "Trocar" abre a grade de heróis', await ov.page.evaluate(() => !document.getElementById('heroes').hidden));
    k.check('…e o jogo continua com o foco', f.pid === arena.pid, JSON.stringify(f));
    p = await ov.at('#heroes [data-id="largo"]');
    k.os('click', p.x, p.y); await k.sleep(300);
    s = await ov.state(); f = k.fg();
    k.check('clique real troca o herói e fecha a grade', s.hero === 'largo' && await ov.page.evaluate(() => document.getElementById('heroes').hidden), s.hero);
    k.check('…e o jogo continua com o foco', f.pid === arena.pid, JSON.stringify(f));
    k.check('clique no overlay não vaza para o jogo', (await arena.clicks()) === clicks0, `${await arena.clicks()} x ${clicks0}`);

    k.os('keys', 'q,w'); await k.sleep(250);
    k.check('teclas continuam indo para o jogo', (await arena.keys()).includes('q,w'), await arena.keys());
    await cap('r1-compact-largo');

    p = await ov.at('#gold');
    k.os('click', p.x, p.y); await k.sleep(600);
    i = await ov.info(); f = k.fg();
    k.check('clicar no campo de ouro dá o teclado ao overlay', f.pid === ov.pid && i.focused, JSON.stringify({ f, focused: i.focused }));
    if (f.pid === ov.pid) {
      k.os('keys', '1,2,5,0'); await k.sleep(300);
      s = await ov.state();
      k.check('digitação real entra no campo de ouro', s.gold === '1250', `${s.gold} ativo=${s.active}`);
      await cap('r1-gold-typing');
      k.os('keys', 'ENTER'); await k.sleep(700);
      i = await ov.info(); f = k.fg();
      k.check('Enter devolve o foco ao jogo', f.pid === arena.pid, JSON.stringify(f));
      k.check('overlay segue visível, no topo e sem foco depois do Enter', i.visible && i.top && !i.focusable && !i.focused, JSON.stringify(i));
      k.os('keys', 'e'); await k.sleep(250);
      k.check('depois do Enter as teclas voltam para o jogo', (await arena.keys()).endsWith('e'), await arena.keys());
    }

    p = await ov.at('#q');
    k.os('click', p.x, p.y); await k.sleep(600);
    f = k.fg();
    k.check('clicar na busca dá o teclado ao overlay', f.pid === ov.pid, JSON.stringify(f));
    if (f.pid === ov.pid) {
      k.os('keys', 's,a,n,g,e'); await k.sleep(350);
      await cap('r1-search');
      k.os('keys', 'ENTER'); await k.sleep(350);
      s = await ov.state();
      k.check('busca + Enter adiciona o item na mochila', s.bag.some((b) => b.startsWith('Sange')), JSON.stringify(s.bag));
      f = k.fg();
      k.check('depois de adicionar, o cursor continua na busca', f.pid === ov.pid && s.active === 'q', `${f.pid === ov.pid} ativo=${s.active}`);
      k.os('keys', 'ESC'); await k.sleep(700);
      f = k.fg(); i = await ov.info();
      k.check('Esc devolve o foco ao jogo', f.pid === arena.pid && i.visible && !i.focusable, JSON.stringify({ f, i }));
    }

    // Clicar no jogo com o teclado no overlay
    p = await ov.at('#gold');
    k.os('click', p.x, p.y); await k.sleep(600);
    f = k.fg();
    if (f.pid === ov.pid) {
      const c1 = await arena.clicks();
      k.os('click', 1200, 600); await k.sleep(700);
      f = k.fg(); i = await ov.info();
      k.check('clicar no jogo devolve o foco a ele', f.pid === arena.pid, JSON.stringify(f));
      k.check('…o clique chega no jogo', (await arena.clicks()) === c1 + 1, `${await arena.clicks()} x ${c1 + 1}`);
      k.check('…e o overlay volta a não pegar foco, visível e no topo', i.visible && i.top && !i.focusable, JSON.stringify(i));
    } else k.check('pegar teclado pela segunda vez', false, JSON.stringify(f));

    // Clique num botão com o teclado no overlay: ação + volta ao jogo
    p = await ov.at('#gold');
    k.os('click', p.x, p.y); await k.sleep(600);
    if (k.fg().pid === ov.pid) {
      p = await ov.at('#stages [data-id="2"]');
      k.os('click', p.x, p.y); await k.sleep(800);
      s = await ov.state(); f = k.fg(); i = await ov.info();
      k.check('clicar num botão depois de digitar executa a ação', s.stage === '2', s.stage);
      k.check('…e devolve o foco ao jogo', f.pid === arena.pid && i.visible, JSON.stringify({ f, visible: i.visible }));
    }
    k.check('sem erros na página', ov.errors.length === 0, ov.errors.join(' | '));
  } finally {
    if (ov) await ov.app.close().catch(() => {});
    await arena.app.close().catch(() => {});
  }
  const bad = k.results.filter((r) => !r.ok);
  console.log(`\n${k.results.length - bad.length}/${k.results.length} ok`);
  process.exitCode = bad.length ? 1 : 0;
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });

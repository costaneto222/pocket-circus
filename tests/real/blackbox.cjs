// Teste caixa-preta do app EMPACOTADO (release/win-unpacked): só mouse, teclado, capturas e arquivos.
// As posições dos botões vêm da versão de desenvolvimento, que tem a mesma tela.
const path = require('node:path'); const fs = require('node:fs');
const { spawn } = require('node:child_process');
const root = process.argv[2], scratch = process.argv[3], exe = process.argv[4];
const k = require('./lib.cjs').setup(root, scratch);
const shots = path.join(scratch, 'shots');
const measure = (page, sel) => page.evaluate((s) => { const b = document.querySelector(s).getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; }, sel);
(async () => {
  // 1) medir na versão de desenvolvimento
  const udRef = path.join(scratch, 'ud-packref'); fs.rmSync(udRef, { recursive: true, force: true });
  const ref = await k.launchOverlay(udRef);
  const pos = {}; let win;
  try {
    win = (await ref.info()).bounds;
    pos.dismiss = await measure(ref.page, '[data-act="dismiss-help"]');
    await ref.page.click('[data-act="dismiss-help"]');
    pos.heroBtn = await measure(ref.page, '#hero-btn');
    await ref.page.click('#hero-btn');
    pos.gyro = await measure(ref.page, '#heroes [data-id="gyro"]');
    pos.largo = await measure(ref.page, '#heroes [data-id="largo"]');
    await ref.page.click('#hero-btn');
    pos.q = await measure(ref.page, '#q');
    pos.menu = await measure(ref.page, '#b-menu');
    await ref.page.click('#b-menu');
    pos.quit = await measure(ref.page, '[data-act="quit"]');
  } finally { await ref.app.close().catch(() => {}); }
  console.log('posições (dentro da janela)', JSON.stringify(pos), 'janela', JSON.stringify(win));
  const S = (p) => [win.x + p.x, win.y + p.y];

  // 2) app empacotado por cima da "arena"
  const arena = await k.launchArena();
  const ud = path.join(scratch, 'ud-pack'); fs.rmSync(ud, { recursive: true, force: true });
  let child;
  try {
    k.os('click', 1200, 600); await k.sleep(400);
    if (k.fg().pid !== arena.pid) throw new Error('arena sem foco');
    const env = { ...process.env, CIRCO_USER_DATA: ud }; delete env.CIRCO_TEST; delete env.ELECTRON_RUN_AS_NODE;
    child = spawn(exe, [], { env, stdio: 'ignore' });
    let exited = null; child.once('exit', (code) => { exited = code; });
    await k.sleep(6000);
    k.check('empacotado: abre e continua aberto', exited === null);
    k.check('empacotado: abrir não tira o foco do jogo', k.fg().pid === arena.pid, JSON.stringify(k.fg()));
    const cap = (name, x = win.x - 10, y = win.y - 10, w = win.width + 20, h = win.height + 20) => k.os('capture', x, y, w, h, path.join(shots, name + '.png'));
    cap('p1-first-run');
    cap('p1-tray', 1500, 1036, 420, 44);

    const c0 = await arena.clicks();
    k.os('click', ...S(pos.dismiss)); await k.sleep(500);
    k.os('click', ...S(pos.heroBtn)); await k.sleep(600);
    k.os('click', ...S(pos.gyro)); await k.sleep(900);
    cap('p2-gyro');
    k.check('empacotado: cliques no painel não vazam para o jogo nem tiram o foco', (await arena.clicks()) === c0 && k.fg().pid === arena.pid);
    let st = JSON.parse(fs.readFileSync(path.join(ud, 'state.json'), 'utf8'));
    k.check('empacotado: clique real troca o herói e grava', st.hero === 'gyro', st.hero);

    k.os('click', ...S(pos.q)); await k.sleep(500);
    k.check('empacotado: clicar na busca dá o teclado ao painel', k.fg().pid === child.pid || k.fg().title === 'Circo de bolso', JSON.stringify(k.fg()));
    k.os('keys', 's,a,n,g,e'); await k.sleep(500);
    cap('p3-search');
    k.os('keys', 'ENTER'); await k.sleep(900);
    st = JSON.parse(fs.readFileSync(path.join(ud, 'state.json'), 'utf8'));
    k.check('empacotado: digitar na busca + Enter adiciona o item', st.runs.gyro.inv['Sange'] === 1, JSON.stringify(st.runs.gyro.inv));
    k.check('empacotado: depois do Enter o painel continua com o teclado (para adicionar mais itens)', k.fg().pid !== arena.pid, JSON.stringify(k.fg()));
    k.os('keys', 'ESC'); await k.sleep(800);
    k.check('empacotado: Esc devolve o foco ao jogo', k.fg().pid === arena.pid, JSON.stringify(k.fg()));
    const keys0 = await arena.keys();
    k.os('keys', 'q,w'); await k.sleep(300);
    k.check('empacotado: depois do Esc as teclas vão para o jogo', (await arena.keys()) !== keys0, await arena.keys());

    k.os('keys', 'ctrl+shift+M'); await k.sleep(900);
    k.os('capture', 420, 140, 1080, 760, path.join(shots, 'p4-full.png'));
    k.os('keys', 'ctrl+shift+M'); await k.sleep(900);
    k.os('keys', 'ctrl+shift+O'); await k.sleep(600);
    cap('p5-hidden');
    k.os('keys', 'ctrl+shift+O'); await k.sleep(600);
    cap('p6-shown');
    k.check('empacotado: atalhos não tiram o foco do jogo', k.fg().pid === arena.pid, JSON.stringify(k.fg()));

    // Clique atravessa: o clique passa para o jogo; desligando, o painel volta a receber.
    const readState = () => JSON.parse(fs.readFileSync(path.join(ud, 'state.json'), 'utf8'));
    const cA = await arena.clicks();
    k.os('keys', 'ctrl+shift+C'); await k.sleep(600);
    cap('p6b-through');
    k.os('click', ...S(pos.heroBtn)); await k.sleep(900);
    k.check('empacotado: com clique atravessa, o clique vai para o jogo e o painel não muda', (await arena.clicks()) === cA + 1 && readState().hero === 'gyro', `jogo ${(await arena.clicks()) - cA}, herói ${readState().hero}`);
    k.os('keys', 'ctrl+shift+C'); await k.sleep(600);
    k.os('click', ...S(pos.heroBtn)); await k.sleep(600);
    k.os('click', ...S(pos.largo)); await k.sleep(900);
    k.check('empacotado: desligando o clique atravessa, o painel volta a receber o clique', readState().hero === 'largo' && (await arena.clicks()) === cA + 1, `jogo ${(await arena.clicks()) - cA}, herói ${readState().hero}`);

    // Arrastar pela barra de título (mesmo caminho do redimensionar).
    k.os('drag', win.x + 110, win.y + 22, win.x + 110 + 240, win.y + 22 + 70); await k.sleep(800);
    win = { ...win, x: win.x + 240, y: win.y + 70 };
    k.check('empacotado: arrastar não tira o foco do jogo', k.fg().pid === arena.pid, JSON.stringify(k.fg()));
    cap('p6c-moved');

    k.os('click', ...S(pos.menu)); await k.sleep(500);
    cap('p7-menu');
    k.os('click', ...S(pos.quit));
    for (let i = 0; i < 40 && exited === null; i++) await k.sleep(250);
    k.check('empacotado: "Sair do app" encerra', exited !== null, `código ${exited}`);
    const w = JSON.parse(fs.readFileSync(path.join(ud, 'window.json'), 'utf8'));
    k.check('empacotado: ao sair grava janela e preferências', w.mode === 'compact' && w.tipSeen === true && w.bounds.compact.width === 320, JSON.stringify(w));
    k.check('empacotado: a janela arrastada ficou gravada no lugar novo', w.bounds.compact.x === win.x && w.bounds.compact.y === win.y, JSON.stringify(w.bounds.compact));
    k.check('empacotado: nenhum erro registrado', !fs.existsSync(path.join(ud, 'error.log')), fs.existsSync(path.join(ud, 'error.log')) ? fs.readFileSync(path.join(ud, 'error.log'), 'utf8').slice(0, 400) : '');
    console.log('arquivos na pasta de dados:', fs.readdirSync(ud).filter((f) => /json|log/.test(f)).join(', '));
  } finally {
    if (child && child.exitCode === null) child.kill();
    await arena.app.close().catch(() => {});
  }
  const bad = k.results.filter((r) => !r.ok);
  console.log(`\n${k.results.length - bad.length}/${k.results.length} ok`);
  process.exitCode = bad.length ? 1 : 0;
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });

// Janela: atalhos globais, clique atravessa, arrastar, redimensionar, bandeja, persistência.
const path = require('node:path'); const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const root = process.argv[2], scratch = process.argv[3];
const k = require('./lib.cjs').setup(root, scratch);
(async () => {
  const shots = path.join(scratch, 'shots');
  const arena = await k.launchArena();
  let ov;
  try {
    k.os('click', 1200, 600); await k.sleep(400);
    let f = k.fg();
    if (f.pid !== arena.pid) throw new Error('não consegui ativar a arena; abortando');
    const ud = path.join(scratch, 'ud-real2'); fs.rmSync(ud, { recursive: true, force: true });
    ov = await k.launchOverlay(ud);
    await k.sleep(500);
    let i = await ov.info(); const scale = i.scale;
    const cap = async (name) => {
      const b = (await ov.info()).bounds;
      k.os('capture', Math.max(0, b.x - 10) * scale, Math.max(0, b.y - 10) * scale, (b.width + 20) * scale, (b.height + 20) * scale, path.join(shots, name + '.png'));
    };
    const boot = await ov.page.evaluate(() => [...document.querySelectorAll('#keys li')].map((li) => li.textContent + (li.querySelector('.bad') ? ' [FALHOU]' : '')));
    k.check('os quatro atalhos globais foram registrados ("Olhar a loja" vem ligado)', boot.length === 4 && !boot.some((b) => b.includes('FALHOU')), boot.join(' | '));
    await ov.page.click('[data-act="dismiss-help"]');

    // Ctrl+Shift+O
    k.os('keys', 'ctrl+shift+O'); await k.sleep(400);
    i = await ov.info(); f = k.fg();
    k.check('Ctrl+Shift+O esconde o painel', i.visible === false);
    k.check('…e o jogo continua com o foco', f.pid === arena.pid, JSON.stringify(f));
    k.os('keys', 'ctrl+shift+O'); await k.sleep(400);
    i = await ov.info(); f = k.fg();
    k.check('Ctrl+Shift+O mostra de novo, no topo, sem pegar foco', i.visible && i.top && !i.focused && f.pid === arena.pid, JSON.stringify({ i, f }));

    // Ctrl+Shift+M
    k.os('keys', 'ctrl+shift+M'); await k.sleep(600);
    let s = await ov.state(); i = await ov.info(); f = k.fg();
    k.check('Ctrl+Shift+M abre o modo completo', s.mode === 'full' && i.bounds.width >= 720, JSON.stringify(i.bounds));
    k.check('…e o jogo continua com o foco', f.pid === arena.pid, JSON.stringify(f));
    await cap('r2-full-over-arena');
    k.os('keys', 'ctrl+shift+M'); await k.sleep(600);
    s = await ov.state(); i = await ov.info();
    k.check('Ctrl+Shift+M volta ao compacto no mesmo lugar', s.mode === 'compact' && i.bounds.width === 320 && i.bounds.x === 12 && i.bounds.y === 96, JSON.stringify(i.bounds));

    // Ctrl+Shift+C
    const c0 = await arena.clicks();
    k.os('keys', 'ctrl+shift+C'); await k.sleep(400);
    s = await ov.state();
    k.check('Ctrl+Shift+C liga o clique atravessa (aviso aparece)', s.through === true);
    let p = await ov.at('#hero-btn');
    k.os('click', p.x, p.y); await k.sleep(300);
    s = await ov.state();
    const gridShut = () => ov.page.evaluate(() => document.getElementById('heroes').hidden);
    k.check('com clique atravessa, o clique passa para o jogo', (await arena.clicks()) === c0 + 1 && s.hero === 'lc' && (await gridShut()), `jogo ${await arena.clicks()} x ${c0 + 1}, herói ${s.hero}`);
    await cap('r2-click-through');
    k.os('keys', 'ctrl+shift+C'); await k.sleep(400);
    p = await ov.at('#hero-btn'); // o aviso some e o layout sobe: recalcula
    k.os('click', p.x, p.y); await k.sleep(300);
    p = await ov.at('#heroes [data-id="gyro"]');
    k.os('click', p.x, p.y); await k.sleep(300);
    s = await ov.state();
    k.check('Ctrl+Shift+C de novo: o painel volta a receber cliques', s.through === false && s.hero === 'gyro' && (await arena.clicks()) === c0 + 1, JSON.stringify({ through: s.through, hero: s.hero }));

    // Opacidade 30%
    await ov.page.evaluate(() => { const o = document.getElementById('opacity'); o.value = '30'; o.dispatchEvent(new Event('input', { bubbles: true })); });
    await k.sleep(300);
    await cap('r2-opacity-30');
    await ov.page.evaluate(() => { const o = document.getElementById('opacity'); o.value = '55'; o.dispatchEvent(new Event('input', { bubbles: true })); });

    // Arrastar pela barra
    let b0 = (await ov.info()).bounds;
    k.os('drag', (b0.x + 110) * scale, (b0.y + 22) * scale, (b0.x + 110 + 240) * scale, (b0.y + 22 + 70) * scale);
    await k.sleep(400);
    let b1 = (await ov.info()).bounds; f = k.fg();
    k.check('arrastar pela barra move a janela', Math.abs(b1.x - b0.x - 240) <= 2 && Math.abs(b1.y - b0.y - 70) <= 2 && b1.width === b0.width && b1.height === b0.height, `${JSON.stringify(b0)} -> ${JSON.stringify(b1)}`);
    k.check('…sem tirar o foco do jogo', f.pid === arena.pid, JSON.stringify(f));

    // Redimensionar pelo canto e pela borda esquerda
    k.os('drag', (b1.x + b1.width - 6) * scale, (b1.y + b1.height - 6) * scale, (b1.x + b1.width - 6 + 80) * scale, (b1.y + b1.height - 6 + 50) * scale);
    await k.sleep(400);
    let b2 = (await ov.info()).bounds;
    k.check('redimensionar pelo canto inferior direito', Math.abs(b2.width - b1.width - 80) <= 2 && Math.abs(b2.height - b1.height - 50) <= 2 && b2.x === b1.x && b2.y === b1.y, `${JSON.stringify(b1)} -> ${JSON.stringify(b2)}`);
    k.os('drag', (b2.x + 2) * scale, (b2.y + 300) * scale, (b2.x + 2 - 40) * scale, (b2.y + 300) * scale);
    await k.sleep(400);
    let b3 = (await ov.info()).bounds;
    k.check('redimensionar pela borda esquerda', Math.abs(b3.width - b2.width - 40) <= 2 && Math.abs(b3.x - (b2.x - 40)) <= 2 && b3.height === b2.height, `${JSON.stringify(b2)} -> ${JSON.stringify(b3)}`);
    // Tamanho mínimo
    k.os('drag', (b3.x + b3.width - 6) * scale, (b3.y + b3.height - 6) * scale, (b3.x + 60) * scale, (b3.y + 60) * scale);
    await k.sleep(400);
    let b4 = (await ov.info()).bounds;
    k.check('respeita o tamanho mínimo ao encolher', b4.width === 280 && b4.height === 300, JSON.stringify(b4));
    k.os('drag', (b4.x + b4.width - 6) * scale, (b4.y + b4.height - 6) * scale, (b4.x + 340 - 6) * scale, (b4.y + 600 - 6) * scale);
    await k.sleep(400);
    const bFinal = (await ov.info()).bounds;
    await cap('r2-moved-op55');

    // Bandeja
    const tray = await ov.app.evaluate(() => { const t = globalThis.__circoTest; const b = t.tray().getBounds(); return { b, labels: t.menu().map((m) => m.label || '-') }; });
    console.log('bandeja', JSON.stringify(tray));
    k.check('ícone da bandeja existe com mostrar/esconder, modo compacto e sair', tray.b.width > 0 && tray.labels.includes('Esconder') && tray.labels.includes('Modo compacto') && tray.labels.includes('Sair'), tray.labels.join(', '));
    await ov.app.evaluate(() => globalThis.__circoTest.menu().find((m) => m.label === 'Esconder').click());
    await k.sleep(300);
    k.check('bandeja: "Esconder" esconde', (await ov.info()).visible === false);
    await ov.app.evaluate(() => globalThis.__circoTest.tray().emit('click'));
    await k.sleep(300);
    k.check('bandeja: clique no ícone mostra', (await ov.info()).visible === true);
    await ov.app.evaluate(() => globalThis.__circoTest.menu().find((m) => m.label === 'Modo compacto').click());
    await k.sleep(500);
    k.check('bandeja: "Modo compacto" alterna para o completo', (await ov.state()).mode === 'full');
    await ov.app.evaluate(() => globalThis.__circoTest.menu().find((m) => m.label === 'Modo compacto').click());
    await k.sleep(500);
    k.check('…e de volta ao compacto com o tamanho ajustado', (await ov.state()).mode === 'compact' && (await ov.info()).bounds.width === bFinal.width);

    // Segunda instância: não abre outra, mostra a que existe
    k.os('keys', 'ctrl+shift+O'); await k.sleep(400);
    const exe = require(path.join(root, 'node_modules', 'electron'));
    const second = spawnSync(exe, ['.'], { cwd: root, env: { ...process.env, CIRCO_USER_DATA: ud }, timeout: 20000 });
    await k.sleep(500);
    k.check('abrir de novo não cria segunda cópia e traz o painel de volta', second.status === 0 && (await ov.info()).visible === true, `saída ${second.status}`);

    // Estado e saída pela bandeja
    await ov.page.fill('#gold', '2750');
    await ov.page.click('#stages [data-id="3"]');
    await k.sleep(200);
    const proc = ov.app.process();
    const closed = new Promise((r) => proc.once('exit', r));
    await ov.app.evaluate(() => { globalThis.__circoTest.menu().find((m) => m.label === 'Sair').click(); }).catch(() => {});
    await Promise.race([closed, k.sleep(8000)]);
    k.check('bandeja: "Sair" encerra o app', proc.exitCode !== null, `exitCode ${proc.exitCode}`);
    const win = JSON.parse(fs.readFileSync(path.join(ud, 'window.json'), 'utf8'));
    const st = JSON.parse(fs.readFileSync(path.join(ud, 'state.json'), 'utf8'));
    console.log('window.json', JSON.stringify(win));
    k.check('ao sair, posição, tamanho, opacidade e modo ficam gravados', win.mode === 'compact' && win.opacity === 0.55 && win.bounds.compact.x === bFinal.x && win.bounds.compact.width === bFinal.width && win.tipSeen === true, JSON.stringify(win.bounds.compact));
    k.check('ao sair, o estado da run fica gravado por herói', st.hero === 'gyro' && st.runs.gyro.gold === 2750 && st.runs.gyro.stage === 3 && st.runs.lc.gold === 0, JSON.stringify(st.runs.gyro));
    ov = null;

    // Reabrir: tudo volta
    ov = await k.launchOverlay(ud);
    await k.sleep(500);
    i = await ov.info(); s = await ov.state();
    const op = await ov.page.evaluate(() => getComputedStyle(document.getElementById('app')).getPropertyValue('--a'));
    k.check('reabrir restaura posição e tamanho', i.bounds.x === bFinal.x && i.bounds.y === bFinal.y && i.bounds.width === bFinal.width && i.bounds.height === bFinal.height, `${JSON.stringify(i.bounds)} x ${JSON.stringify(bFinal)}`);
    k.check('reabrir restaura opacidade, modo, herói, ato e ouro', op.trim() === '0.55' && s.mode === 'compact' && s.hero === 'gyro' && s.stage === '3' && s.gold === '2750' && s.help === false, JSON.stringify({ op, ...s }));
    k.check('sem erros na página', ov.errors.length === 0, ov.errors.join(' | '));
  } finally {
    if (ov) await ov.app.close().catch(() => {});
    await arena.app.close().catch(() => {});
  }
  const bad = k.results.filter((r) => !r.ok);
  console.log(`\n${k.results.length - bad.length}/${k.results.length} ok`);
  process.exitCode = bad.length ? 1 : 0;
})().catch((e) => { console.error('FALHOU', e.message); process.exit(1); });

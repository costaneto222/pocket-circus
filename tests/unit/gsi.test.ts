/**
 * Receptor do jogo: aceita só o que o jogo envia (POST com a chave certa, vindo deste
 * PC), entrega ao app sem os dados pessoais, só grava em arquivo com a gravação ligada e
 * nunca escuta fora de 127.0.0.1.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { connect } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { dropChat, GsiReceiver, loadGsiConfig, redact, sanitizeGsiConfig, signature, type ReceiverOptions } from '../../src/main/gsi';

const TOKEN = 'chave-de-teste-0123456789';

function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'circo-gsi-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function receiver(t: TestContext, extra: Partial<ReceiverOptions> = {}): Promise<{ rx: GsiReceiver; dir: string; port: number }> {
  const dir = extra.dir ?? tempDir(t);
  // Por padrão estes testes olham a gravação em arquivo; os do preenchimento passam record: false.
  const rx = new GsiReceiver({ config: { port: 0, token: TOKEN }, dir, record: true, ...extra });
  t.after(() => rx.stop());
  assert.equal(await rx.start(), 'listening');
  return { rx, dir, port: rx.port! };
}

interface Reply {
  status: number;
  body: string;
}

function send(port: number, body: string | Buffer, options: { method?: string; headers?: Record<string, string> } = {}): Promise<Reply> {
  return new Promise<Reply>((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port, path: '/', method: options.method ?? 'POST', headers: { 'Content-Type': 'application/json', ...options.headers }, agent: false },
      (res) => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (text += chunk));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: text }));
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

const PLAYER = { steamid: '76561190000000000', accountid: '12345', name: 'Fulano de Tal', activity: 'playing', gold: 625, team_name: 'radiant' };

function packet(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    provider: { name: 'Dota 2', appid: 570, version: 47, timestamp: 1_800_000_000 },
    map: { name: 'midway', matchid: '0', game_time: 95, clock_time: 5, game_state: 'DOTA_GAMERULES_STATE_GAME_IN_PROGRESS', customgamename: '' },
    player: PLAYER,
    hero: { id: 104, name: 'npc_dota_hero_legion_commander', level: 3, alive: true },
    items: { slot0: { name: 'item_blades_of_attack', charges: 0 }, slot1: { name: 'empty' }, stash0: { name: 'empty' } },
    previously: { player: { gold: 600, name: 'Nome Antigo' } },
    auth: { token: TOKEN },
    ...over,
  };
}

/** O mesmo pacote, só com outro valor de ouro. */
const withGold = (gold: number): Record<string, unknown> => packet({ player: { ...PLAYER, gold } });

const post = (port: number, body: Record<string, unknown>): Promise<Reply> => send(port, JSON.stringify(body));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((session) => readdirSync(join(dir, session)).map((f) => `${session}/${f}`));
}

function snapshots(dir: string): { text: string; pacote: Record<string, Record<string, unknown>> }[] {
  return files(dir)
    .filter((f) => /retrato-\d+\.json$/.test(f))
    .sort()
    .map((f) => {
      const text = readFileSync(join(dir, f), 'utf8');
      return { text, pacote: (JSON.parse(text) as { pacote: Record<string, Record<string, unknown>> }).pacote };
    });
}

test('pacote do jogo com a chave certa: responde 200 e guarda um retrato sem chave e sem dados pessoais', async (t) => {
  const { rx, dir, port } = await receiver(t);
  assert.deepEqual(await post(port, packet()), { status: 200, body: 'ok' });
  assert.equal(rx.counters.packets, 1);
  assert.equal(rx.counters.saved, 1);

  const [snap] = snapshots(dir);
  assert.ok(snap, 'gravou um retrato');
  assert.doesNotMatch(snap.text, new RegExp(TOKEN), 'a chave não vai para o disco');
  assert.doesNotMatch(snap.text, /76561190000000000|12345|Fulano|Nome Antigo/, 'identificadores e nome do jogador não vão para o disco');
  assert.equal(snap.pacote.auth, undefined);
  assert.equal(snap.pacote.player!.name, '[omitido]');
  assert.equal(snap.pacote.player!.steamid, '[omitido]');
  // O que interessa ao painel continua lá.
  assert.equal(snap.pacote.player!.gold, 625);
  assert.equal(snap.pacote.hero!.name, 'npc_dota_hero_legion_commander');
  assert.deepEqual(snap.pacote.items!.slot0, { name: 'item_blades_of_attack', charges: 0 });
  assert.equal(snap.pacote.provider!.name, 'Dota 2');

  await rx.stop();
  const session = readdirSync(dir)[0]!;
  const campos = JSON.parse(readFileSync(join(dir, session, 'campos.json'), 'utf8')) as Record<string, string>;
  assert.equal(campos['hero.name'], 'npc_dota_hero_legion_commander');
  assert.equal(campos['items.slot0.name'], 'item_blades_of_attack');
  assert.equal(campos['player.gold'], '625');
  assert.equal(campos['player.name'], '[omitido]');
  assert.equal(campos['auth.token'], undefined);
  const resumo = JSON.parse(readFileSync(join(dir, session, 'resumo.json'), 'utf8')) as Record<string, unknown>;
  assert.equal(resumo.pacotes_aceitos, 1);
  assert.equal(resumo.retratos_gravados, 1);
});

test('chave errada ou ausente: 401 e nada do pacote é guardado', async (t) => {
  const { rx, dir, port } = await receiver(t);
  assert.equal((await post(port, packet({ auth: { token: 'outra-chave-qualquer-000' } }))).status, 401);
  assert.equal((await post(port, packet({ auth: undefined }))).status, 401);
  assert.equal((await post(port, packet({ auth: { token: `${TOKEN}x` } }))).status, 401);
  assert.equal((await post(port, packet({ auth: { token: TOKEN.slice(0, -1) } }))).status, 401);
  assert.equal(rx.counters.packets, 0);
  assert.equal(rx.refused, 4);
  assert.deepEqual(snapshots(dir), []);
  await rx.stop();
  const all = files(dir);
  assert.deepEqual(all.map((f) => f.split('/')[1]).sort(), ['campos.json', 'resumo.json'], 'só o resumo, que conta as recusas');
  for (const f of all) assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /legion_commander|Fulano|76561190000000000/);
});

test('só aceita POST, e recusa pedido vindo de navegador ou com outro endereço', async (t) => {
  const { rx, dir, port } = await receiver(t);
  const body = JSON.stringify(packet());
  assert.equal((await send(port, '', { method: 'GET' })).status, 405);
  assert.equal((await send(port, body, { method: 'PUT' })).status, 405);
  assert.equal((await send(port, '', { method: 'OPTIONS' })).status, 405);
  // Uma página aberta no navegador que tente mandar dados para o app.
  assert.equal((await send(port, body, { headers: { Origin: 'https://exemplo.com' } })).status, 403);
  assert.equal((await send(port, body, { headers: { Origin: 'null' } })).status, 403);
  // Um site que aponte o próprio nome para 127.0.0.1.
  assert.equal((await send(port, body, { headers: { Host: `exemplo.com:${port}` } })).status, 403);
  assert.equal(rx.counters.packets, 0);
  assert.deepEqual(snapshots(dir), []);
  // O jeito do jogo continua valendo.
  assert.equal((await send(port, body, { headers: { Host: `127.0.0.1:${port}` } })).status, 200);
});

test('o que não é um objeto JSON é recusado sem derrubar o receptor', async (t) => {
  const { rx, port } = await receiver(t);
  assert.equal((await send(port, '{"auth": {"token"')).status, 400);
  assert.equal((await send(port, '')).status, 400);
  assert.equal((await send(port, '[1,2,3]')).status, 400);
  assert.equal((await send(port, '"texto"')).status, 400);
  assert.equal((await send(port, Buffer.from([0xff, 0xfe, 0x00, 0x01]))).status, 400);
  assert.equal(rx.counters.packets, 0);
  assert.equal((await post(port, packet())).status, 200);
});

test('pacote grande demais é cortado, e o receptor segue funcionando', async (t) => {
  const { rx, dir, port } = await receiver(t, { limits: { maxBody: 4000 } });
  const big = JSON.stringify(packet({ lixo: 'x'.repeat(20_000) }));
  // Com o tamanho declarado, é recusado antes de ler; sem ele, no meio do caminho.
  const declared = await send(port, big).catch(() => ({ status: 413, body: '' }));
  assert.equal(declared.status, 413);
  const chunked = await send(port, big, { headers: { 'Transfer-Encoding': 'chunked' } }).catch(() => ({ status: 413, body: '' }));
  assert.equal(chunked.status, 413);
  assert.equal(rx.counters.packets, 0);
  assert.deepEqual(snapshots(dir), []);
  assert.equal((await post(port, packet())).status, 200);
});

test('escuta só em 127.0.0.1: pelo endereço de rede do PC ninguém conecta', async (t) => {
  const { rx, port } = await receiver(t);
  assert.equal(rx.address, '127.0.0.1');
  const outside = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i!.address);
  for (const host of outside) {
    const reached = await new Promise<boolean>((resolve) => {
      const socket = connect({ host, port, timeout: 1500 });
      socket.once('connect', () => resolve(true));
      socket.once('error', () => resolve(false));
      socket.once('timeout', () => resolve(false));
      socket.once('close', () => resolve(false));
      t.after(() => socket.destroy());
    });
    assert.equal(reached, false, `conectou por ${host}`);
  }
});

test('porta ocupada: avisa em vez de quebrar, e ao parar a porta fica livre', async (t) => {
  const { rx, port, dir } = await receiver(t);
  const second = new GsiReceiver({ config: { port, token: TOKEN }, dir, record: true });
  t.after(() => second.stop());
  assert.equal(await second.start(), 'busy');
  assert.equal(second.listening, false);

  await rx.stop();
  assert.equal(rx.listening, false);
  await assert.rejects(post(port, packet()), /ECONNREFUSED/);
  assert.equal(await second.start(), 'listening');
  assert.equal((await post(port, packet())).status, 200);
});

test('ligar e desligar sem receber nada não deixa pasta nem arquivo', async (t) => {
  const { rx, dir } = await receiver(t);
  await rx.stop();
  assert.deepEqual(readdirSync(dir), []);
});

test('guarda retrato novo quando muda item, herói ou fase, e de tempos em tempos durante a partida', async (t) => {
  let now = Date.UTC(2026, 11, 16, 20, 0, 0);
  const { rx, dir, port } = await receiver(t, { now: () => now });
  const step = async (ms: number, body: Record<string, unknown>): Promise<number> => {
    now += ms;
    assert.equal((await post(port, body)).status, 200);
    return rx.counters.saved;
  };
  assert.equal(await step(0, packet()), 1);
  // Só o ouro mudou: conta o pacote, mas não repete o retrato.
  assert.equal(await step(500, withGold(700)), 1);
  assert.equal(await step(500, withGold(750)), 1);
  // Comprou um item: retrato novo (respeitado o intervalo mínimo).
  const bought = packet({ items: { slot0: { name: 'item_blades_of_attack' }, slot1: { name: 'item_broadsword' } } });
  assert.equal(await step(500, bought), 1, 'antes do intervalo mínimo ainda não');
  assert.equal(await step(2000, bought), 2);
  assert.equal(await step(3000, bought), 2);
  // Mudou a fase do jogo.
  const post_game = { ...bought, map: { ...(bought.map as object), game_state: 'DOTA_GAMERULES_STATE_POST_GAME' } };
  assert.equal(await step(3000, post_game), 3);
  // Sem mudança, um retrato a cada 30 segundos de partida.
  assert.equal(await step(29_000, post_game), 3);
  assert.equal(await step(2000, post_game), 4);
  // No menu do jogo (sem partida) o mesmo pacote não se repete em disco.
  const menu = { provider: { name: 'Dota 2', appid: 570 }, auth: { token: TOKEN } };
  assert.equal(await step(3000, menu), 5);
  assert.equal(await step(60_000, menu), 5);
  assert.equal(await step(60_000, menu), 5);
  assert.equal(rx.counters.packets, 12);
  assert.equal(snapshots(dir).length, 5);
});

test('o limite de espaço vale entre sessões: cheio, segue contando mas não grava mais retratos', async (t) => {
  const dir = tempDir(t);
  let now = Date.UTC(2026, 11, 16, 21, 0, 0);
  const limits = { maxFiles: 6, snapshotMinGapMs: 0 };
  const first = await receiver(t, { dir, limits, now: () => now });
  for (let i = 0; i < 8; i++) {
    now += 1000;
    await post(first.port, packet({ hero: { name: 'npc_dota_hero_legion_commander', level: i } }));
  }
  assert.equal(first.rx.counters.packets, 8);
  assert.equal(first.rx.counters.saved, 4, 'seis arquivos no total: quatro retratos, resumo e mapa de campos');
  assert.equal(first.rx.counters.full, true);
  await first.rx.stop();
  assert.equal(files(dir).length, 6);

  now += 60_000;
  const second = await receiver(t, { dir, limits, now: () => now });
  assert.equal(second.rx.counters.full, true, 'a sessão seguinte já começa cheia');
  await post(second.port, packet());
  assert.equal(second.rx.counters.packets, 1);
  assert.equal(second.rx.counters.saved, 0);
  assert.equal(snapshots(dir).length, 4);
});

test('dados pessoais: some o identificador onde estiver e o nome só onde é de jogador', () => {
  const clean = redact({
    player: { team2: { player0: { steamid: '1', accountid: '2', name: 'A', gold: 10 }, player1: { name: 'B' } } },
    previously: { player: { name: 'C' } },
    hero: { name: 'npc_dota_hero_axe' },
    items: { slot0: { name: 'item_tango' } },
    outro: [{ steam_id: '3', name: 'D' }, { name: 'item_x' }],
  }) as Record<string, unknown>;
  assert.deepEqual(clean, {
    player: {
      team2: {
        player0: { steamid: '[omitido]', accountid: '[omitido]', name: '[omitido]', gold: 10 },
        player1: { name: '[omitido]' },
      },
    },
    previously: { player: { name: '[omitido]' } },
    hero: { name: 'npc_dota_hero_axe' },
    items: { slot0: { name: 'item_tango' } },
    outro: [{ steam_id: '[omitido]', name: '[omitido]' }, { name: 'item_x' }],
  });
});

test('a assinatura ignora o que muda o tempo todo (ouro, relógio) e reage a item, herói e fase', () => {
  const base = packet();
  const same = packet({ player: { ...PLAYER, gold: 9999 }, map: { ...(base.map as object), game_time: 400, clock_time: 300 } });
  assert.equal(signature(base), signature(same));
  assert.notEqual(signature(base), signature(packet({ hero: { name: 'npc_dota_hero_axe', level: 3 } })));
  assert.notEqual(signature(base), signature(packet({ items: { slot0: { name: 'item_broadsword' } } })));
  assert.notEqual(signature(base), signature(packet({ map: { ...(base.map as object), game_state: 'DOTA_GAMERULES_STATE_PRE_GAME' } })));
  assert.notEqual(signature(base), signature(packet({ abilities: { ability0: { name: 'x' } } })), 'bloco novo no pacote');
});

test('configuração: só aceita porta e chave em formato válido, e o app nunca cria o arquivo', (t) => {
  assert.deepEqual(sanitizeGsiConfig({ v: 1, port: 38417, token: TOKEN }), { port: 38417, token: TOKEN });
  for (const bad of [
    undefined,
    null,
    'texto',
    [],
    {},
    { port: 38417 },
    { token: TOKEN },
    { port: '38417', token: TOKEN },
    { port: 80, token: TOKEN },
    { port: 70000, token: TOKEN },
    { port: 38417.5, token: TOKEN },
    { port: 38417, token: 'curta' },
    { port: 38417, token: 'com espaço e "aspas" 0123456789' },
  ]) {
    assert.equal(sanitizeGsiConfig(bad), undefined, JSON.stringify(bad));
  }
  const dir = tempDir(t);
  assert.equal(loadGsiConfig(join(dir, 'gsi.json')), undefined);
  assert.equal(existsSync(join(dir, 'gsi.json')), false);
  writeFileSync(join(dir, 'gsi.json'), 'quebrado');
  assert.equal(loadGsiConfig(join(dir, 'gsi.json')), undefined);
  assert.deepEqual(readdirSync(dir), ['gsi.json'], 'arquivo estragado fica como está');
  writeFileSync(join(dir, 'gsi.json'), JSON.stringify({ v: 1, port: 40123, token: TOKEN }));
  assert.deepEqual(loadGsiConfig(join(dir, 'gsi.json')), { port: 40123, token: TOKEN });
});

test('sem a gravação ligada, nada vai para o disco e o app recebe o pacote limpo', async (t) => {
  const got: Record<string, unknown>[] = [];
  const { rx, dir, port } = await receiver(t, { record: false, onPacket: (p) => got.push(p) });
  const chat = { event_type: 'chat_message', player_id: 1, message: 'texto que alguém escreveu', game_time: 90 };
  assert.equal((await post(port, packet({ events: [chat] }))).status, 200);
  assert.equal(rx.counters.packets, 1);
  assert.equal(rx.counters.saved, 0);
  assert.equal(rx.isRecording, false);
  await rx.stop();
  assert.deepEqual(readdirSync(dir), [], 'nem a pasta da sessão nasce');

  assert.equal(got.length, 1);
  const text = JSON.stringify(got[0]);
  assert.doesNotMatch(text, new RegExp(TOKEN), 'a chave não chega ao app');
  assert.doesNotMatch(text, /76561190000000000|12345|Fulano|Nome Antigo|alguém escreveu/, 'nem identificadores, nome ou chat');
  assert.equal((got[0]!.player as Record<string, unknown>).gold, 625);
});

test('a gravação liga e desliga com a escuta rodando, e cada vez que liga nasce uma sessão nova', async (t) => {
  let now = 1_000_000;
  const { rx, dir, port } = await receiver(t, { record: false, now: () => now });
  await post(port, packet());
  assert.deepEqual(readdirSync(dir), []);

  assert.equal(rx.setRecording(true), true);
  await post(port, packet());
  assert.equal(snapshots(dir).length, 1);
  rx.setRecording(false);
  await post(port, withGold(900));
  assert.equal(snapshots(dir).length, 1, 'desligada, não grava mais');

  now += 60_000;
  rx.setRecording(true);
  await post(port, packet());
  await rx.stop();
  assert.equal(readdirSync(dir).length, 2, 'duas sessões');
});

test('o texto do chat sai do pacote, o resto do evento fica', () => {
  const p: Record<string, unknown> = {
    events: [
      { event_type: 'chat_message', player_id: 1, message: 'oi' },
      { event_type: 'generic_event', data: '{"type":"CHAT_MESSAGE_ITEM_PURCHASE"}' },
    ],
  };
  dropChat(p);
  assert.deepEqual(p.events, [
    { event_type: 'chat_message', player_id: 1, message: '[omitido]' },
    { event_type: 'generic_event', data: '{"type":"CHAT_MESSAGE_ITEM_PURCHASE"}' },
  ]);
});

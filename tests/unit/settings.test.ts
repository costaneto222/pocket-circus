import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clampOpacity,
  defaultBounds,
  defaultSettings,
  fitBounds,
  MIN_SIZE,
  resizeRect,
  sanitizeSettings,
  type Rect,
} from '../../src/main/settings';

const FULL_HD: Rect = { x: 0, y: 0, width: 1920, height: 1080 };
const SECOND: Rect = { x: 1920, y: 0, width: 1280, height: 720 };

function inside(r: Rect, area: Rect): boolean {
  return r.x >= area.x && r.y >= area.y && r.x + r.width <= area.x + area.width && r.y + r.height <= area.y + area.height;
}

test('opacidade fica sempre entre 30% e 100%', () => {
  assert.equal(clampOpacity(0.05), 0.3);
  assert.equal(clampOpacity(7), 1);
  assert.equal(clampOpacity(0.555), 0.56);
  assert.equal(clampOpacity('0.5'), 0.9);
  assert.equal(clampOpacity(Number.NaN), 0.9);
});

test('arquivo de configuração estranho vira o padrão, sem quebrar', () => {
  for (const raw of [undefined, null, 42, 'x', [], { mode: 'gigante', opacity: 'muita', bounds: 7 }]) {
    assert.deepEqual(sanitizeSettings(raw), defaultSettings());
  }
});

test('configuração válida é mantida e retângulos inválidos são descartados', () => {
  const s = sanitizeSettings({
    mode: 'full',
    opacity: 0.45,
    tipSeen: true,
    keepGameFocus: false,
    bounds: {
      compact: { x: 10.4, y: 20.6, width: 320, height: 600 },
      full: { x: 0, y: 0, width: -5, height: 400 },
      outro: { x: 0, y: 0, width: 10, height: 10 },
    },
  });
  assert.equal(s.mode, 'full');
  assert.equal(s.opacity, 0.45);
  assert.equal(s.tipSeen, true);
  assert.equal(s.keepGameFocus, false);
  assert.deepEqual(s.bounds, { compact: { x: 10, y: 21, width: 320, height: 600 } });
});

test('gravar o que o jogo envia vem desligado e só liga com um "sim" explícito', () => {
  assert.equal(defaultSettings().gsiProbe, false);
  for (const raw of [{}, { v: 2, gsiProbe: 1 }, { v: 2, gsiProbe: 'true' }, { v: 2, gsiProbe: null }]) {
    assert.equal(sanitizeSettings(raw).gsiProbe, false, JSON.stringify(raw));
  }
  assert.equal(sanitizeSettings({ v: 2, gsiProbe: true }).gsiProbe, true);
});

test('ao atualizar da versão 1, a gravação da sonda desliga e o preenchimento fica ligado', () => {
  const s = sanitizeSettings({ v: 1, tipSeen: true, gsiProbe: true });
  assert.equal(s.gsiProbe, false);
  assert.equal(s.gsiLive, true);
  assert.equal(s.v, 2);
});

test('preencher sozinho vem ligado e só desliga com um "não" explícito', () => {
  assert.equal(defaultSettings().gsiLive, true);
  for (const raw of [{}, { gsiLive: 0 }, { gsiLive: 'false' }, { gsiLive: null }]) {
    assert.equal(sanitizeSettings(raw).gsiLive, true, JSON.stringify(raw));
  }
  assert.equal(sanitizeSettings({ gsiLive: false }).gsiLive, false);
});

test('posição inicial: compacto na lateral esquerda e fora da parte de baixo da tela', () => {
  const b = defaultBounds('compact', FULL_HD);
  assert.ok(inside(b, FULL_HD));
  assert.equal(b.width, 320);
  assert.ok(b.x < 40, 'fica colado à esquerda');
  assert.ok(b.y + b.height < FULL_HD.height * 0.75, 'não cobre o minimapa nem a barra do herói');
});

test('posição inicial: completo centralizado e cabendo em telas pequenas', () => {
  const b = defaultBounds('full', FULL_HD);
  assert.equal(b.x + b.width / 2, FULL_HD.width / 2);
  const small: Rect = { x: 0, y: 0, width: 800, height: 600 };
  assert.ok(inside(defaultBounds('full', small), small));
  assert.ok(inside(defaultBounds('compact', small), small));
});

test('janela salva num monitor que não existe mais volta para o principal', () => {
  const lost: Rect = { x: 5000, y: 300, width: 320, height: 600 };
  assert.deepEqual(fitBounds(lost, 'compact', [FULL_HD]), defaultBounds('compact', FULL_HD));
});

test('janela meio para fora da tela é puxada para dentro, sem mudar de tamanho', () => {
  const b = fitBounds({ x: 1800, y: 900, width: 320, height: 600 }, 'compact', [FULL_HD]);
  assert.deepEqual(b, { x: 1600, y: 480, width: 320, height: 600 });
  const c = fitBounds({ x: -200, y: -50, width: 320, height: 600 }, 'compact', [FULL_HD]);
  assert.deepEqual(c, { x: 0, y: 0, width: 320, height: 600 });
});

test('janela no segundo monitor continua no segundo monitor', () => {
  const b = fitBounds({ x: 2000, y: 50, width: 320, height: 600 }, 'compact', [FULL_HD, SECOND]);
  assert.deepEqual(b, { x: 2000, y: 50, width: 320, height: 600 });
  assert.ok(inside(b, SECOND));
});

test('tamanho salvo menor que o mínimo ou maior que a tela é corrigido', () => {
  const tiny = fitBounds({ x: 100, y: 100, width: 50, height: 40 }, 'compact', [FULL_HD]);
  assert.equal(tiny.width, MIN_SIZE.compact.width);
  assert.equal(tiny.height, MIN_SIZE.compact.height);
  const huge = fitBounds({ x: 0, y: 0, width: 9000, height: 9000 }, 'full', [FULL_HD]);
  assert.deepEqual(huge, FULL_HD);
});

test('sem monitor nenhum informado, não quebra', () => {
  const b = fitBounds(undefined, 'compact', []);
  assert.ok(b.width > 0 && b.height > 0);
});

test('redimensionar: cada borda mexe só no lado certo', () => {
  const start: Rect = { x: 100, y: 100, width: 400, height: 500 };
  assert.deepEqual(resizeRect(start, 'e', 30, 99, 'compact'), { x: 100, y: 100, width: 430, height: 500 });
  assert.deepEqual(resizeRect(start, 's', 99, 30, 'compact'), { x: 100, y: 100, width: 400, height: 530 });
  assert.deepEqual(resizeRect(start, 'w', -30, 0, 'compact'), { x: 70, y: 100, width: 430, height: 500 });
  assert.deepEqual(resizeRect(start, 'n', 0, -30, 'compact'), { x: 100, y: 70, width: 400, height: 530 });
  assert.deepEqual(resizeRect(start, 'se', 10, 20, 'compact'), { x: 100, y: 100, width: 410, height: 520 });
  assert.deepEqual(resizeRect(start, 'nw', 10, 20, 'compact'), { x: 110, y: 120, width: 390, height: 480 });
});

test('redimensionar: nunca passa do mínimo e a borda oposta não sai do lugar', () => {
  const start: Rect = { x: 100, y: 100, width: 400, height: 500 };
  const min = MIN_SIZE.compact;
  const a = resizeRect(start, 'se', -1000, -1000, 'compact');
  assert.deepEqual(a, { x: 100, y: 100, width: min.width, height: min.height });
  const b = resizeRect(start, 'nw', 1000, 1000, 'compact');
  assert.equal(b.width, min.width);
  assert.equal(b.height, min.height);
  assert.equal(b.x + b.width, start.x + start.width, 'a borda direita fica parada');
  assert.equal(b.y + b.height, start.y + start.height, 'a borda de baixo fica parada');
});

test('"Olhar a loja" vem ligado (decisão do Costa em 29/12/2026) e só desliga com um falso de verdade', () => {
  assert.equal(defaultSettings().shopEye, true);
  for (const raw of [{}, { v: 2, shopEye: 0 }, { v: 2, shopEye: 'false' }, { v: 2, shopEye: null }]) {
    assert.equal(sanitizeSettings(raw).shopEye, true, JSON.stringify(raw));
  }
  assert.equal(sanitizeSettings({ v: 2, shopEye: false }).shopEye, false, 'quem desligou continua desligado');
  assert.equal(sanitizeSettings({ v: 2, shopEye: true }).shopEye, true);
});

test('o cartão que explica "Olhar a loja" aparece uma vez: a marca de "já visto" começa apagada', () => {
  assert.equal(defaultSettings().shopSeen, false);
  for (const raw of [{}, { v: 2, shopSeen: 1 }, { v: 2, shopSeen: 'true' }]) assert.equal(sanitizeSettings(raw).shopSeen, false, JSON.stringify(raw));
  assert.equal(sanitizeSettings({ v: 2, shopSeen: true }).shopSeen, true);
});

test('"Procurar versão nova sozinho" vem ligado; quem desligou continua desligado; a explicação aparece uma vez', () => {
  assert.equal(defaultSettings().updateCheck, true);
  assert.equal(defaultSettings().updateSeen, false);
  assert.equal(defaultSettings().updateCheckedOn, undefined);
  // Quem vem de uma versão anterior (arquivo sem o campo) recebe a opção ligada e a explicação.
  assert.equal(sanitizeSettings({ v: 2, tipSeen: true, shopSeen: true }).updateCheck, true);
  assert.equal(sanitizeSettings({ v: 2, tipSeen: true, shopSeen: true }).updateSeen, false);
  assert.equal(sanitizeSettings({ v: 2, updateCheck: false }).updateCheck, false);
  for (const raw of [{ v: 2, updateCheck: 0 }, { v: 2, updateCheck: 'false' }, { v: 2, updateCheck: null }]) {
    assert.equal(sanitizeSettings(raw).updateCheck, true, JSON.stringify(raw));
  }
  assert.equal(sanitizeSettings({ v: 2, updateSeen: true }).updateSeen, true);
  assert.equal(sanitizeSettings({ v: 2, updateCheckedOn: '2026-12-29' }).updateCheckedOn, '2026-12-29');
  assert.equal(sanitizeSettings({ v: 2, updateCheckedOn: '29/12/2026' }).updateCheckedOn, undefined);
});

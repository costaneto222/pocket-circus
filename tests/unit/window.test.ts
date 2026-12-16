/**
 * Opções da janela de overlay que não podem sumir numa refatoração.
 * Cada uma foi validada com mouse e teclado reais (tests/real); aqui fica só a trava.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const main = readFileSync(join(process.cwd(), 'src', 'main', 'main.ts'), 'utf8');

test('a janela é sem moldura, transparente, fora da barra de tarefas e sempre no topo', () => {
  assert.match(main, /frame:\s*false/);
  assert.match(main, /transparent:\s*true/);
  assert.match(main, /skipTaskbar:\s*true/);
  assert.match(main, /alwaysOnTop:\s*true/);
  assert.match(main, /setAlwaysOnTop\(true,\s*'screen-saver'\)/);
});

test('por padrão, clicar no painel não tira o foco do jogo e mostrar não ativa a janela', () => {
  assert.match(main, /focusable:\s*!settings\.keepGameFocus/);
  assert.match(main, /showInactive\(\)/);
  assert.doesNotMatch(main, /\bwin\.show\(\)/, 'show() ativaria a janela e tiraria o foco do jogo');
});

test('o painel não usa a placa de vídeo do jogo', () => {
  assert.match(main, /app\.disableHardwareAcceleration\(\)/);
});

test('a detecção de "janela encoberta" do Chromium fica desligada', () => {
  // Com ela ligada, 5 em 20 cliques logo depois de esconder e mostrar eram ignorados.
  // Regressão de verdade: node tests/real/run.cjs hideshow (o Playwright mascara este defeito).
  assert.match(main, /appendSwitch\('disable-features',\s*'CalculateNativeWinOcclusion'\)/);
});

test('os três atalhos globais pedidos estão registrados', () => {
  for (const key of ['Control+Shift+O', 'Control+Shift+C', 'Control+Shift+M']) assert.ok(main.includes(`'${key}'`), key);
  assert.match(main, /globalShortcut\.unregisterAll\(\)/);
});

test('clique atravessa nunca fica gravado: o app sempre abre clicável', () => {
  assert.match(main, /let clickThrough = false/);
  assert.doesNotMatch(main, /settings\.clickThrough/);
});

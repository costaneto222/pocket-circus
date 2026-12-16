// Testes com mouse e teclado DE VERDADE, por cima de uma janela que faz papel de jogo.
// Eles assumem a tela principal em 1920x1080 e tomam o mouse por alguns minutos: não mexa enquanto rodam.
//
//   node tests/real/run.cjs focus       foco: clicar no painel não tira o foco do jogo; digitar e voltar
//   node tests/real/run.cjs window      atalhos, clique atravessa, arrastar, redimensionar, bandeja, gravação
//   node tests/real/run.cjs blackbox    o app empacotado, sem nenhuma ferramenta ligada a ele
//   node tests/real/run.cjs hideshow    esconder, mostrar e clicar 20 vezes (app empacotado)
//   node tests/real/run.cjs all
//
// Por que existem: com o Playwright ligado ao app (provavelmente pela emulação de foco que ele liga),
// defeitos de foco e de janela encoberta não aparecem. Medido: 0 falhas em 40 com ele, 5 em 20 sem ele.
// Só estes roteiros, sobretudo blackbox e hideshow, pegam esse tipo de problema.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const work = path.join(root, '.cache', 'real');
fs.mkdirSync(path.join(work, 'shots'), { recursive: true });
const packed = process.argv[3] ?? path.join(root, 'release', 'win-unpacked', 'Circo de Bolso.exe');

const suites = {
  focus: ['focus.cjs', root, work],
  window: ['window.cjs', root, work],
  blackbox: ['blackbox.cjs', root, work, packed],
  hideshow: ['hide-show-click.cjs', work, packed, '20', root],
};
const wanted = process.argv[2] === 'all' ? Object.keys(suites) : [process.argv[2] ?? 'focus'];
let failed = false;
for (const name of wanted) {
  const suite = suites[name];
  if (!suite) {
    console.error(`Roteiro desconhecido: ${name}. Use: ${Object.keys(suites).join(', ')} ou all.`);
    process.exit(2);
  }
  if ((name === 'blackbox' || name === 'hideshow') && !fs.existsSync(packed)) {
    console.error(`Não achei o app empacotado em ${packed}. Rode "npm run dist" antes.`);
    process.exit(2);
  }
  console.log(`\n=== ${name} ===`);
  const [file, ...args] = suite;
  const res = spawnSync(process.execPath, [path.join(__dirname, file), ...args], { cwd: root, stdio: 'inherit' });
  if (res.status !== 0) failed = true;
}
console.log(failed ? '\nAlgum roteiro falhou.' : '\nTudo certo. Capturas em .cache/real/shots.');
process.exit(failed ? 1 : 0);

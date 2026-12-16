// Carrega o script do painel original (circo-de-bolso.html) num sandbox do Node,
// com um DOM de mentira, e devolve os dados e as funções dele.
// Serve para duas coisas: extrair os dados sem redigitar nada e usar o painel
// como gabarito nos testes de migração.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const EXPORTS =
  'H,PT,R,TAG,TIER,HE,RN,PRE,STEPS,B,FIN,cost,miss,shop,todo,addItem,delItem,' +
  'getS:()=>S,setS:v=>{S=v}';

function fakeElement() {
  return {
    innerHTML: '',
    textContent: '',
    value: '',
    open: false,
    dataset: {},
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {},
    setAttribute() {},
    removeAttribute() {},
    setCustomValidity() {},
    reportValidity() {},
    closest() {
      return null;
    },
  };
}

/**
 * @param {string} htmlPath caminho do circo-de-bolso.html
 */
export function loadLegacyPanel(htmlPath) {
  const html = readFileSync(htmlPath, 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (scripts.length !== 1) {
    throw new Error(`Esperava 1 bloco <script> no painel, achei ${scripts.length}`);
  }
  const source = scripts[0];
  const end = source.lastIndexOf('}');
  if (end < 0) throw new Error('Bloco de script do painel sem fechamento');
  const patched = `${source.slice(0, end)};globalThis.__circo={${EXPORTS}};${source.slice(end)}`;

  const elements = new Map();
  const el = (sel) => {
    if (!elements.has(sel)) elements.set(sel, fakeElement());
    return elements.get(sel);
  };
  const sandbox = {
    document: {
      querySelector: el,
      querySelectorAll: () => [],
      activeElement: null,
    },
    localStorage: { getItem: () => null, setItem() {} },
    location: { hash: '' },
    window: { addEventListener() {} },
    setTimeout() {},
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(patched, sandbox, { filename: 'circo-de-bolso.html#script' });

  const api = sandbox.__circo;
  if (!api) throw new Error('O painel não expôs os dados esperados');

  /** Copia para objetos comuns (fora do contexto do sandbox). */
  const plain = (v) => JSON.parse(JSON.stringify(v));

  return {
    data: {
      H: plain(api.H),
      PT: plain(api.PT),
      R: plain(api.R),
      TAG: plain(api.TAG),
      TIER: plain(api.TIER),
      HE: plain(api.HE),
      RN: plain(api.RN),
      PRE: plain(api.PRE),
      STEPS: plain(api.STEPS),
      B: plain(api.B),
      FIN: plain(api.FIN),
    },
    /** Trechos de texto fixo do HTML, pelo id ou seletor simples de trecho. */
    html,
    cost: (n) => api.cost(n),
    /** Ouro que falta para montar `name` com o inventário dado (não altera o original). */
    miss: (name, inv) => api.miss(name, vm.runInContext(`(${JSON.stringify(inv)})`, sandbox)),
    /** Lista de compras do painel (nomes em português). */
    shop: (name, inv) =>
      plain(api.shop(name, vm.runInContext(`(${JSON.stringify(inv)})`, sandbox), vm.runInContext('[]', sandbox))),
    /** Aplica addItem/delItem do painel sobre um inventário e devolve o resultado. */
    applyInv: (hero, inv, ops) => {
      const s = api.getS();
      s.hero = hero;
      s.inv[hero] = vm.runInContext(`(${JSON.stringify(inv)})`, sandbox);
      for (const [op, name] of ops) {
        if (op === 'add') api.addItem(name);
        else api.delItem(name);
      }
      return plain(s.inv[hero]);
    },
    /** HTML da lista "O que fazer agora" para um estado. */
    todoHtml: ({ hero, stage, have, extra, inv }) => {
      const s = api.getS();
      s.hero = hero;
      s.stage = String(stage);
      s.have[hero] = vm.runInContext(`(${JSON.stringify(have)})`, sandbox);
      s.extra[hero] = vm.runInContext(`(${JSON.stringify(extra)})`, sandbox);
      s.inv[hero] = vm.runInContext(`(${JSON.stringify(inv)})`, sandbox);
      api.todo();
      return el('#todo').innerHTML;
    },
  };
}

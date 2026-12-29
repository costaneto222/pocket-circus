/**
 * Os textos dos dados que mudam com a língua (dicas, notas dos heróis, chefes, composição, Troca
 * Estranha), cada um com uma chave estável. A mesma lista serve ao app (trocar a língua) e ao
 * `npm run i18n` (exportar para tradução, importar e conferir).
 *
 * Nomes do jogo (itens, lembranças, habilidades, heróis, linhas da árvore) não entram aqui: vêm das
 * tabelas tiradas do jogo em cada língua. Dentro de um texto, o nome vira uma marca `[[tipo:chave|English]]`
 * na tradução, e o app troca a marca pelo nome do jogo na língua do jogador.
 */

/** Um texto traduzível: chave, texto em português e como trocar o texto no lugar. */
export interface TextSlot {
  key: string;
  text: string;
  set(value: string): void;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Os arquivos de dados que têm texto para o jogador. */
export interface TextSources {
  heroes: unknown;
  tips: unknown;
  teams: unknown;
  bosses: unknown;
  perks: unknown;
  meta: unknown;
}

export function collectTexts(d: TextSources): TextSlot[] {
  const out: TextSlot[] = [];
  const field = (key: string, owner: unknown, prop: string | number): void => {
    if (Array.isArray(owner) || isObj(owner)) {
      const o = owner as Record<string | number, unknown>;
      const v = o[prop];
      if (typeof v === 'string' && v.trim() !== '') {
        out.push({ key, text: v, set: (value) => (o[prop] = value) });
      }
    }
  };
  const list = (key: string, owner: unknown): void => {
    if (Array.isArray(owner)) owner.forEach((_, i) => field(`${key}.${i}`, owner, i));
  };

  // heroes.json: avaliação, liberação, ordem de habilidades, aprimoramentos, notas de lembranças e itens,
  // da build do time (no herói) e da "Forte sozinho" (em `solo`, só o que muda, mais o porquê).
  const heroes = isObj(d.heroes) ? d.heroes : {};
  if (isObj(heroes.tags)) for (const k of Object.keys(heroes.tags)) field(`heroes.tags.${k}`, heroes.tags, k);
  const build = (base: string, b: Obj): void => {
    for (const k of ['skillNote', 'augments']) field(`${base}.${k}`, b, k);
    list(`${base}.skills`, b.skills);
    if (Array.isArray(b.souvenirs)) {
      for (const s of b.souvenirs) if (isObj(s) && typeof s.id === 'string') field(`${base}.souvenirs.${s.id}.note`, s, 'note');
    }
    if (Array.isArray(b.items)) b.items.forEach((it, i) => field(`${base}.items.${i}.note`, it, 'note'));
  };
  for (const [id, h] of Object.entries(isObj(heroes.heroes) ? heroes.heroes : {})) {
    if (!isObj(h)) continue;
    const base = `heroes.${id}`;
    for (const k of ['rating', 'unlock']) field(`${base}.${k}`, h, k);
    build(base, h);
    if (isObj(h.solo)) {
      field(`${base}.solo.why`, h.solo, 'why');
      build(`${base}.solo`, h.solo);
    }
  }

  // tips.json: cada dica, inclusive dentro dos grupos "firstOf".
  const tips = isObj(d.tips) ? d.tips : {};
  const tipList = (key: string, entries: unknown): void => {
    if (!Array.isArray(entries)) return;
    entries.forEach((e, i) => {
      if (!isObj(e)) return;
      if (Array.isArray(e.firstOf)) e.firstOf.forEach((t, j) => field(`${key}.${i}.${j}`, t, 'text'));
      else field(`${key}.${i}`, e, 'text');
    });
  };
  for (const [id, entries] of Object.entries(isObj(tips.heroes) ? tips.heroes : {})) tipList(`tips.${id}`, entries);
  for (const [id, entries] of Object.entries(isObj(tips.solo) ? tips.solo : {})) tipList(`tips.solo.${id}`, entries);
  // Dano em chefe e em área de cada herói.
  for (const [id, d] of Object.entries(isObj(tips.damage) ? tips.damage : {})) {
    for (const role of ['boss', 'aoe']) field(`tips.damage.${id}.${role}`, d, role);
  }
  tipList('tips.general', tips.general);

  // teams.json: regra, nota e papéis (as notas de composições só existem nos dados do painel original).
  const teams = isObj(d.teams) ? d.teams : {};
  field('teams.rule', teams, 'rule');
  field('teams.note', teams, 'note');
  field('teams.soloPick', teams, 'soloPick');
  field('teams.noBoss', teams, 'noBoss');
  if (isObj(teams.roles)) for (const k of Object.keys(teams.roles)) field(`teams.roles.${k}`, teams.roles, k);
  if (Array.isArray(teams.needs)) {
    for (const n of teams.needs) if (isObj(n) && typeof n.role === 'string') field(`teams.needs.${n.role}`, n, 'label');
  }
  if (Array.isArray(teams.presets)) teams.presets.forEach((p, i) => field(`teams.presets.${i}.note`, p, 'note'));

  // bosses.json: introdução e cada chefe (o nome tem o herói entre parênteses, por isso é texto).
  const bosses = isObj(d.bosses) ? d.bosses : {};
  field('bosses.intro', bosses, 'intro');
  const boss = (key: string, b: unknown): void => {
    if (!isObj(b)) return;
    for (const k of ['name', 'when']) field(`${key}.${k}`, b, k);
    list(`${key}.tips`, b.tips);
  };
  if (Array.isArray(bosses.bosses)) bosses.bosses.forEach((b, i) => boss(`bosses.${i}`, b));
  boss('bosses.final', bosses.final);
  // Dicas da run: o tema de cada seção e as dicas.
  if (Array.isArray(bosses.guide)) {
    bosses.guide.forEach((g, i) => {
      if (!isObj(g)) return;
      field(`bosses.guide.${i}.title`, g, 'title');
      list(`bosses.guide.${i}.tips`, g.tips);
    });
  }

  // perks.json: notas, metas e a explicação da sugestão da árvore.
  const perks = isObj(d.perks) ? d.perks : {};
  field('perks.note', perks, 'note');
  if (Array.isArray(perks.steps)) {
    perks.steps.forEach((s, i) => {
      field(`perks.steps.${i}.title`, s, 'title');
      field(`perks.steps.${i}.note`, s, 'note');
    });
  }
  if (isObj(perks.plan)) {
    field('perks.plan.note', perks.plan, 'note');
    field('perks.plan.sources', perks.plan, 'sources');
  }

  // meta.json: a data dos dados e o aviso do rodapé.
  const meta = isObj(d.meta) ? d.meta : {};
  field('meta.dataDate', meta, 'dataDate');
  field('meta.note', meta, 'note');
  if (Array.isArray(meta.otherSources)) list('meta.otherSources', meta.otherSources);
  return out;
}

/** Marca de nome do jogo dentro de um texto traduzido: [[i:Force Boots|Force Boots]]. */
export const NAME_MARK = /\[\[([a-z]):([^|\]]+)\|([^\]]*)\]\]/g;

/** Soma curta do texto em português: a tradução guarda a do texto que traduziu e fica velha se ele mudar. */
export function textHash(text: string): string {
  // FNV-1a de 32 bits: basta para perceber mudança, sem depender de criptografia.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

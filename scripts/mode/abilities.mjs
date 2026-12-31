// Desenhos das habilidades que recebem aprimoramento, tirados dos arquivos do jogo (só leitura). A loja mostra o
// desenho da habilidade dentro de uma engrenagem, na caixa do aprimoramento; "Olhar a loja" compara esse desenho
// com os PNGs daqui para dizer de qual habilidade do herói é o aprimoramento.
//
//   buildAbilityIcons({ mode, heroIds, images })
//     -> { manifest, files: Map<nome.png, Buffer>, problems: string[] }
//
// manifest (data/augments.json): heroes { id do herói no app -> [nome interno de cada habilidade que tem
// aprimoramento, na ordem do jogo] }, abilities { nome interno -> nome oficial nas 5 línguas do app } e rarities
// { número da raridade no leitor da loja (1 comum, 2 incomum, 3 raro, 4 lendário, 9 só maldição) -> nome oficial }.
// O desenho de cada habilidade é <nome interno>.png, em assets/abilities/ (64x64).
// Este arquivo fica fora de src/: o app só recebe os PNGs prontos.

import { decodeVtex, encodePng, halve } from './vtex.mjs';

export const ABILITY_DIR = 'assets/abilities';

const SIDE = 64;

/** A raridade como o leitor da loja numera (AUGMENT_RARITY em src/shared/shop-vision.ts) -> a chave do texto no jogo. */
const RARITY_KEYS = {
  1: 'DarkCarnival_ItemRarity_Common',
  2: 'DarkCarnival_ItemRarity_Uncommon',
  3: 'DarkCarnival_ItemRarity_Rare',
  4: 'DarkCarnival_ItemRarity_Legendary',
  9: 'DarkCarnival_ItemRarity_Eldritch',
};

/** Habilidades do modo cujo desenho o jogo guarda com outro nome (AbilityTextureName). */
const TEXTURE = {
  venomancer_snakekiss: 'venomancer_snakebite',
  arc_warden_summon_runes_dc: 'arc_warden_runic_infusion',
  muerta_spectral_blast: 'muerta_spectral_slug',
};

function png(images, rel) {
  let img = decodeVtex(images.read(rel));
  while (img.width > SIDE && img.width % 2 === 0 && img.height % 2 === 0) img = halve(img.width, img.height, img.rgba);
  return encodePng(img.width, img.height, img.rgba);
}

export function buildAbilityIcons({ mode, heroIds, images }) {
  // Toda habilidade que algum aprimoramento muda.
  const augmented = new Set(mode.augments.filter((a) => a.kind === 'ability').flatMap((a) => Object.keys(a.changes ?? {})));
  const problems = [];
  const files = new Map();
  const heroes = {};
  const abilities = {};
  for (const [npc, id] of Object.entries(heroIds).sort((a, b) => a[1].localeCompare(b[1]))) {
    const list = [];
    for (const ability of mode.abilities[npc]?.abilities ?? []) {
      if (!augmented.has(ability.name)) continue;
      // O desenho: o nome que o modo dá, o próprio nome, ou o nome da habilidade do jogo base (sem "_dc").
      const tries = [TEXTURE[ability.name], ability.name, ability.name.replace(/_dc$/, ''), ability.name.replace('_dc_', '_')].filter(Boolean);
      const rel = tries.map((t) => images.iconPath(`file://{images}/spellicons/${t}.png`)).find(Boolean);
      if (!rel) {
        problems.push(`${id}: ${ability.name} sem desenho no jogo`);
        continue;
      }
      try {
        files.set(`${ability.name}.png`, png(images, rel));
        list.push(ability.name);
        abilities[ability.name] = { names: ability.names };
        if (!ability.names?.en) problems.push(`${id}: ${ability.name} sem nome no jogo`);
      } catch (e) {
        problems.push(`${id}: não consegui ler ${rel} (${e.message})`);
      }
    }
    if (list.length) heroes[id] = list;
    else problems.push(`${id}: nenhuma habilidade com aprimoramento`);
  }
  const rarities = {};
  for (const [number, key] of Object.entries(RARITY_KEYS)) {
    const found = (mode.rarities ?? []).find((r) => r.key === key);
    if (found) rarities[number] = { names: found.names };
    else problems.push(`raridade sem nome no jogo: ${key}`);
  }
  const manifest = {
    note: 'Habilidades de cada herói que recebem aprimoramento, na ordem do jogo, com o nome oficial de cada uma e o das raridades nas 5 línguas do app; o desenho de cada habilidade fica em assets/abilities/<nome>.png (arte da Valve, fora da licença MIT: assets/abilities/NOTICE.md). Gerado por "npm run mode -- abilities" a partir dos arquivos do jogo. Não edite à mão.',
    rarities,
    heroes,
    abilities: Object.fromEntries(Object.entries(abilities).sort(([a], [b]) => a.localeCompare(b))),
  };
  return { manifest, files, problems };
}

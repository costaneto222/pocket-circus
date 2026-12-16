import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DATA } from '../../src/shared/data';

const R = DATA.recipes;

test('o custo de cada receita é a soma dos componentes mais o ouro da receita', () => {
  let checked = 0;
  for (const [name, r] of Object.entries(R)) {
    if (!r.components) continue;
    const parts = r.components.reduce((sum, c) => {
      const part = R[c];
      assert.ok(part, `${name}: componente desconhecido "${c}"`);
      return sum + part.cost;
    }, 0);
    assert.equal(
      r.cost,
      parts + (r.recipe ?? 0),
      `${name}: custo ${r.cost} ≠ componentes ${parts} + receita ${r.recipe ?? 0}`,
    );
    checked++;
  }
  assert.ok(checked >= 40, `esperava ao menos 40 receitas com componentes, achei ${checked}`);
});

test('todo item tem custo inteiro positivo e formato coerente', () => {
  for (const [name, r] of Object.entries(R)) {
    assert.ok(Number.isInteger(r.cost) && r.cost > 0, `${name}: custo inválido ${r.cost}`);
    if (r.components) {
      assert.ok(r.components.length > 0, `${name}: lista de componentes vazia`);
      assert.ok(
        Number.isInteger(r.recipe) && (r.recipe ?? -1) >= 0,
        `${name}: ouro da receita inválido ${r.recipe}`,
      );
    } else {
      assert.equal(r.recipe, undefined, `${name}: item básico não tem ouro de receita`);
    }
  }
});

test('nenhuma receita depende de si mesma', () => {
  const visit = (name: string, path: string[]): void => {
    assert.ok(!path.includes(name), `ciclo: ${[...path, name].join(' → ')}`);
    for (const c of R[name]?.components ?? []) visit(c, [...path, name]);
  };
  for (const name of Object.keys(R)) visit(name, []);
});

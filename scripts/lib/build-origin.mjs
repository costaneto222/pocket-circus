// De onde vem uma montagem do app (scripts/build.mjs grava a resposta dentro dele).

/**
 * Montagem oficial: só a que o GitHub faz a partir da etiqueta da versão (.github/workflows/release.yml), a mesma
 * que vai para a página de versões. Qualquer outra (num PC, ou no GitHub fora da etiqueta `v<versão>`) se declara
 * "de teste" na tela, para o número mostrado no app nunca passar por uma versão publicada que ele não é.
 */
export function officialBuild(env, version) {
  return env.GITHUB_ACTIONS === 'true' && env.GITHUB_REF_TYPE === 'tag' && env.GITHUB_REF_NAME === `v${version}`;
}

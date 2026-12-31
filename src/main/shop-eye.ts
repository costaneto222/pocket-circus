/**
 * O olho da loja ("Olhar a loja"): a única parte do app que tira uma foto da tela.
 *
 * Exceção aprovada pelo Costa em 29/12/2026, com estes limites:
 * - só com a opção "Olhar a loja" ligada (ela vem ligada e a engrenagem desliga), e só quando o jogador aperta o atalho ou o botão:
 *   uma foto por pedido, nunca sozinho, nunca em sequência;
 * - a foto é a da tela inteira, pedida ao Windows (o mesmo recurso do Discord e do OBS). O app não procura, não
 *   abre e não toca a janela nem o processo do jogo;
 * - a foto fica só na memória, dentro de `lookAtShop`, e é largada ali. Não vai para arquivo, não vai para a
 *   página e não sai do PC. Daqui só saem nomes de itens, os preços escritos ao lado deles, quais levam o selo
 *   de desconto da loja e, desde a 0.18.0 (aprovado pelo Costa em 31/12/2026), o número da próxima fase, que o
 *   jogo escreve no alto da tela no intervalo ("A SEGUIR: FASE 1-3").
 *
 * tests/unit/safety.test.ts trava isso: só este arquivo importa o capturador, com uma chamada só, de tela.
 */
import { desktopCapturer, nativeImage } from 'electron';
import { join } from 'node:path';
import { coversShop, seeShop, shopScale, type IconBitmap, type Rect, type ShopSight } from '../shared/shop-vision';

/** O que a olhada devolve: a loja (nomes de itens, preços, a marca de desconto e o número da próxima fase) ou por que não deu. */
export type ShopLook = { state: 'seen'; sight: ShopSight; covered: boolean } | { state: 'none' | 'unsupported' | 'error' };

/** A tela a fotografar: o número que o Electron dá ao monitor e o tamanho dele em pontos de verdade. */
export interface EyeScreen {
  id: string;
  width: number;
  height: number;
}

/**
 * Os desenhos dos itens, lidos dos PNGs que vêm com o app (os mesmos que a tela mostra ao lado dos nomes).
 * `files`: nome do item em inglês -> arquivo em `dir`, sem o ".png".
 */
export function loadIcons(dir: string, files: Record<string, string>): IconBitmap[] {
  const out: IconBitmap[] = [];
  for (const [name, file] of Object.entries(files)) {
    const image = nativeImage.createFromPath(join(dir, `${file}.png`));
    if (image.isEmpty()) continue;
    const { width, height } = image.getSize();
    out.push({ name, width, height, data: image.toBitmap() });
  }
  return out;
}

/**
 * Tira uma foto da tela `screen`, procura nela a loja do mercador e devolve só os nomes dos itens, os preços
 * escritos ao lado deles, quais levam o selo de desconto e o número da próxima fase.
 * `cover`: a parte da tela que o próprio painel ocupa, em frações (0 a 1), para ele não se ler a si mesmo.
 * A foto não sai desta função.
 */
export async function lookAtShop(screen: EyeScreen, icons: readonly IconBitmap[], cover?: Rect): Promise<ShopLook> {
  if (!shopScale(screen)) return { state: 'unsupported' };
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: screen.width, height: screen.height } });
  const source = sources.find((s) => s.display_id === screen.id) ?? (sources.length === 1 ? sources[0] : undefined);
  if (!source || source.thumbnail.isEmpty()) return { state: 'error' };
  const { width, height } = source.thumbnail.getSize();
  const frame = { width, height, data: source.thumbnail.toBitmap() };
  if (!shopScale(frame)) return { state: 'unsupported' };
  const ignore = cover && {
    x: Math.round(cover.x * width),
    y: Math.round(cover.y * height),
    width: Math.round(cover.width * width),
    height: Math.round(cover.height * height),
  };
  const sight = await seeShop(frame, icons, {
    ...(ignore ? { ignore } : {}),
    // A busca leva alguns décimos de segundo: de tempos em tempos deixa o app atender o resto.
    breathe: () => new Promise((resolve) => setImmediate(resolve)),
  });
  // O painel estava por cima do lugar dos itens? Então pode faltar item no que foi lido.
  const covered = ignore ? coversShop({ width, height }, ignore) : false;
  // Daqui só saem nomes de itens, preços, a marca de desconto e o número da próxima fase; a foto fica para trás.
  return sight ? { state: 'seen', sight, covered } : { state: 'none' };
}

import { join } from 'node:path';

/** Nome da pasta de dados em %APPDATA%. */
export const DATA_DIR_NAME = 'Pocket Circus';
/** Nome antigo do app. Quem já usava continua com a pasta de antes (as runs e a integração ficam lá). */
export const LEGACY_DATA_DIR_NAME = 'Circo de Bolso';

/**
 * Escolhe a pasta de dados: a nova, a não ser que só exista a antiga. Nada é movido nem apagado.
 * O instalador (build/installer.nsh) e os scripts de apoio seguem a mesma regra.
 */
export function chooseDataDir(appData: string, exists: (path: string) => boolean): string {
  const current = join(appData, DATA_DIR_NAME);
  const legacy = join(appData, LEGACY_DATA_DIR_NAME);
  return !exists(current) && exists(legacy) ? legacy : current;
}

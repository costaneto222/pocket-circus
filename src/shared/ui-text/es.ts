/**
 * Textos da tela em espanhol (América Latina, "tú"): mesmas chaves de pt-BR.ts. Termos do modo como o
 * jogo escreve em es-419 (Acto, Recuerdos, engranajes, Intercambio extraño, aumentos, jefes).
 */
import type { UiText } from './pt-BR';

/** "y" vira "e" antes de palavra que começa com som de i ("Daga e Ilusión"). */
const and = (next: string): string => (/^(\*\*)?h?[ií](?![aeiouáéíóú])/i.test(next) ? 'e' : 'y');

/** Junta nomes: "a", "a y b", "a, b y c". */
const list = (names: string[]): string => {
  if (names.length < 2) return names[0] ?? '';
  const last = names.at(-1) ?? '';
  return `${names.slice(0, -1).join(', ')} ${and(last)} ${last}`;
};

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

export const es: UiText = {
  common: {
    list,
    ordinal: (n: number) => `${n}.º`,
    fromGame: 'del juego',
    missing: (gold: string) => `faltan ${gold}`,
  },

  bar: {
    options: 'Opciones',
    modeAria: 'Cambiar entre modo compacto y completo',
    toCompact: 'Volver al modo compacto (Ctrl+Shift+M)',
    toFull: 'Abrir el modo completo (Ctrl+Shift+M)',
    hideAria: 'Ocultar el panel',
    hideTitle: 'Ocultar (Ctrl+Shift+O)',
  },

  menu: {
    opacity: 'Opacidad del fondo',
    clickThrough: 'Clic a través',
    clickThroughHint: 'Hacer clic en el juego a través del panel. Para volver: Ctrl+Shift+C',
    keepFocus: 'No quitarle el foco al juego',
    keepFocusHint: 'El panel solo toma el teclado cuando escribes en un campo',
    live: 'Autocompletar',
    record: 'Grabar lo que envía el juego',
    language: 'Idioma',
    languageAuto: 'Automático',
    help: 'Ayuda y atajos',
    donate: 'Apoyar el proyecto ❤',
    donateHint: 'Abre la página de donaciones en el navegador',
    quit: 'Salir de la app',
  },

  through: 'Clic a través activado. **Ctrl+Shift+C** para volver a hacer clic en el panel.',

  help: {
    title: 'Antes de jugar',
    borderless:
      'Para que el panel aparezca encima del juego, pon Dota en **Ventana sin bordes**: Opciones, pestaña Video, marca "Utilizar ajustes avanzados" y elígelo en "Modo de presentación". En "Pantalla completa exclusiva" ninguna ventana aparece encima.',
    safe: 'Esta app es solo una ventana encima: no toca Dota ni lee su memoria. El ícono en la bandeja del sistema de Windows también muestra, oculta y cierra el panel.',
    ok: 'Entendido',
    keyBusy: (label: string) => `${label}. Atajo en uso por otro programa: usa el ícono de la bandeja.`,
  },

  notice: {
    backup: 'El archivo de datos estaba dañado. Recuperé la última copia buena.',
    reset:
      'El archivo de datos estaba dañado y no se pudo recuperar: el panel volvió a cero. El archivo anterior quedó guardado como state.json.corrupt.',
  },

  pick: {
    aria: 'Héroe y acto',
    stagesAria: 'Momento de la partida',
    heroesAria: 'Elige el héroe',
    change: 'Cambiar',
    close: 'Cerrar',
    heroTitle: (name: string) => `${name}. Toca para cambiar de héroe.`,
    heroFromGameTitle: (name: string) => `${name}. El héroe viene del juego.`,
    free: 'Gratis',
    unlock: (how: string) => `Para desbloquear: ${how}`,
    stageSeen: 'Acto leído en la foto de la tienda. ¿Está mal? Toca el correcto.',
  },

  build: {
    aria: 'Build',
    solo: 'Fuerte solo',
    team: 'Para el equipo',
    soloTitle: 'Objetos y recuerdos que hacen a tu héroe lo más fuerte posible, sin contar con el equipo.',
    teamTitle: 'La build de las tasas de victoria: cuenta con un equipo que aprovecha auras y ayudas.',
    soloMissing: 'Este héroe todavía no tiene build para jugar solo: esta es la del equipo.',
  },

  stages: { 1: 'Acto 1', 2: 'Acto 2', 3: 'Acto 3', 4: 'Cogliacci' },

  tabs: {
    aria: 'Secciones',
    run: 'Partida actual',
    team: 'Composición',
    perks: 'Intercambio extraño',
    bosses: 'Jefes',
  },

  run: {
    title: (hero: string) => `Tu partida con ${hero}`,
    reset: 'Nueva partida',
    partners: (names: string) => `Rinde más con ${names}.`,
    partner: (name: string, rate: string) => `${name} (${rate} %)`,
    survey: (p: { runs: string; from: string; to: string; rate: string; points: string; up: boolean; rank: number; total: number }) =>
      `En ${p.runs} partidas públicas del ${p.from} al ${p.to}, con todas las dificultades juntas: ${p.rate} % de victorias. El héroe ${p.up ? 'suma' : 'quita'} ${p.points} puntos ${p.up ? 'a' : 'de'} la probabilidad de ganar del equipo (${p.rank}.º de ${p.total}).`,
    siteBuild: 'Build en midwaymadness.org ↗',
    siteBuildTitle: 'Abre el asistente de partida del sitio en tu navegador. Ahí elige tu héroe y usa su ventana flotante.',
  },

  tips: {
    title: 'Qué hacer ahora',
    nextSkill: (name: string, ult: boolean, level: number, max: number) =>
      `Próximo punto de habilidad: **${name}** (${ult ? 'ulti, ' : ''}${level}/${max}).`,
    gotIt: 'Lo tengo',
    skillOrder: (order: string, ult: boolean) => `Sube en este orden: ${order}.${ult ? ' La ulti, siempre que puedas.' : ''}`,
    showAll: (n: number) => `Ver ${n} ${plural(n, 'consejo', 'consejos')}`,
    showLess: 'Ocultar los consejos',
    gap: { boss: 'Tu equipo no tiene quien mate jefes.', aoe: 'A tu equipo le falta daño en área.' },
    focus: { boss: 'Daño a jefes:', aoe: 'Daño en área:' },
  },

  queue: {
    gold: 'Oro ahora',
    goldFromGame: 'El oro viene del juego.',
    current: 'Ahora',
    pinned: 'Fijado',
    pin: (item: string) => `Fijar ${item} arriba de la lista`,
    unpin: (item: string) => `Desfijar ${item}`,
    pinDone: (item: string, place: number) =>
      place === 1 ? `${item} ahora está arriba de la lista.` : `${item} ahora está en el ${place}.º lugar de la lista.`,
    pinOwned: (item: string) => `${item} ya está en el inventario.`,
    pinLimit: (n: number) => `Puedes fijar hasta ${n} objetos. Desfija uno antes.`,
    canClose: 'Puedes completarlo ahora.',
    goldShort: (gold: string) => `Con tu oro faltan ${gold}.`,
    pieceTitle: 'Toca cuando compres o encuentres esta pieza',
    allPieces: (item: string) => `**${item}** tiene todas las piezas.`,
    allPiecesShop: (item: string) => `**${item}** tiene todas las piezas: ármalo en la tienda.`,
    built: 'Lo armé',
    ready: (n: number, total: number) => `Listos ${n}/${total}:`,
    allDone: 'Todos los objetos de la lista están listos.',
    empty: 'No falta nada: todos los objetos de la build están listos.',
    closes: (item: string, list: string, spend: string) => `Puedes completar **${item}** ahora: ${list} (${spend}).`,
    save: (item: string, short: string) =>
      `Guarda el oro para completar **${item}** de una vez: faltan ${short}. La tienda a veces vende el objeto entero con descuento.`,
  },

  eye: {
    option: 'Mirar la tienda',
    on: (key: string) => `Activado. En la tienda, pulsa ${key}.`,
    onNoKey: 'Activado. Atajo ocupado: usa el botón del panel.',
    off: 'Una foto de la pantalla, solo si la pides.',
    about:
      'Activado, la app toma una foto de la pantalla cuando pulsas el atajo o el botón, lee la tienda del mercader y la próxima fase, escrita en lo alto de la pantalla, y tira la foto: no se guarda y no sale de tu PC. Desactivado, la app nunca mira la pantalla.',
    intro: (key: string) =>
      `**Mirar la tienda** está activado. Con la tienda del mercader abierta, pulsa **${key}** o el botón de arriba. La app toma una foto de la pantalla, dice qué comprar, ajusta el acto del panel y tira la foto: no se guarda y no sale de tu PC. ¿No lo quieres? Desactívalo en el engranaje.`,
    introNoKey: (key: string) =>
      `**Mirar la tienda** está activado, pero otro programa usa el atajo ${key}: con la tienda del mercader abierta, usa el botón de arriba. La app toma una foto de la pantalla, dice qué comprar, ajusta el acto del panel y tira la foto: no se guarda y no sale de tu PC. ¿No lo quieres? Desactívalo en el engranaje.`,
    lookTitle: (key: string) => `Toma una foto de la pantalla, dice qué comprar en la tienda del mercader y ajusta el acto (${key})`,
    title: 'Tienda',
    close: 'Cerrar',
    looking: 'Mirando la tienda…',
    none: 'No encontré la tienda del mercader en la pantalla. Abre la tienda y pulsa de nuevo. Si el panel tapa los objetos de la tienda, arrástralo a un lado o usa el modo compacto.',
    unsupported: 'Todavía no sé leer una pantalla de este tamaño.',
    error: 'Windows no entregó la foto de la pantalla. Inténtalo de nuevo.',
    buy: (item: string, price: string) => `Compra **${item}** ahora (${price}).`,
    buyPart: (item: string, goal: string, price: string) => `Compra **${item}** ahora: es pieza de ${goal} (${price}).`,
    sale: (item: string, off: number, price: string, saved: string) =>
      `**${item}** tiene un ${off}% de descuento: cómpralo ahora (${price}, ${saved} por debajo del precio normal).`,
    salePart: (item: string, goal: string, off: number, price: string, saved: string) =>
      `**${item}**, pieza de ${goal}, tiene un ${off}% de descuento: cómpralo ahora (${price}, ${saved} por debajo del precio normal).`,
    also: (item: string, price: string) => `El oro que sobra todavía paga **${item}** (${price}).`,
    save: (item: string, short: string) => `Guarda el oro para **${item}**: faltan ${short}.`,
    savePart: (item: string, goal: string, short: string) => `Guarda el oro para **${item}**, pieza de ${goal}: faltan ${short}.`,
    inShop: (gold: string) => `${gold} en la tienda`,
    approx: (gold: string) => `unos ${gold}`,
    includes: (list: string) => `El precio de la tienda ya incluye ${list}.`,
    withExtra: (gold: string) => `${gold} de aumento incorporado`,
    withCut: (gold: string) => `${gold} de descuento`,
    skip: 'Nada de tu build en esta tienda. **Pasa.**',
    tight: 'El oro alcanza por poco: revisa el precio en la tienda antes de comprar.',
    covered: 'El panel está encima de parte de la tienda: puede que no haya visto todos los objetos.',
    pieces: (goal: string, list: string) => `Piezas de **${goal}** a la venta en esta tienda: ${list}.`,
    current: 'el que toca',
    place: (place: number) => `${place}.º de la cola`,
    partOf: (goal: string) => `pieza de ${goal}`,
    have: 'ya lo tienes',
    outside: 'fuera de la build',
    deal: 'oferta',
    offTag: (off: number) => `−${off}%`,
    listPrice: 'precio de la tabla',
    prices: '~ es el precio de la tabla: no pude leer el de la tienda. Un descuento o un aumento lo cambian.',
    augTitle: 'Aumentos a la venta',
    augUnknown: 'Habilidad no reconocida',
    augUnknownWhy: 'Solo reconozco el aumento de una habilidad de tu héroe. Este es de un Recuerdo o de dos habilidades, o algo tapa el dibujo.',
    curse: (n: number) => (n === 1 ? 'maldición' : `${n} maldiciones`),
    curseWhy: 'La franja roja en la tienda: la pieza viene con una pérdida.',
    augWanted: 'el consejo lo pide',
    augNone: (n: number) => (n === 1 ? 'No es de una habilidad que pida el consejo del héroe.' : `Ninguno de los ${n} es de una habilidad que pida el consejo del héroe.`),
    augMore: (n: number) => (n === 1 ? '1 más fuera del consejo del héroe (se ve en el modo completo).' : `${n} más fuera del consejo del héroe (se ven en el modo completo).`),
    augLoose: 'suelto',
    augLooseWhy: 'Se vende solo, arriba en la tienda: tú eliges en qué objeto va.',
    augCursed: (list: string) => `Solo maldición, sin aumento: ${list}.`,
  },

  shop: {
    recipeOf: (item: string) => `receta de ${item}`,
  },

  search: {
    placeholder: 'Buscar objeto o Recuerdo',
    pin: 'fijar',
    pinned: 'fijado · quitar',
    aria: 'Busca un objeto o Recuerdo para agregar o fijar. Enter usa el primer resultado.',
    item: 'Objeto',
    itemEn: (en: string) => `Objeto · ${en}`,
    souvenir: (tag: string) => `Recuerdo · ${tag}`,
    add: 'agregar',
    haveMore: (qty: number) => `tengo ${qty} · uno más`,
    mark: 'marcar',
    unmark: 'marcado · quitar',
    nothing: 'No se encontró nada con ese nombre.',
  },

  bag: {
    title: 'Inventario',
    remove: (item: string) => `Quitar ${item} del inventario`,
    empty: 'Vacío. Busca por nombre o toca las piezas de los objetos.',
    emptyFromGame: 'El héroe no tiene ahora ningún objeto de la build.',
  },

  souvenirs: {
    title: 'Recuerdos',
    namesNote:
      'Los nombres de objetos, habilidades y jefes están como en Dota en español. Algunos Recuerdos solo tienen nombre en inglés en los archivos del juego, así que quedaron en inglés.',
    customPlaceholder: '¿Encontraste otro? Escribe el nombre',
    customAria: 'Recuerdo encontrado',
    add: 'Anotar',
    mark: (name: string) => `Marcar ${name}`,
    remove: (name: string) => `Quitar ${name}`,
    byYou: 'Anotado por ti',
    extraTag: 'Extra',
    otherBuild: 'Marcado en la otra build',
    marked: (n: number) => `${n} ${plural(n, 'marcado', 'marcados')}`,
    limit: 'Llegaste al límite de Recuerdos anotados.',
  },

  items: {
    title: 'Objetos de la build',
    help: 'El objeto que toca ya viene abierto, con su árbol de piezas; toca otro para abrirlo. Las piezas que tu oro paga se ven en dorado. Sin el juego conectado, toca cada pieza que ya tienes: el panel la descuenta de lo que falta. El alfiler fija el objeto arriba de la lista.',
    total: (gold: string) => `Total ${gold}.`,
    have: 'tengo',
    recipe: (gold: string) => `+ receta ${gold}`,
  },

  info: {
    title: 'Habilidades y aumentos',
    skills: 'Habilidades',
    exchange: 'Intercambio extraño',
    augments: 'Aumentos por fase',
  },

  team: {
    title: 'Arma el equipo de cuatro',
    poolAria: 'Héroes disponibles',
    full: 'Equipo completo. Para cambiar, toca un héroe del equipo para quitarlo.',
    presets: 'Equipos que más ganaron',
    presetNote: (rate: string, runs: string) => `${rate} % de victorias en ${runs} partidas`,
    survey: (p: { runs: string; from: string; to: string; source: string; level: string }) =>
      `Números de victorias: ${p.runs} partidas públicas del ${p.from} al ${p.to}, de ${p.source}, con todas las dificultades juntas (el juego no dice la dificultad de cada partida). En ${p.level} el orden puede cambiar.`,
    slot: (n: number) => `Lugar ${n}`,
    remove: (name: string) => `Quitar a ${name} del equipo`,
    use: 'Usar',
    covers: 'Quién lo cubre:',
    add: (name: string) => `Poner a ${name} en el equipo`,
    clear: (hero: string) => `Vaciar el equipo (queda ${hero})`,
    addMe: (hero: string) => `Poner a ${hero} en el equipo`,
    meMissing: (hero: string) => `${hero} no está en el equipo: los consejos de daño no saben qué falta.`,
    meIn: 'Los consejos de daño en Qué hacer ahora siguen lo que le falta a este equipo.',
  },

  roshan: {
    count: (done: number, total: number) => `Roshan Bebé: ${done} de ${total}`,
    help: (level: string) =>
      `El desafío del Roshan Bebé pide vencer a Cogliacci en ${level} o superior con todos los héroes. El juego no se lo cuenta a la app: márcalos tú.`,
    mark: 'Marcar',
    marking: (level: string) => `Toca cada héroe con el que ya ganaste en ${level} o superior. Toca otra vez para desmarcar.`,
    left: 'Solo los que faltan',
    leftShort: 'Faltan',
    leftTitle: 'Oculta los héroes ya marcados.',
    done: 'Roshan Bebé hecho',
    none: 'No falta ninguno: todos los héroes están marcados.',
    me: (hero: string) => `Roshan Bebé: marcar ${hero}`,
    meDone: (hero: string) => `✓ ${hero} hecho para el Roshan Bebé`,
    meTitle: (hero: string, level: string) => `Márcalo cuando venzas a Cogliacci con ${hero} en ${level} o superior. Toca otra vez para desmarcar.`,
  },

  roles: { tank: 'Tanque', aoe: 'Área', boss: 'Jefe', heal: 'Cura' },

  perks: {
    title: 'Intercambio extraño: cómo dejar el árbol',
    pointsQuestion: '¿Cuántos puntos tienes?',
    rangeAria: 'Puntos en el Intercambio extraño',
    cogsFor: 'Engranajes para tener esos puntos',
    treeAria: 'Árbol sugerido',
    goals: 'Metas para cualquier héroe',
    suggestion: (hero: string, rows: string) => `Sugerencia para **${hero}**${rows ? `: ${rows}` : ''}.`,
    points: (n: number) => `${n} ${plural(n, 'punto', 'puntos')}`,
    spent: (n: number) => `${n} pt`,
    nextGoal: 'Próxima meta: ',
    goalAt: (points: number, more: number, cogs: string) => `Con ${points} puntos: faltan ${more} (${cogs} engranajes).`,
    maxed: '**Llegaste al límite de puntos.** Ahora solo queda redistribuir cuando cambies de héroe.',
    onlySmall: 'De aquí al límite de puntos, la sugerencia solo completa nodos pequeños.',
    left: (n: number) =>
      `Te ${plural(n, 'sobra', 'sobran')} ${n} ${plural(n, 'punto', 'puntos')}: el próximo nodo de la sugerencia cuesta más.`,
    cogs: (cogs: string) => `${cogs} engranajes`,
    sources: (text: string) => `Fuentes: ${text}`,
  },

  bosses: {
    title: 'Guía rápida de los jefes',
    guide: 'Consejos para la partida',
    guideSource: 'Del video de 9 consejos de yuhdoto y de las guías de midwaymadness.org, comprobado en los archivos del juego.',
  },

  foot: {
    sources: 'Fuentes: ',
    open: (url: string) => `Abrir ${url} en el navegador`,
    tail: (others: string, date: string, version: string) =>
      `${others}. Datos del ${date}; revísalos después de cada parche. Versión ${version}.`,
  },

  update: {
    text: (version: string, date: string) =>
      `Esta versión (${version}) es del ${date}. Sale una versión nueva cuando cambian el modo o las builds: mira si ya hay una.`,
    open: 'Ver versiones',
    later: 'Después',
    title: 'Versión nueva',
    close: 'Cerrar',
    intro:
      '**Novedad:** al abrir y una vez al día, la app le pregunta al GitHub del proyecto si salió una versión nueva. Solo esa pregunta sale de tu PC: nada sobre ti, el juego o la partida. Cada pedido queda anotado en un registro que puedes abrir. ¿No lo quieres? Haz clic derecho en el icono de la app, junto al reloj de Windows, y desmarca **Buscar versión nueva automáticamente**.',
    available: (latest: string, current: string) =>
      `Salió la versión **${latest}** (la tuya es la ${current}). La app la descarga del GitHub del proyecto, comprueba la firma y la instala: se cierra y vuelve sola en menos de un minuto.`,
    now: 'Actualizar ahora',
    downloading: (latest: string, percent: number) => `Descargando la versión ${latest}: ${percent}%`,
    installing: (latest: string) => `Versión ${latest} comprobada. Instalando: el panel se cierra y vuelve solo.`,
    failed: (latest: string) => `No se pudo instalar la versión ${latest} desde aquí. Inténtalo de nuevo o descárgala de la página de versiones.`,
    retry: 'Intentar de nuevo',
    logHead:
      'Pocket Circus: todo lo que la app le pidió a internet. Solo habla con el GitHub del proyecto (github.com/costaneto222/pocket-circus y githubusercontent.com, desde donde GitHub entrega los archivos), solo para ver si salió una versión nueva y, cuando tú lo pides, descargar el instalador. No envía nada sobre ti, el juego o la partida. Cada línea: día, hora, pedido y respuesta.',
  },

  live: {
    missing: 'La conexión con Dota no está instalada en esta PC.',
    busy: 'Otro programa está usando el mismo puerto. Lo vuelvo a intentar solo.',
    error: 'No pude iniciar la escucha de Dota.',
    refused: (n: string) => `Llegó una solicitud con la clave equivocada (${n}). No se usó nada.`,
    off: 'Desactivado: héroe, oro y objetos solo a mano.',
    receiving: 'Activado. Recibiendo de Dota ahora.',
    on: 'Activado. El héroe, el oro y los objetos vienen de Dota cuando juegas.',
    recordOff: 'Para cuando salga un parche nuevo: guarda en esta PC todo lo que envía Dota.',
    packets: (n: number, shown: string) => `${shown} ${plural(n, 'paquete', 'paquetes')}`,
    saved: (n: number, shown: string) => `${shown} ${plural(n, 'instantánea guardada', 'instantáneas guardadas')}`,
    full: ' Límite de espacio alcanzado: ya no guardo más instantáneas.',
    recording: (packets: string, saved: string, full: string) => `Grabando: ${packets}, ${saved}.${full}`,
    recordOn: (saved: string, full: string) => `Activada. ${saved}.${full}`,
    recordingTag: ' · grabando',
    onlyRecording: (n: string) => `Grabando lo que envía Dota: ${n} paquetes.`,
    menu: 'Dota abierto. Esperando una partida de la Calle de la Locura.',
    notCirco: 'Dota está enviando datos, pero la partida no es de la Calle de la Locura.',
    unknownHero: (name: string) => `Juegas con ${name}: el panel no tiene consejos para ese héroe.`,
    waitingPick: 'Partida de la Calle de la Locura: esperando la elección de héroe.',
    fromGame: (hero: string) => `Del juego: ${hero}, oro y objetos.`,
    stopped: 'Dota dejó de enviar. El oro y los objetos se pueden editar otra vez.',
    recordWaiting: 'Grabación activada. Esperando a Dota.',
  },

  toast: {
    undo: 'Deshacer',
    runReset: (hero: string) => `Partida con ${hero} reiniciada.`,
    newMatch: (hero: string) => `Partida nueva: Recuerdos y acto de ${hero} reiniciados.`,
    heroFromGame: 'El héroe viene del juego. Para elegirlo a mano, desactiva "Autocompletar" en el menú.',
  },

  bootError: (err: string) => `No pude iniciar el panel: ${err}`,

  ver: {
    short: (version: string) => `Versión ${version}`,
    shortTest: (version: string) => `Versión ${version} de prueba`,
    test: 'test',
    isLatest: 'es la más nueva',
    hasNewer: (latest: string) => `salió la ${latest}`,
    latest: (version: string, date: string) =>
      `Tienes la versión **${version}**, la más nueva en el GitHub del proyecto (comprobado el ${date}).`,
    behind: (version: string, latest: string) => `Tienes la versión **${version}**. Ya salió la **${latest}**.`,
    off: (version: string) =>
      `Tienes la versión **${version}**. Con **Buscar versión nueva automáticamente** desmarcado (clic derecho en el icono de la app, junto al reloj de Windows), la app no sabe si es la más nueva.`,
    unknown: (version: string) =>
      `Tienes la versión **${version}**. El GitHub del proyecto todavía no respondió: la app no sabe si es la más nueva.`,
    official: (version: string, date: string) =>
      `Compilación oficial de GitHub, del ${date}: es la misma v${version} de la página de versiones.`,
    local: (version: string, date: string) =>
      `Compilación de prueba, del ${date}: no es la que publicó GitHub y puede ser distinta de la v${version} de la página de versiones.`,
    open: 'Ver en GitHub',
  },

  tray: {
    show: 'Mostrar',
    hide: 'Ocultar',
    compact: 'Modo compacto',
    clickThrough: 'Clic a través',
    keepFocus: 'No quitarle el foco al juego',
    recenter: 'Traer la ventana de vuelta a la pantalla',
    help: 'Ayuda y atajos',
    updates: 'Buscar versión nueva',
    autoUpdates: 'Buscar versión nueva automáticamente',
    updateLog: 'Abrir el registro de conexiones',
    available: (version: string) => `Versión ${version} disponible`,
    updateNow: 'Actualizar ahora',
    downloading: (version: string, percent: number) => `Descargando la versión ${version}: ${percent}%`,
    installing: (version: string) => `Instalando la versión ${version}…`,
    quit: 'Salir',
  },

  shortcuts: {
    toggle: 'Mostrar u ocultar',
    clickThrough: 'Clic a través (hacer clic en el juego a través del panel)',
    mode: 'Modo compacto o completo',
    shop: 'Mirar la tienda (una foto de la pantalla para leer la tienda del mercader)',
  },
};

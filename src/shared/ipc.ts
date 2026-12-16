/** Nomes dos canais entre a janela e o processo principal. */
export const IPC = {
  boot: 'boot',
  saveState: 'state:save',
  opacity: 'ui:opacity',
  mode: 'ui:mode',
  clickThrough: 'ui:click-through',
  keepGameFocus: 'ui:keep-game-focus',
  dismissTip: 'ui:dismiss-tip',
  hide: 'win:hide',
  quit: 'app:quit',
  openSource: 'open:source',
  dragStart: 'drag:start',
  dragMove: 'drag:move',
  dragEnd: 'drag:end',
  resizeStart: 'resize:start',
  resizeMove: 'resize:move',
  resizeEnd: 'resize:end',
  keyboard: 'kbd',
  // do processo principal para a janela
  settings: 'settings',
  help: 'help',
} as const;

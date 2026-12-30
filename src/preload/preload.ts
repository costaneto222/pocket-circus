// Ponte entre a página e o processo principal. A página não tem acesso ao Node:
// só enxerga as funções abaixo.
import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc';
import type { LangChoice } from '../shared/i18n';
import type { AppState, BootInfo, CircoApi, GameInfo, Mode, ProbeStatus, ResizeEdge, ShopNews, UiSettings, UpdateStatus } from '../shared/types';

const api: CircoApi = {
  boot: () => ipcRenderer.invoke(IPC.boot) as Promise<BootInfo>,
  saveState: (state: AppState) => ipcRenderer.send(IPC.saveState, state),
  setOpacity: (value: number) => ipcRenderer.send(IPC.opacity, value),
  setMode: (mode: Mode) => ipcRenderer.send(IPC.mode, mode),
  setClickThrough: (on: boolean) => ipcRenderer.send(IPC.clickThrough, on),
  setKeepGameFocus: (on: boolean) => ipcRenderer.send(IPC.keepGameFocus, on),
  setProbe: (on: boolean) => ipcRenderer.send(IPC.probeSet, on),
  setLive: (on: boolean) => ipcRenderer.send(IPC.liveSet, on),
  setShopEye: (on: boolean) => ipcRenderer.send(IPC.shopEyeSet, on),
  lookAtShop: () => ipcRenderer.send(IPC.shopLook),
  setLang: (lang: LangChoice) => ipcRenderer.send(IPC.lang, lang),
  dismissTip: () => ipcRenderer.send(IPC.dismissTip),
  hide: () => ipcRenderer.send(IPC.hide),
  quit: () => ipcRenderer.send(IPC.quit),
  openSource: (index: number) => ipcRenderer.send(IPC.openSource, index),
  openAdvisor: () => ipcRenderer.send(IPC.openAdvisor),
  openDonate: () => ipcRenderer.send(IPC.openDonate),
  openReleases: () => ipcRenderer.send(IPC.openReleases),
  updateLater: () => ipcRenderer.send(IPC.updateLater),
  updateNow: () => ipcRenderer.send(IPC.updateNow),
  dragStart: () => ipcRenderer.send(IPC.dragStart),
  dragMove: () => ipcRenderer.send(IPC.dragMove),
  dragEnd: () => ipcRenderer.send(IPC.dragEnd),
  resizeStart: (edge: ResizeEdge) => ipcRenderer.send(IPC.resizeStart, edge),
  resizeMove: () => ipcRenderer.send(IPC.resizeMove),
  resizeEnd: () => ipcRenderer.send(IPC.resizeEnd),
  keyboard: (on: boolean) => ipcRenderer.send(IPC.keyboard, on),
  onSettings: (cb: (settings: UiSettings) => void) => {
    ipcRenderer.on(IPC.settings, (_event, settings: UiSettings) => cb(settings));
  },
  onShowHelp: (cb: () => void) => {
    ipcRenderer.on(IPC.help, () => cb());
  },
  onProbe: (cb: (status: ProbeStatus) => void) => {
    ipcRenderer.on(IPC.probe, (_event, status: ProbeStatus) => cb(status));
  },
  onGame: (cb: (info: GameInfo) => void) => {
    ipcRenderer.on(IPC.game, (_event, info: GameInfo) => cb(info));
  },
  onShop: (cb: (news: ShopNews) => void) => {
    ipcRenderer.on(IPC.shop, (_event, news: ShopNews) => cb(news));
  },
  onUpdate: (cb: (status: UpdateStatus) => void) => {
    ipcRenderer.on(IPC.update, (_event, status: UpdateStatus) => cb(status));
  },
};

contextBridge.exposeInMainWorld('circo', api);

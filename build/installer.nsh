; Passos extras do instalador do Circo de Bolso.
;
; O modelo do electron-builder guarda uma cópia do próprio instalador (mais de 100 MB) em
; %LOCALAPPDATA%\circo-de-bolso-updater, para atualizações automáticas. Este app não se
; atualiza sozinho nem usa rede, então a cópia é apagada no fim da instalação e, por
; garantia, também na desinstalação. Só o arquivo conhecido é apagado; a pasta só sai se
; ficar vazia.

!macro customInstall
  Delete "$LOCALAPPDATA\circo-de-bolso-updater\installer.exe"
  RMDir "$LOCALAPPDATA\circo-de-bolso-updater"
!macroend

!macro customUnInstall
  Delete "$LOCALAPPDATA\circo-de-bolso-updater\installer.exe"
  RMDir "$LOCALAPPDATA\circo-de-bolso-updater"
!macroend

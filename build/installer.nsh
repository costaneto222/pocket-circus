; Passos extras do instalador do Pocket Circus (antigo Circo de Bolso).
;
; 1. Limpeza: o modelo do electron-builder guarda uma cópia do próprio instalador em
;    %LOCALAPPDATA%\<nome>-updater, para o atualizador dele. Este app não usa esse atualizador (a
;    atualização pelo app é a de src/main/updater.ts, que baixa e confere o instalador de cada vez),
;    então a cópia é apagada. Só o arquivo conhecido sai; a pasta só se ficar vazia.
;
; 2. Preenchimento automático (opcional, só com o "sim" da pessoa): se o Dota 2 estiver instalado,
;    o instalador pergunta se pode criar a integração oficial da Valve (Game State Integration).
;    Com o sim, cria exatamente dois arquivos, os mesmos de "npm run gsi -- install":
;      <Dota 2>\game\dota\cfg\gamestate_integration\gamestate_integration_circo.cfg  (o Dota lê ao abrir)
;      %APPDATA%\Pocket Circus\gsi.json  (o app lê: porta e chave; quem já usava fica na pasta antiga)
;    Se os dois já existem (atualização), nada é perguntado nem mudado. Ao desinstalar (não ao
;    atualizar), os dois são apagados. Nenhum outro arquivo da pasta do jogo é lido ou tocado.
;    O app em si continua sem conhecer a pasta do jogo (tests/unit/safety.test.ts).
;
;    Para testes automáticos: CIRCO_TEST_STEAM (pasta da Steam no lugar do registro),
;    CIRCO_USER_DATA (pasta de dados) e CIRCO_TEST_INTEGRATION=yes|no (responde a pergunta).

!include LogicLib.nsh

!define PC_GSI_PORT 38417
!define PC_GSI_CFG "gamestate_integration_circo.cfg"
!define PC_DOTA_SUB "steamapps\common\dota 2 beta\game\dota"

Var pcDota
Var pcData

!macro PC_FUNCTIONS UN
; Troca "/" por "\" em $R0.
Function ${UN}pcBackslashes
  Push $R1
  Push $R2
  Push $R3
  StrCpy $R1 ""
  StrCpy $R2 0
  ${Do}
    StrCpy $R3 $R0 1 $R2
    ${If} $R3 == ""
      ${ExitDo}
    ${EndIf}
    ${If} $R3 == "/"
      StrCpy $R3 "\"
    ${EndIf}
    StrCpy $R1 "$R1$R3"
    IntOp $R2 $R2 + 1
  ${Loop}
  StrCpy $R0 $R1
  Pop $R3
  Pop $R2
  Pop $R1
FunctionEnd

; De uma linha do libraryfolders.vdf ( "path"  "D:\\SteamLibrary" ), tira a pasta em $R0 ("" se a
; linha não for de pasta). As barras duplas do arquivo viram simples.
Function ${UN}pcVdfPath
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  ; acha o texto "path" (com aspas)
  StrCpy $R1 0
  StrCpy $R4 ""
  ${Do}
    StrCpy $R2 $R0 6 $R1
    ${If} $R2 == ""
      ${ExitDo}
    ${EndIf}
    ${If} $R2 == '"path"'
      IntOp $R1 $R1 + 6
      ; pula até a próxima aspa
      ${Do}
        StrCpy $R2 $R0 1 $R1
        ${If} $R2 == ""
        ${OrIf} $R2 == '"'
          ${ExitDo}
        ${EndIf}
        IntOp $R1 $R1 + 1
      ${Loop}
      ${If} $R2 == '"'
        IntOp $R1 $R1 + 1
        ; copia até a aspa de fechamento, trocando "\\" por "\"
        ${Do}
          StrCpy $R2 $R0 1 $R1
          ${If} $R2 == ""
          ${OrIf} $R2 == '"'
            ${ExitDo}
          ${EndIf}
          StrCpy $R3 $R0 2 $R1
          ${If} $R3 == "\\"
            IntOp $R1 $R1 + 1
          ${EndIf}
          StrCpy $R4 "$R4$R2"
          IntOp $R1 $R1 + 1
        ${Loop}
      ${EndIf}
      ${ExitDo}
    ${EndIf}
    IntOp $R1 $R1 + 1
  ${Loop}
  StrCpy $R0 $R4
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
FunctionEnd

; Acha a pasta "game\dota" do Dota 2 pela Steam. Resultado em $pcDota ("" se não achar).
Function ${UN}pcFindDota
  Push $R0
  Push $R1
  Push $R5
  StrCpy $pcDota ""
  ReadEnvStr $R5 CIRCO_TEST_STEAM
  ${If} $R5 == ""
    ReadRegStr $R5 HKCU "Software\Valve\Steam" "SteamPath"
  ${EndIf}
  ${If} $R5 != ""
    StrCpy $R0 $R5
    Call ${UN}pcBackslashes
    StrCpy $R5 $R0
    ${If} ${FileExists} "$R5\${PC_DOTA_SUB}\gameinfo.gi"
      StrCpy $pcDota "$R5\${PC_DOTA_SUB}"
    ${ElseIf} ${FileExists} "$R5\steamapps\libraryfolders.vdf"
      ClearErrors
      FileOpen $R1 "$R5\steamapps\libraryfolders.vdf" r
      ${IfNot} ${Errors}
        ${Do}
          ClearErrors
          FileRead $R1 $R0
          ${If} ${Errors}
            ${ExitDo}
          ${EndIf}
          Call ${UN}pcVdfPath
          ${If} $R0 != ""
          ${AndIf} ${FileExists} "$R0\${PC_DOTA_SUB}\gameinfo.gi"
            StrCpy $pcDota "$R0\${PC_DOTA_SUB}"
            ${ExitDo}
          ${EndIf}
        ${Loop}
        FileClose $R1
      ${EndIf}
    ${EndIf}
  ${EndIf}
  Pop $R5
  Pop $R1
  Pop $R0
FunctionEnd

; Pasta de dados do app, com a mesma regra de src/main/data-dir.ts. Resultado em $pcData.
Function ${UN}pcFindData
  Push $R0
  ReadEnvStr $R0 CIRCO_USER_DATA
  ${If} $R0 != ""
    StrCpy $pcData $R0
  ${ElseIf} ${FileExists} "$APPDATA\Pocket Circus\*.*"
    StrCpy $pcData "$APPDATA\Pocket Circus"
  ${ElseIf} ${FileExists} "$APPDATA\Circo de Bolso\*.*"
    StrCpy $pcData "$APPDATA\Circo de Bolso"
  ${Else}
    StrCpy $pcData "$APPDATA\Pocket Circus"
  ${EndIf}
  Pop $R0
FunctionEnd
!macroend

!ifdef BUILD_UNINSTALLER
  !insertmacro PC_FUNCTIONS "un."
!else
  !insertmacro PC_FUNCTIONS ""

; Chave da integração: 64 caracteres hexadecimais de dois GUIDs aleatórios do Windows.
Function pcNewToken
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  StrCpy $R0 ""
  ${For} $R4 1 2
    System::Call 'ole32::CoCreateGuid(g .R1)'
    StrCpy $R2 0
    ${Do}
      StrCpy $R3 $R1 1 $R2
      ${If} $R3 == ""
        ${ExitDo}
      ${EndIf}
      ${If} $R3 != "{"
      ${AndIf} $R3 != "}"
      ${AndIf} $R3 != "-"
        StrCpy $R0 "$R0$R3"
      ${EndIf}
      IntOp $R2 $R2 + 1
    ${Loop}
  ${Next}
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
FunctionEnd

Function pcOfferIntegration
  Push $R0
  Push $R1
  Push $R2
  Call pcFindDota
  ${If} $pcDota == ""
    Goto pcDone
  ${EndIf}
  Call pcFindData
  StrCpy $R2 "$pcDota\cfg\gamestate_integration\${PC_GSI_CFG}"
  ${If} ${FileExists} $R2
  ${AndIf} ${FileExists} "$pcData\gsi.json"
    Goto pcDone ; já instalada: uma atualização não pergunta de novo
  ${EndIf}

  ReadEnvStr $R0 CIRCO_TEST_INTEGRATION
  ${If} $R0 == "no"
    Goto pcDone
  ${ElseIf} $R0 != "yes"
    ${If} $LANGUAGE == 1046
      StrCpy $R1 "Ligar o preenchimento automático?$\r$\n$\r$\nCom isso, o próprio Dota envia herói, ouro e itens para o Pocket Circus, pelo recurso oficial da Valve (Game State Integration). Será criado um único arquivo na pasta do Dota:$\r$\n$R2$\r$\n$\r$\nDepois, na Steam, acrescente -gamestateintegration às opções de inicialização do Dota 2 e reabra o jogo.$\r$\n$\r$\nPara desfazer, desinstale o Pocket Circus. Para ligar depois, rode este instalador de novo."
    ${ElseIf} $LANGUAGE == 3082
      StrCpy $R1 "¿Activar el llenado automático?$\r$\n$\r$\nAsí, el propio Dota envía héroe, oro y objetos a Pocket Circus, con la función oficial de Valve (Game State Integration). Se creará un único archivo en la carpeta de Dota:$\r$\n$R2$\r$\n$\r$\nLuego, en Steam, agrega -gamestateintegration a las opciones de lanzamiento de Dota 2 y vuelve a abrir el juego.$\r$\n$\r$\nPara deshacerlo, desinstala Pocket Circus. Para activarlo más tarde, vuelve a ejecutar este instalador."
    ${ElseIf} $LANGUAGE == 1049
      StrCpy $R1 "Включить автозаполнение?$\r$\n$\r$\nТогда сама Dota будет передавать в Pocket Circus героя, золото и предметы через официальную функцию Valve (Game State Integration). В папке Dota будет создан один файл:$\r$\n$R2$\r$\n$\r$\nЗатем в Steam добавьте -gamestateintegration в параметры запуска Dota 2 и перезапустите игру.$\r$\n$\r$\nЧтобы отменить, удалите Pocket Circus. Чтобы включить позже, запустите этот установщик ещё раз."
    ${Else}
      StrCpy $R1 "Turn on auto-fill?$\r$\n$\r$\nDota itself will send your hero, gold and items to Pocket Circus through Valve's official Game State Integration. A single file will be created in the Dota folder:$\r$\n$R2$\r$\n$\r$\nThen, in Steam, add -gamestateintegration to Dota 2's launch options and restart the game.$\r$\n$\r$\nTo undo it, uninstall Pocket Circus. To turn it on later, run this installer again."
    ${EndIf}
    MessageBox MB_YESNO|MB_ICONQUESTION $R1 /SD IDNO IDYES pcYes
    Goto pcDone
  ${EndIf}

  pcYes:
  Call pcNewToken
  CreateDirectory "$pcDota\cfg\gamestate_integration"
  ClearErrors
  FileOpen $R1 $R2 w
  ${IfNot} ${Errors}
    FileWrite $R1 '"Pocket Circus"$\r$\n{$\r$\n$\t"uri"$\t$\t"http://127.0.0.1:${PC_GSI_PORT}/"$\r$\n$\t"timeout"$\t"5.0"$\r$\n$\t"buffer"$\t"0.1"$\r$\n$\t"throttle"$\t"0.5"$\r$\n$\t"heartbeat"$\t"30.0"$\r$\n'
    FileWrite $R1 '$\t"data"$\r$\n$\t{$\r$\n$\t$\t"provider"$\t"1"$\r$\n$\t$\t"map"$\t"1"$\r$\n$\t$\t"player"$\t"1"$\r$\n$\t$\t"hero"$\t"1"$\r$\n$\t$\t"abilities"$\t"1"$\r$\n$\t$\t"items"$\t"1"$\r$\n$\t$\t"neutralitems"$\t"1"$\r$\n'
    FileWrite $R1 '$\t$\t"draft"$\t"1"$\r$\n$\t$\t"events"$\t"1"$\r$\n$\t$\t"buildings"$\t"1"$\r$\n$\t$\t"roshan"$\t"1"$\r$\n$\t$\t"couriers"$\t"1"$\r$\n$\t$\t"league"$\t"1"$\r$\n$\t}$\r$\n'
    FileWrite $R1 '$\t"auth"$\r$\n$\t{$\r$\n$\t$\t"token"$\t"$R0"$\r$\n$\t}$\r$\n}$\r$\n'
    FileClose $R1
    CreateDirectory $pcData
    FileOpen $R1 "$pcData\gsi.json" w
    FileWrite $R1 '{$\r$\n  "v": 1,$\r$\n  "port": ${PC_GSI_PORT},$\r$\n  "token": "$R0"$\r$\n}$\r$\n'
    FileClose $R1
  ${EndIf}

  pcDone:
  Pop $R2
  Pop $R1
  Pop $R0
FunctionEnd
!endif

!macro customInstall
  Delete "$LOCALAPPDATA\pocket-circus-updater\installer.exe"
  RMDir "$LOCALAPPDATA\pocket-circus-updater"
  Delete "$LOCALAPPDATA\circo-de-bolso-updater\installer.exe"
  RMDir "$LOCALAPPDATA\circo-de-bolso-updater"
  Call pcOfferIntegration
!macroend

!macro customUnInstall
  Delete "$LOCALAPPDATA\pocket-circus-updater\installer.exe"
  RMDir "$LOCALAPPDATA\pocket-circus-updater"
  Delete "$LOCALAPPDATA\circo-de-bolso-updater\installer.exe"
  RMDir "$LOCALAPPDATA\circo-de-bolso-updater"
  ; Numa atualização o desinstalador da versão anterior também roda: aí a integração fica.
  ${ifNot} ${isUpdated}
    Call un.pcFindDota
    ${If} $pcDota != ""
      Delete "$pcDota\cfg\gamestate_integration\${PC_GSI_CFG}"
    ${EndIf}
    Call un.pcFindData
    Delete "$pcData\gsi.json"
  ${endIf}
!macroend

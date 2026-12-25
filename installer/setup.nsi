Unicode true
RequestExecutionLevel user
ManifestDPIAware true
SetCompressor /SOLID lzma
SetCompressorDictSize 16
SetDatablockOptimize on
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "FileFunc.nsh"
!define PROD "Cupom Automático"
!define APP "CupomAutomatico.exe"
!define UNINST "Desinstalar.exe"
Name "${PROD}"
OutFile "${SAIDA}"
InstallDir "$LOCALAPPDATA\Programs\CupomAutomatico"
BrandingText "${PROD}  ·  ${VER}"
VIProductVersion "${VER}.0"
VIAddVersionKey "ProductName" "${PROD}"
VIAddVersionKey "FileDescription" "Instalador do ${PROD}"
VIAddVersionKey "FileVersion" "${VER}"
VIAddVersionKey "ProductVersion" "${VER}"
VIAddVersionKey "LegalCopyright" "© 2026 Nicolas Lacerda"
!define MUI_ICON "cupom.ico"
!define MUI_UNICON "cupom.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Instalar o Cupom Automático"
!define MUI_WELCOMEPAGE_TEXT "Gere links de afiliado no computador e conecte o WhatsApp se desejar.$\r$\n$\r$\nEsta versão já inclui o Node.js e as dependências. A instalação vale apenas para o seu usuário do Windows.$\r$\n$\r$\nFeche a versão instalada antes de atualizar. Os dados da versão 2 ficam na pasta antiga."
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_HEADER_TEXT "Licença de uso do Cupom Automático"
!define MUI_PAGE_HEADER_SUBTEXT "Leia a licença proprietária antes de continuar."
!define MUI_LICENSEPAGE_TEXT_TOP "A publicação do código não concede autorização de uso."
!define MUI_LICENSEPAGE_TEXT_BOTTOM "Confirme sua autorização para instalar. Se não tiver autorização, clique em Cancelar."
!define MUI_LICENSEPAGE_CHECKBOX
!define MUI_LICENSEPAGE_CHECKBOX_TEXT "Sou o titular ou tenho contrato individual que autoriza esta instalação."
!define MUI_LICENSEPAGE_BUTTON "Instalar"
!insertmacro MUI_PAGE_LICENSE "licenca-utf16.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP}"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o Cupom Automático"
!define MUI_FINISHPAGE_SHOWREADME "$INSTDIR\app\COMO USAR.txt"
!define MUI_FINISHPAGE_SHOWREADME_TEXT "Ler o guia de uso"
!define MUI_FINISHPAGE_SHOWREADME_NOTCHECKED
!insertmacro MUI_PAGE_FINISH
!define MUI_UNCONFIRMPAGE_TEXT_TOP "O aplicativo e os atalhos serão removidos. Seus dados e contas ficarão preservados em %LOCALAPPDATA%\CupomAutomatico\data. Para revogar o WhatsApp, remova o aparelho pelo celular."
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_UNPAGE_FINISH
!insertmacro MUI_LANGUAGE "PortugueseBR"

Var regkey
Var desk
Var menuDir
Var base
Var teste
Var setupLock
!macro BloquearSeAtivo
  System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "Local\CupomAutomatico3") p.r7'
  ${If} $7 != 0
    System::Call 'kernel32::CloseHandle(p r7)'
    MessageBox MB_ICONEXCLAMATION|MB_OK "Encerre o Cupom Automático pelo ícone perto do relógio e tente novamente." /SD IDOK
    SetErrorLevel 10
    Quit
  ${EndIf}
!macroend

!macro Inicializar
  SetShellVarContext current
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_ICONSTOP|MB_OK "É necessário o Windows 10 ou 11 x64." /SD IDOK
    SetErrorLevel 11
    Quit
  ${EndIf}
  SetRegView 64
  StrCpy $base "$LOCALAPPDATA\Programs\CupomAutomatico"
  StrCpy $desk "$DESKTOP"
  StrCpy $menuDir "$SMPROGRAMS"
  StrCpy $regkey "Software\Microsoft\Windows\CurrentVersion\Uninstall\CupomAutomatico"
  StrCpy $teste "0"
  ; Somente o teste automatizado usa o TEMP isolado e atalhos descartáveis.
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/TESTE" $R1
  ${IfNot} ${Errors}
    IfSilent +2
    Abort
    IfFileExists "$TEMP\CupomAutomatico-QA\teste.ok" +2
    Abort
    StrCpy $teste "1"
    StrCpy $base "$TEMP\CupomAutomatico-QA\Programs\CupomAutomatico"
    StrCpy $desk "$TEMP\CupomAutomatico-QA\Desktop"
    StrCpy $menuDir "$TEMP\CupomAutomatico-QA\Start"
    StrCpy $regkey "Software\CupomAutomatico-QA\Uninstall"
  ${EndIf}
  System::Call 'kernel32::CreateMutexW(p 0, i 0, w "Local\CupomAutomaticoSetup3") p.r8 ?e'
  Pop $9
  StrCpy $setupLock $8
  ${If} $8 == 0
  ${OrIf} $9 == 183
    SetErrorLevel 12
    Quit
  ${EndIf}
  !insertmacro BloquearSeAtivo
!macroend

Function .onInit
  !insertmacro Inicializar
  StrCpy $INSTDIR $base
  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
  ${If} $0 < 528040
    MessageBox MB_ICONSTOP|MB_OK "Instale o .NET Framework 4.8 pela Microsoft ou atualize o Windows antes de continuar." /SD IDOK
    SetErrorLevel 13
    Quit
  ${EndIf}
FunctionEnd

Function un.onInit
  !insertmacro Inicializar
  ${If} $INSTDIR != $base
    SetErrorLevel 14
    Quit
  ${EndIf}
  IfFileExists "$INSTDIR\app\.cupom-3" +2
  Abort
FunctionEnd

!macro LimparArquivos
  !include "remover.nsh"
  Delete "$0\.cupom-3"
  RMDir "$0"
!macroend
Function Limpar
  !insertmacro LimparArquivos
FunctionEnd
Function un.Limpar
  !insertmacro LimparArquivos
FunctionEnd

Section "Cupom Automático"
  !insertmacro BloquearSeAtivo
  IfFileExists "$INSTDIR\app\.cupom-3" atualizar
  IfFileExists "$INSTDIR\*.*" seguranca
  Goto preparar
atualizar:
  IfFileExists "$INSTDIR\anterior\*.*" seguranca
  IfFileExists "$INSTDIR\anterior.exe" seguranca
preparar:
  IfFileExists "$INSTDIR\novo\*.*" seguranca
  IfFileExists "$INSTDIR\novo.exe" seguranca
  SetOutPath "$INSTDIR\novo"
  ClearErrors
  File /r "payload\app\*.*"
  FileOpen $1 "$INSTDIR\novo\.cupom-3" w
  FileWrite $1 "${VER}"
  FileClose $1
  SetOutPath "$INSTDIR"
  File /oname=novo.exe "payload\${APP}"
  WriteUninstaller "$INSTDIR\remover-novo.exe"
  IfErrors falha
  IfFileExists "$INSTDIR\app\.cupom-3" 0 instalar
  Rename "$INSTDIR\app" "$INSTDIR\anterior"
  IfErrors falha
  IfFileExists "$INSTDIR\${APP}" 0 instalar
  Rename "$INSTDIR\${APP}" "$INSTDIR\anterior.exe"
  IfErrors restaurar
instalar:
  Rename "$INSTDIR\novo" "$INSTDIR\app"
  IfErrors restaurar
  Rename "$INSTDIR\novo.exe" "$INSTDIR\${APP}"
  IfErrors desfazer
  Delete "$INSTDIR\${UNINST}"
  ClearErrors
  Rename "$INSTDIR\remover-novo.exe" "$INSTDIR\${UNINST}"
  IfErrors desfazerExe
  WriteRegStr HKCU "$regkey" "DisplayName" "${PROD}"
  WriteRegStr HKCU "$regkey" "DisplayVersion" "${VER}"
  WriteRegStr HKCU "$regkey" "DisplayIcon" "$INSTDIR\${APP}"
  WriteRegStr HKCU "$regkey" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "$regkey" "UninstallString" '"$INSTDIR\${UNINST}"'
  WriteRegDWORD HKCU "$regkey" "NoModify" 1
  WriteRegDWORD HKCU "$regkey" "NoRepair" 1
  CreateDirectory "$desk"
  CreateDirectory "$menuDir"
  CreateShortcut "$menuDir\${PROD}.lnk" "$INSTDIR\${APP}"
  CreateShortcut "$desk\${PROD}.lnk" "$INSTDIR\${APP}"
  IfErrors atalhos
  Goto limpar
atalhos:
  MessageBox MB_ICONEXCLAMATION|MB_OK "O aplicativo foi instalado, mas houve uma falha no registro ou nos atalhos. Abra $INSTDIR\${APP}." /SD IDOK
  SetErrorLevel 15
limpar:
  IfFileExists "$INSTDIR\anterior\.cupom-3" 0 pronto
  StrCpy $0 "$INSTDIR\anterior"
  Call Limpar
  Delete "$INSTDIR\anterior.exe"
  Goto pronto
desfazerExe:
  Delete "$INSTDIR\${APP}"
desfazer:
  Rename "$INSTDIR\app" "$INSTDIR\novo"
restaurar:
  Rename "$INSTDIR\anterior" "$INSTDIR\app"
  Rename "$INSTDIR\anterior.exe" "$INSTDIR\${APP}"
falha:
  StrCpy $0 "$INSTDIR\novo"
  Call Limpar
  Delete "$INSTDIR\novo.exe"
  Delete "$INSTDIR\remover-novo.exe"
  MessageBox MB_ICONSTOP|MB_OK "Falha ao instalar. Confira as permissões e o espaço disponível. Seus dados de usuário foram preservados." /SD IDOK
  SetErrorLevel 16
  Abort
seguranca:
  MessageBox MB_ICONSTOP|MB_OK "Há arquivos de outra instalação em $INSTDIR. Confira a pasta antes de continuar." /SD IDOK
  SetErrorLevel 17
  Abort
pronto:
SectionEnd

Section "Uninstall"
  !insertmacro BloquearSeAtivo
  Delete "$desk\${PROD}.lnk"
  Delete "$menuDir\${PROD}.lnk"
  DeleteRegKey HKCU "$regkey"
  ${If} $teste == "1"
    DeleteRegKey /ifempty HKCU "Software\CupomAutomatico-QA"
  ${EndIf}
  StrCpy $0 "$INSTDIR\app"
  Call un.Limpar
  Delete "$INSTDIR\${APP}"
  Delete "$INSTDIR\${UNINST}"
  RMDir "$INSTDIR"
SectionEnd

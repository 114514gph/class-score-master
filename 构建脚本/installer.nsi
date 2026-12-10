Unicode true
!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!addplugindir "plugins"
!define APP_NAME "班级积分大师"
!define APP_VERSION "1.3.0"
!define APP_PUBLISHER "MengYou Studio 梦犹工作室"
Name "${APP_NAME}"
OutFile "班级积分大师-安装版-1.3.0.exe"
InstallDir "$LOCALAPPDATA\Programs\${APP_NAME}"
InstallDirRegKey HKCU "Software\${APP_NAME}" "InstallDir"
RequestExecutionLevel highest
SetCompressor /SOLID lzma
CRCCheck on
Icon "appsrc\icon.ico"
UninstallIcon "appsrc\icon.ico"
VIProductVersion "1.3.0.0"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "FileDescription" "${APP_NAME}安装版"
VIAddVersionKey "FileVersion" "1.3.0.0"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey "LegalCopyright" "©MengYou® Studio™ 梦犹®工作室™"

!define MUI_ABORTWARNING
!define MUI_ICON "appsrc\icon.ico"
!define MUI_UNICON "appsrc\icon.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "appsrc\icon.ico"

Var InstallMode
Var AdminUser
Var ModeDialog
Var ModeRadioCurrent
Var ModeRadioAll

Function .onInit
  ${If} ${RunningX64}
    SetRegView 64
  ${EndIf}
  UserInfo::GetAccountType
  Pop $0
  ${If} $0 == "Admin"
  ${OrIf} $0 == "Power"
    StrCpy $AdminUser "1"
  ${Else}
    StrCpy $AdminUser "0"
  ${EndIf}
  StrCpy $InstallMode "current"
  SetShellVarContext current
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${APP_NAME}"
  ${If} ${Silent}
    ; 静默升级：沿用上次的安装位置，避免自动更新装出第二份
    ReadRegStr $0 HKCU "Software\${APP_NAME}" "InstallDir"
    ${If} $0 == ""
      ReadRegStr $0 HKLM "Software\${APP_NAME}" "InstallDir"
      ${If} $0 != ""
        SetShellVarContext all
      ${EndIf}
    ${EndIf}
    ${If} $0 != ""
      StrCpy $INSTDIR $0
    ${EndIf}
  ${EndIf}
FunctionEnd

Function ModePageCreate
  ${If} $AdminUser != "1"
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "选择安装模式" "检测到管理员权限，请选择安装范围。"
  nsDialogs::Create 1018
  Pop $ModeDialog
  ${If} $ModeDialog == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 26u "当前账户具有管理员权限。请选择安装模式："
  Pop $0
  ${NSD_CreateRadioButton} 0 34u 100% 30u "仅当前用户安装（推荐）"
  Pop $ModeRadioCurrent
  ${NSD_Check} $ModeRadioCurrent
  ${NSD_CreateLabel} 14u 57u 88% 26u "安装到当前用户的 LocalAppData，不需要写入系统目录；适合个人电脑。"
  Pop $0
  ${NSD_CreateRadioButton} 0 88u 100% 30u "所有用户安装"
  Pop $ModeRadioAll
  ${NSD_CreateLabel} 14u 111u 88% 30u "安装到 Program Files，所有 Windows 用户可见；需要管理员权限。"
  Pop $0
  ${NSD_CreateLabel} 0 150u 100% 24u "未检测到管理员权限的电脑会自动使用「仅当前用户安装」。"
  Pop $0
  nsDialogs::Show
FunctionEnd

Function ModePageLeave
  ${NSD_GetState} $ModeRadioAll $0
  ${If} $0 == 1
    StrCpy $InstallMode "all"
    SetShellVarContext all
    StrCpy $INSTDIR "$PROGRAMFILES64\${APP_NAME}"
  ${Else}
    StrCpy $InstallMode "current"
    SetShellVarContext current
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${APP_NAME}"
  ${EndIf}
FunctionEnd

!insertmacro MUI_PAGE_WELCOME
Page custom ModePageCreate ModePageLeave
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Section "安装" SecInstall
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=$PLUGINSDIR\app-64.7z "app-64-new.7z"
  RMDir /r "$INSTDIR"
  CreateDirectory "$INSTDIR"
  SetOutPath "$INSTDIR"
  Nsis7z::Extract "$PLUGINSDIR\app-64.7z"

  ${If} $InstallMode == "all"
    SetShellVarContext all
    WriteRegStr HKLM "Software\${APP_NAME}" "InstallDir" "$INSTDIR"
    WriteRegStr HKLM "Software\${APP_NAME}" "InstallMode" "all"
    WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayName" "${APP_NAME}"
    WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayVersion" "${APP_VERSION}"
    WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayIcon" "$INSTDIR\${APP_NAME}.exe"
    WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "Publisher" "${APP_PUBLISHER}"
    WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "UninstallString" '"$INSTDIR\Uninstall ${APP_NAME}.exe"'
    WriteRegDWORD HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "NoModify" 1
    WriteRegDWORD HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "NoRepair" 1
  ${Else}
    SetShellVarContext current
    WriteRegStr HKCU "Software\${APP_NAME}" "InstallDir" "$INSTDIR"
    WriteRegStr HKCU "Software\${APP_NAME}" "InstallMode" "current"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayName" "${APP_NAME}"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayVersion" "${APP_VERSION}"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayIcon" "$INSTDIR\${APP_NAME}.exe"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "Publisher" "${APP_PUBLISHER}"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "UninstallString" '"$INSTDIR\Uninstall ${APP_NAME}.exe"'
    WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "NoModify" 1
    WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "NoRepair" 1
  ${EndIf}

  WriteUninstaller "$INSTDIR\Uninstall ${APP_NAME}.exe"
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_NAME}.exe"
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_NAME}.exe"
SectionEnd

Function un.onInit
  ${If} ${RunningX64}
    SetRegView 64
  ${EndIf}
  ReadRegStr $0 HKLM "Software\${APP_NAME}" "InstallDir"
  ${If} $0 != ""
    SetShellVarContext all
    StrCpy $INSTDIR $0
  ${Else}
    SetShellVarContext current
    ReadRegStr $0 HKCU "Software\${APP_NAME}" "InstallDir"
    ${If} $0 != ""
      StrCpy $INSTDIR $0
    ${EndIf}
  ${EndIf}
FunctionEnd

Section "Uninstall"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
  RMDir "$SMPROGRAMS\${APP_NAME}"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
  DeleteRegKey HKLM "Software\${APP_NAME}"
  DeleteRegKey HKCU "Software\${APP_NAME}"
  RMDir /r "$INSTDIR"
SectionEnd

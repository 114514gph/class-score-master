Unicode true
!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"
!addplugindir "plugins"
!define APP_NAME "班级积分大师"
!define APP_VERSION "2.13.0"
!define APP_PUBLISHER "MengYou Studio 梦犹工作室"
; 安装目录统一用英文名，避免中文路径导致的兼容问题
!define DIR_NAME "ClassScoreMaster"
!define LEGACY_DIR_NAME "班级积分大师"
Name "${APP_NAME}"
OutFile "班级积分大师-安装版-2.13.0.exe"
InstallDir "$LOCALAPPDATA\Programs\${DIR_NAME}"
RequestExecutionLevel highest
SetCompressor /SOLID lzma
CRCCheck on
Icon "appsrc\icon.ico"
UninstallIcon "appsrc\icon.ico"
VIProductVersion "2.13.0.0"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "FileDescription" "${APP_NAME}安装版"
VIAddVersionKey "FileVersion" "2.13.0.0"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey "LegalCopyright" "©MengYou® Studio™ 梦犹®工作室™"
VIAddVersionKey "Language" "2052"

!define MUI_ABORTWARNING
!define MUI_ICON "appsrc\icon.ico"
!define MUI_UNICON "appsrc\icon.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "appsrc\icon.ico"

Var OldDataOK
Var InstallMode
Var AdminUser
Var ModeDialog
Var ModeRadioCurrent
Var ModeRadioAll
Var LegacyDir
Var LegacyMode

!macro ReadLegacyDir
  StrCpy $LegacyDir ""
  StrCpy $LegacyMode ""
  SetShellVarContext all
  ReadRegStr $LegacyDir HKLM "Software\${LEGACY_DIR_NAME}" "InstallDir"
  ${If} $LegacyDir != ""
    StrCpy $LegacyMode "all"
  ${EndIf}
  SetShellVarContext current
  ${If} $LegacyDir == ""
    ReadRegStr $LegacyDir HKCU "Software\${LEGACY_DIR_NAME}" "InstallDir"
    ${If} $LegacyDir != ""
      StrCpy $LegacyMode "current"
    ${EndIf}
  ${EndIf}
  ; 注册表没写但目录还在的情况
  ${If} $LegacyDir == ""
    IfFileExists "$LOCALAPPDATA\Programs\${LEGACY_DIR_NAME}\${APP_NAME}.exe" 0 +3
      StrCpy $LegacyDir "$LOCALAPPDATA\Programs\${LEGACY_DIR_NAME}"
      StrCpy $LegacyMode "current"
  ${EndIf}
  ${If} $LegacyDir == ""
    IfFileExists "$PROGRAMFILES64\${LEGACY_DIR_NAME}\${APP_NAME}.exe" 0 +3
      StrCpy $LegacyDir "$PROGRAMFILES64\${LEGACY_DIR_NAME}"
      StrCpy $LegacyMode "all"
  ${EndIf}
!macroend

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
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${DIR_NAME}"
  ; 管理员身份运行时默认选中“所有用户安装”
  ${If} $AdminUser == "1"
    StrCpy $InstallMode "all"
    SetShellVarContext all
    StrCpy $INSTDIR "$PROGRAMFILES64\${DIR_NAME}"
  ${EndIf}

  !insertmacro ReadLegacyDir

  ; 已装过英文目录的新版本：沿用原位置（只会有一份）
  ReadRegStr $0 HKCU "Software\${DIR_NAME}" "InstallDir"
  ${If} $0 != ""
    StrCpy $INSTDIR $0
  ${Else}
    ReadRegStr $0 HKLM "Software\${DIR_NAME}" "InstallDir"
    ${If} $0 != ""
      SetShellVarContext all
      StrCpy $InstallMode "all"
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
  ${NSD_CreateRadioButton} 0 34u 100% 30u "仅当前用户安装"
  Pop $ModeRadioCurrent
  ${NSD_CreateLabel} 14u 57u 88% 26u "安装到当前用户的 LocalAppData\Programs\ClassScoreMaster，不需要写入系统目录。"
  Pop $0
  ${NSD_CreateRadioButton} 0 88u 100% 30u "所有用户安装（推荐）"
  Pop $ModeRadioAll
  ${If} $InstallMode == "all"
    ${NSD_Check} $ModeRadioAll
  ${Else}
    ${NSD_Check} $ModeRadioCurrent
  ${EndIf}
  ${NSD_CreateLabel} 14u 111u 88% 30u "安装到 Program Files\ClassScoreMaster，所有 Windows 用户可见；需要管理员权限。"
  Pop $0
  ${NSD_CreateLabel} 0 140u 100% 20u "安装目录使用英文名，兼容性更好；旧版（中文目录）数据会自动迁移。"
  Pop $0
  nsDialogs::Show
FunctionEnd

Function ModePageLeave
  ${NSD_GetState} $ModeRadioAll $0
  ${If} $0 == 1
    StrCpy $InstallMode "all"
    SetShellVarContext all
    StrCpy $INSTDIR "$PROGRAMFILES64\${DIR_NAME}"
  ${Else}
    StrCpy $InstallMode "current"
    SetShellVarContext current
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${DIR_NAME}"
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
  File /oname=$PLUGINSDIR\app.asar "runtime\resources\app.asar"
  RMDir /r "$INSTDIR"
  CreateDirectory "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r /x "sherpa-onnx-linux-x64" "pkgstage\*.*"
  Nsis7z::Extract "$PLUGINSDIR\app-64.7z"
  CopyFiles /SILENT "$PLUGINSDIR\app.asar" "$INSTDIR\resources\app.asar"

  ; —— 旧版数据迁移 ——
  ; 注意：CopyFiles 不会递归子目录，而旧版数据实际在 Local Storage\leveldb 子目录里，
  ; 所以这里必须用 xcopy /E 整棵目录复制，否则数据会漏。
  ; 1) 旧版（中文安装目录）里若带 data 文件夹（便携数据），搬到新目录
  StrCpy $OldDataOK "1"
  ${If} $LegacyDir != ""
  ${AndIf} $LegacyDir != $INSTDIR
  ${AndIf} ${FileExists} "$LegacyDir\data\*.*"
    CreateDirectory "$INSTDIR\data"
    nsExec::ExecToLog '"$SYSDIR\xcopy.exe" /E /I /H /Y /Q "$LegacyDir\data\*" "$INSTDIR\data\"'
    Pop $0
    DetailPrint "旧版便携数据复制结果：$0"
    ${If} $0 != "0"
    ${AndIf} $0 != "1"
      StrCpy $OldDataOK "0"
      DetailPrint "旧版数据复制未成功，保留原目录不删除：$LegacyDir"
    ${EndIf}
  ${EndIf}
  ; 2) 旧版若把用户数据放在中文 AppData 目录，整棵补一份到英文数据目录
  ${If} ${FileExists} "$APPDATA\${LEGACY_DIR_NAME}\*.*"
  ${AndIfNot} ${FileExists} "$APPDATA\class-score-master\*.*"
    CreateDirectory "$APPDATA\class-score-master"
    nsExec::ExecToLog '"$SYSDIR\xcopy.exe" /E /I /H /Y /Q "$APPDATA\${LEGACY_DIR_NAME}\*" "$APPDATA\class-score-master\"'
    Pop $0
    DetailPrint "旧版 AppData 数据复制结果：$0"
  ${EndIf}

  ${If} $InstallMode == "all"
    SetShellVarContext all
    WriteRegStr HKLM "Software\${DIR_NAME}" "InstallDir" "$INSTDIR"
    WriteRegStr HKLM "Software\${DIR_NAME}" "InstallMode" "all"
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
    WriteRegStr HKCU "Software\${DIR_NAME}" "InstallDir" "$INSTDIR"
    WriteRegStr HKCU "Software\${DIR_NAME}" "InstallMode" "current"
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

  ; 3) 清掉旧版残留（中文目录/旧注册表/旧快捷方式），用户数据已迁移
  ${If} $LegacyDir != ""
  ${AndIf} $LegacyDir != $INSTDIR
  ${AndIf} $OldDataOK != "0"
    ${If} $LegacyMode == "all"
      SetShellVarContext all
    ${Else}
      SetShellVarContext current
    ${EndIf}
    Delete "$DESKTOP\${APP_NAME}.lnk"
    Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
    RMDir "$SMPROGRAMS\${APP_NAME}"
    RMDir /r "$LegacyDir"
    DeleteRegKey HKLM "Software\${LEGACY_DIR_NAME}"
    DeleteRegKey HKCU "Software\${LEGACY_DIR_NAME}"
    DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${LEGACY_DIR_NAME}"
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${LEGACY_DIR_NAME}"
  ${EndIf}
SectionEnd

Function un.onInit
  ${If} ${RunningX64}
    SetRegView 64
  ${EndIf}
  ReadRegStr $0 HKLM "Software\${DIR_NAME}" "InstallDir"
  ${If} $0 != ""
    SetShellVarContext all
    StrCpy $INSTDIR $0
  ${Else}
    SetShellVarContext current
    ReadRegStr $0 HKCU "Software\${DIR_NAME}" "InstallDir"
    ${If} $0 != ""
      StrCpy $INSTDIR $0
    ${EndIf}
  ${EndIf}
  ${If} $INSTDIR == ""
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${DIR_NAME}"
  ${EndIf}
FunctionEnd

Section "Uninstall"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
  RMDir "$SMPROGRAMS\${APP_NAME}"
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
  DeleteRegKey HKLM "Software\${DIR_NAME}"
  DeleteRegKey HKCU "Software\${DIR_NAME}"
  DeleteRegKey HKLM "Software\${LEGACY_DIR_NAME}"
  DeleteRegKey HKCU "Software\${LEGACY_DIR_NAME}"
  RMDir /r "$INSTDIR"
SectionEnd

Unicode true
!include "x64.nsh"
!include "WinVer.nsh"
!addplugindir "plugins"
Name "班级积分大师"
OutFile "班级积分大师-便携版-1.3.0.exe"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompress off
CRCCheck off
WindowIcon Off
AutoCloseWindow True
Icon "appsrc\icon.ico"
VIProductVersion "1.3.0.0"
VIAddVersionKey "ProductName" "班级积分大师"
VIAddVersionKey "FileDescription" "班级积分大师便携版"
VIAddVersionKey "FileVersion" "1.3.0.0"
VIAddVersionKey "ProductVersion" "1.3.0"
VIAddVersionKey "CompanyName" "MengYou Studio 梦犹工作室"
VIAddVersionKey "LegalCopyright" "©MengYou® Studio™ 梦犹®工作室™"

Section
  SetSilent silent
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=$PLUGINSDIR\app-64.7z "app-64-new.7z"
  StrCpy $INSTDIR "$PLUGINSDIR\app"
  RMDir /r "$INSTDIR"
  CreateDirectory "$INSTDIR"
  SetOutPath "$INSTDIR"
  Nsis7z::Extract "$PLUGINSDIR\app-64.7z"
  SetOutPath "$EXEDIR"
  System::Call 'Kernel32::SetEnvironmentVariable(t,t)i("PORTABLE_EXECUTABLE_DIR","$EXEDIR").r0'
  System::Call 'Kernel32::SetEnvironmentVariable(t,t)i("PORTABLE_EXECUTABLE_FILE","$EXEPATH").r0'
  ExecWait '"$INSTDIR\班级积分大师.exe"' $0
  SetErrorLevel $0
  RMDir /r "$INSTDIR"
SectionEnd

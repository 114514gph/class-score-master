Unicode true
!include "x64.nsh"
!include "WinVer.nsh"
!addplugindir "plugins"
Name "班级积分大师"
OutFile "班级积分大师-便携版-2.12.0.exe"
RequestExecutionLevel highest
SetCompressor /SOLID lzma
SetCompress off
CRCCheck off
WindowIcon Off
AutoCloseWindow True
Icon "appsrc\icon.ico"
VIProductVersion "2.12.0.0"
VIAddVersionKey "ProductName" "班级积分大师"
VIAddVersionKey "FileDescription" "班级积分大师便携版"
VIAddVersionKey "FileVersion" "2.12.0.0"
VIAddVersionKey "ProductVersion" "2.12.0"
VIAddVersionKey "CompanyName" "MengYou Studio 梦犹工作室"
VIAddVersionKey "LegalCopyright" "©MengYou® Studio™ 梦犹®工作室™"
VIAddVersionKey "Language" "2052"

Section
  SetSilent silent
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File /oname=$PLUGINSDIR\app-64.7z "app-64-new.7z"
  File /oname=$PLUGINSDIR\app.asar "runtime\resources\app.asar"
  StrCpy $INSTDIR "$PLUGINSDIR\app"
  RMDir /r "$INSTDIR"
  CreateDirectory "$INSTDIR"
  SetOutPath "$INSTDIR"
  File /r /x "sherpa-onnx-linux-x64" "pkgstage\*.*"
  Nsis7z::Extract "$PLUGINSDIR\app-64.7z"
  CopyFiles /SILENT "$PLUGINSDIR\app.asar" "$INSTDIR\resources\app.asar"
  SetOutPath "$EXEDIR"
  System::Call 'Kernel32::SetEnvironmentVariable(t,t)i("PORTABLE_EXECUTABLE_DIR","$EXEDIR").r0'
  System::Call 'Kernel32::SetEnvironmentVariable(t,t)i("PORTABLE_EXECUTABLE_FILE","$EXEPATH").r0'
  ExecWait '"$INSTDIR\班级积分大师.exe"' $0
  SetErrorLevel $0
  RMDir /r "$INSTDIR"
SectionEnd

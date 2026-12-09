@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
if not exist "MengYou-Studio-CodeSigning.cer" (
  echo 找不到 MengYou-Studio-CodeSigning.cer，请把本 bat 和 cer 放在同一文件夹。
  pause
  exit /b 1
)
echo 正在导入自签名代码签名证书（当前用户）...
certutil -user -addstore Root "MengYou-Studio-CodeSigning.cer"
certutil -user -addstore TrustedPublisher "MengYou-Studio-CodeSigning.cer"
echo.
echo 完成。请重新运行安装包；如仍提示未知发布者，请重启资源管理器或重新登录。
pause

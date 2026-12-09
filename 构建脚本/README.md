# 构建脚本

这里的 NSIS 脚本对应 1.2.0。构建前请准备：

- `dist/app-64.7z`：已包含 Electron 运行时和 `resources/app.asar` 的 7z 包
- `桌面源码/icon.ico`：安装器图标
- `构建脚本/installer.nsi`：安装版，自动检测管理员权限
- `构建脚本/portable.nsi`：便携版

当前脚本里的路径按本地构建目录写成 `app-64-new.7z` / `appsrc\icon.ico`，在其他目录构建时请按实际路径调整。安装版使用 `RequestExecutionLevel highest`，无管理员权限时不会弹 UAC，直接安装到当前用户。

# 班级积分大师 · Class Score Master

一个给中小学课堂用的本地学生积分管理应用。支持加减分、撤销上一步、随机点名、家长反馈、桌面浮标、旧版数据迁移，以及系统语音 / 在线角色音色播报。

当前版本：**1.2.0**  
作者：**©MengYou® Studio™ 梦犹®工作室™**  
仓库：https://github.com/114514gph/class-score-master  
代码许可证：**MIT**（第三方声线除外，见 `THIRD_PARTY_VOICES.md`）

## 功能

- 学生名单、头像颜色、积分排行、加减分记录
- 加分 / 扣分项目可自定义
- 每次加减分后朗读：学生姓名、项目、本次分值、当前总分
- 撤销上一步；删除记录会同步回滚积分
- 随机点名，支持多人
- 个人积分档案与家长反馈生成
- 桌面版自带浮标；关闭主界面后可收进浮标
- 旧版 `classScoreData` 数据导出与迁移
- 网页版使用独立 `classScoreDataV3` 键，不覆盖旧版数据
- 在线音色：洛天依、重音テト、初音未来、罗小黑
- 洛天依固定句离线样本

## 目录

- `班级积分大师.html`：网页版 / Electron 渲染页主源码
- `旧版数据导出.html`：读取旧版 localStorage 并生成 JSON
- `voice/`：洛天依固定句 MP3
- `桌面源码/`：Electron 的 `main.js`、`preload.js`、`float.html`、`net/`（下载引擎、网络加速、升级器）
- `构建脚本/`：NSIS 安装版 / 便携版脚本
- `LICENSE`：MIT
- `THIRD_PARTY_VOICES.md`：第三方声线权利说明
- `CODE_SIGNING.md`：代码签名政策、自签名说明与免费签名现状


## 本地语音引擎

设置页可下载约 150MB 的 VITS 中文模型（sherpa-onnx，来源 k2-fsa/sherpa-onnx 的 tts-models），
下载后完全在本机推理，断网可用。运行时放在 `native/node_modules`（`sherpa-onnx-node` +
`sherpa-onnx-win-x64`），构建前从 npmmirror 安装：

```bash
npm i sherpa-onnx-node --registry=https://registry.npmmirror.com
npm pack sherpa-onnx-win-x64 --registry=https://registry.npmmirror.com
# 解压到 native/node_modules/sherpa-onnx-win-x64
```

## 在线语音与隐私

在线音色使用公开的 GPT-SoVITS 演示服务：

`https://lj1995-gpt-sovits-proplus.hf.space`

每次加减分时，会把**学生姓名、项目名、本次分值和当前总分**发送到该公开服务合成音频。音频由第三方服务生成，本应用不控制其可用性、日志或数据保留策略。涉密姓名或不愿外发的信息请改用系统实时语音 / 洛天依固定句。

在线音色是参考声线克隆，不是官方声库；角色权利归原权利方。详见 `THIRD_PARTY_VOICES.md`。

## 构建

桌面版使用 Electron 运行时 + 手动 NSIS 打包：

```bash
# 1. 准备 Electron 运行时目录（runtime/）
# 2. 把桌面源码和 index.html 放进 app 目录，用 @electron/asar 打包：
npx @electron/asar pack 桌面源码/ runtime/resources/app.asar

# 3. 用 NSIS 生成便携版 / 安装版：
makensis 构建脚本/portable.nsi
makensis 构建脚本/installer.nsi
```

下载引擎 `桌面源码/net/downloader.js` 按 Ghost Downloader 3（GPL-3.0）的 HTTP 引擎结构改写：
单分片起步、按剩余字节拆分最慢分片、5 次 1 秒采样稳定后自动提速、`.ghd` 断点续传、失败回落
8 线程。该文件为本仓库独立实现的 JS 版本，未拷贝上游源码。

安装目录统一使用英文名：仅当前用户为 `%LOCALAPPDATA%\Programs\ClassScoreMaster`，所有用户为
`C:\Program Files\ClassScoreMaster`；从旧版（中文目录）升级时会自动迁移数据并清理旧目录。

安装版会检测管理员权限：有管理员权限时显示「仅当前用户 / 所有用户」选择；没有权限时直接使用当前用户模式。安装包默认未使用商业代码签名证书；仓库发布的自签名证书只适合测试或内部信任，公开分发时 Windows SmartScreen 仍可能提示未知发布者。证书与免费可信签名申请说明见 `CODE_SIGNING.md`。

## 旧版迁移

旧版 HTML 没有导出按钮时，使用 `旧版数据导出.html` 读取旧浏览器 localStorage 中的 `classScoreData`，生成 JSON 后在新版「设置 → 迁移旧版数据」导入。导出页只读，不会删除旧数据；导入会覆盖当前数据，建议先导出当前备份。

## License

代码采用 MIT。第三方声线、角色名称、参考音频和在线服务返回的音频不在 MIT 范围内；商业使用或公开再分发前请取得相应授权。

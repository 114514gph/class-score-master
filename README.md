# 班级积分大师 · Class Score Master

一个给中小学课堂用的本地学生积分管理应用。支持加减分、撤销上一步、随机点名、家长反馈、桌面浮标、旧版数据迁移，以及系统语音 / 在线角色音色播报。

当前版本：**2.2.002（Bugfix）**  
作者：**©MengYou® Studio™ 梦犹®工作室™**  
仓库：https://github.com/114514gph/class-score-master  
代码许可证：**MIT**（第三方声线除外，见 `THIRD_PARTY_VOICES.md`）

## 2.2.002 修复（Bugfix）

- 补齐**主程序 exe 本身**的数字签名：之前只签了安装包 / 便携版外壳，装完目录里的 `班级积分大师.exe` 没有签名，属性里看不到数字签名页。现在先签内层 exe 再打 7z / NSIS，内外都有签名。

## 2.2.001 修复（Bugfix）

- 迁移时若 leveldb 复制失败但 JSON 解析成功，仍按迁移成功处理；两者都失败时把刚挪走的 `Local Storage` 回滚原位，不让用户看到空数据。
- 手动「选择旧数据」改为先探测目录、确认后再执行迁移，取消不会再动当前数据。

## 2.2 新增：旧版电脑端数据自动迁移

- 首次启动自动查找旧版数据：中文 / 英文 AppData、便携版 exe 旁 `data`、旧预装目录、桌面 / 文档 / 下载里的数据文件夹。
- 旧版数据实际存在 `Local Storage\leveldb` 里，程序直接搬迁整棵 leveldb 目录，再解析出 JSON 兜底读入；不依赖旧版有没有导出按钮。
- **已有数据绝不覆盖**：当前存储里已经有数据、或迁过一次（有 `legacy-migration.json` 标记）就直接跳过。
- 迁移前把当前 `Local Storage` 改名为 `Local Storage.迁移前备份`，可随时回退。
- 新增「设置 → 迁移旧版数据 → 选择旧数据」手动入口：找不到旧版本时直接选 `data` 文件夹或 `%APPDATA%\班级积分大师`；已有数据时先确认再覆盖。
- 启动后提示「已自动迁移旧版电脑端数据：N 名学生、M 条记录」。
- 安装脚本修正：改用 `xcopy /E` 递归复制（`CopyFiles` 只复制一层，会漏 leveldb 子目录），复制失败保留旧目录不删。

## 2.1 新增：积分商店

- 换头像：25 积分；换昵称：20 积分，两项都换 45 积分。
- 学生用自己的积分兑换，电脑端和手机端都能操作。
- 兑换后自动写入「最近操作记录」，消费记录带锁，不能删除，避免兑完再删记录刷分。
- 电脑端直接编辑学生资料也会按同样价格扣分，不修改不扣分；积分不足会拦截。
- 手机端积分商店在右下角悬浮菜单里，头像支持选底色或上传图片。

## 2.0 新增

- **手机网页版**：<https://score.pmco.dpdns.org>，手机端可加减分，与电脑端实时同步
- **手机悬浮菜单**：最近操作记录（按拼音首字母 A–Z / # 筛选）、积分排行榜、我的账号
- **登录 / 注册**：第一位注册老师必须是「董子琪」，自动成为管理员；管理员密码即她的登录密码
- **电脑端登录保持**：登录一次后下次自动同步
- **随机点名记录可删除**：需要输入管理员密码
- **下载/升级进度**：语音模型下载显示进度条与百分比，升级时桌面浮标显示进度环
- **GitHub 下载统一走 GH Proxy**：`gh-proxy.com` / `ghfast.top`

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


## 云端同步 / 手机版

云端服务是一个 Cloudflare Worker（KV 存储），地址 `https://score.pmco.dpdns.org`，提供登录注册、班级状态同步、加减分操作和记录删除。手机直接用浏览器打开该地址；电脑端在顶栏「登录」或菜单「手机网页版」进入。

- 第一次使用时，手机端注册「董子琪」，设置 6 位以上密码；这个密码同时作为管理员密码。
- 之后其他老师可注册为普通老师，登录同一账号即可同步。
- 手机端不播放语音；电脑端语音设置不受影响。
- 删除随机点名记录时必须再次输入管理员密码，服务端校验。

接口概览：`POST /api/register`、`POST /api/login`、`GET /api/state`、`POST /api/op`、`POST /api/roster`。`/api/op` 支持 `score`、`pick`、`shop`、`delete` 四种操作；`shop` 会在服务端校验余额并原子扣分、改名/换头像。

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

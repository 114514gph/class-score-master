# 班级积分大师 1.7.0

## 在线合成不再干等
- 在线语音的每一步请求都加了硬超时：上传参考音频 12s、提交合成 12s、读结果 20s、下载音频 15s。
- 超时或失败后 1 秒内自动切到本地模型（已下载任意一个即可），不再卡在「正在合成」。
- 新增设置项「在线连不上时用本地声线」，默认开启，可关闭。
- 自动选择顺序：优先泛尘，其次任意已下载的本地模型。

## 网络加速补 Hugging Face
- 加速项从 GitHub / Steam / Google 扩到 Hugging Face：`huggingface.co`、`hf.space`、
  在线语音所在的 `lj1995-gpt-sovits-proplus.hf.space`、`cdn-lfs.huggingface.co` 等。
- 开启后会走 AliDNS DoH 解析 + TLS 证书校验，把可用 IP 写进 hosts，减少连不上和超时。

## 说明
- 洛天依 / 重音テト / 初音未来 / 罗小黑仍旧是在线 GPT-SoVITS 声线（本地权重 2GB 起，装不下）；
  现在它们连不上时会自动用本地 VITS 声线接手，不会再出现长时间无响应。

---
changelogVersion: 1
plugin: "memoryshadow_mimo"
version: "1.1.1"
locale: zh-CN
---
# Changelog

## [1.1.1]

### Added

- 通过 Chat Completions、Responses 和 Messages 接入 MiMo V2.6 文本模型。
- 通过 Chat Completions 发起 MiMo 原生语音合成和识别请求，并返回原生响应。
- 通过 OpenAI Audio Speech 生成语音，通过 OpenAI Audio Transcriptions 转写 WAV 或 MP3 文件。
- 按渠道选择按量计费或 Token Plan，查看对应的账户余额或套餐额度。

### Migration

- 此前使用本地插件 `mimo` 的渠道，请安装 `memoryshadow_mimo`，重新绑定渠道并选择上游类型。

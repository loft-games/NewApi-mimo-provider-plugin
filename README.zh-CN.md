---
locale: zh-CN
---
# MiMo

一个渠道接入 MiMo 文本、语音合成、语音识别。

## 渠道配置

1. 在市场安装 MiMo 插件（`memoryshadow_mimo`），也可以在任务插件管理中上传 `plugin.js` 和同目录的 `icon.png`。
2. 创建「任务插件」渠道并绑定 MiMo。在插件设置中选择「按量计费」或「Token Plan」，填写对应的 MiMo API Key。按量计费使用 `sk-` 密钥，Token Plan 使用 `tp-` 或 `ttp-` 密钥。
3. 按下表填写 Base URL，启用需要的模型，并在 new-api 中配置模型价格。Base URL 末尾省略 `/v1` 和 `/anthropic`。

| 上游类型 | Base URL |
| --- | --- |
| 按量计费（默认地址） | `https://api.xiaomimimo.com` |
| Token Plan 中国 | `https://token-plan-cn.xiaomimimo.com` |
| Token Plan 新加坡 | `https://token-plan-sgp.xiaomimimo.com` |
| Token Plan 欧洲 | `https://token-plan-ams.xiaomimimo.com` |

渠道支持拉取上游模型列表。按量计费的余额查询显示扣除冻结后的可用金额，Token Plan 显示已用额度、总额度和重置时间。未选择上游类型时，`sk-` 密钥走按量余额查询，其余密钥走 Token Plan 查询。

如果渠道此前绑定了本地插件 `mimo`，安装后请将渠道改绑到 `memoryshadow_mimo`，并重新选择上游类型。

## 模型与接口

| 网关接口 | 模型和响应 |
| --- | --- |
| `POST /v1/chat/completions`、`POST /v1/responses`、`POST /v1/messages` | `mimo-v2.6-pro` 和 `mimo-v2.6-flash` 文本模型 |
| `POST /v1/chat/completions` | 三个 TTS 模型和 ASR 模型，保留 MiMo 原生 JSON 或 SSE 响应 |
| `POST /v1/audio/speech` | `mimo-v2.5-tts`、`mimo-v2.5-tts-voicedesign`、`mimo-v2.5-tts-voiceclone`，返回 MP3（默认）、WAV 或 PCM |
| `POST /v1/audio/transcriptions` | `mimo-v2.5-asr`，接收 multipart 的 WAV 或 MP3，返回 JSON 或纯文本 |

基础 TTS 使用 `alloy` 可选中 MiMo 默认音色，也接受 MiMo 预设音色。音色设计通过 `instructions` 描述音色。音色复刻通过 `ref_audio` 提供 WAV 或 MP3 的 Base64 Data URL。基础 TTS 支持 `stream_format: "sse"`，可输出 MP3 或 PCM。

转写接口用 multipart 的 `file` 字段上传音频，`language` 可选 `auto`（默认）、`zh` 或 `en`。转写音频和复刻样本在 Base64 编码后最多 10 MB。

## 计费

在 new-api 中配置各模型的价格。插件没有单独的用量价格表，实际扣费由网关根据以下用量计算。

| 用量 | 计量方式 |
| --- | --- |
| 输入和输出 Token | 文本和原生音频请求在上游提供用量时使用上游 Token 数。OpenAI 语音 SSE 和 JSON 转写在 MiMo 提供用量时上报输入和输出 Token 数。 |
| 二进制合成响应的输入文本和输出音频 Token | 网关估算输入文本 Token，并按音频时长折算输出音频 Token，无法读取时长时按文件大小估算。 |
| 纯文本转写的输入 Token | 网关按上传音频估算输入 Token，此响应格式的输出 Token 记为零。 |

## 请求示例

使用 new-api 令牌向网关发起请求。

```bash
curl "https://gateway.example.com/v1/audio/speech" \
  -H "Authorization: Bearer $NEW_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"mimo-v2.5-tts","input":"你好，这里是 MiMo。","voice":"alloy"}' \
  --output speech.mp3
```

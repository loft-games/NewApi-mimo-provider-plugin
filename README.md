---
locale: en
translations:
  zh-CN: README.zh-CN.md
---
# MiMo

Use one new-api channel for MiMo text, speech synthesis, and speech recognition.

## Channel setup

1. Install the MiMo plugin (`memoryshadow_mimo`) from the marketplace, or upload `plugin.js` and its companion `icon.png` in Task Plugins.
2. Create a **Task Plugin** channel and bind it to MiMo. In the plugin settings, select **Pay as you go** or **Token Plan** and enter the matching MiMo API key. Pay as you go uses an `sk-` key. Token Plan uses a `tp-` or `ttp-` key.
3. Enter the Base URL from the table, then enable the models you want to serve and configure their pricing in new-api. Omit the `/v1` and `/anthropic` suffixes.

| Upstream | Base URL |
| --- | --- |
| Pay as you go (default address) | `https://api.xiaomimimo.com` |
| Token Plan China | `https://token-plan-cn.xiaomimimo.com` |
| Token Plan Singapore | `https://token-plan-sgp.xiaomimimo.com` |
| Token Plan Europe | `https://token-plan-ams.xiaomimimo.com` |

The channel can fetch the upstream model list. Its balance view shows the available amount after frozen funds for pay as you go, or used credits, total credits, and the reset time for Token Plan. With no upstream type selected, an `sk-` key selects pay-as-you-go balance lookup and other keys select Token Plan lookup.

If your channel uses the earlier local plugin named `mimo`, bind it to `memoryshadow_mimo` after installation and reselect its upstream type.

## Models and endpoints

| Gateway endpoint | Models and response |
| --- | --- |
| `POST /v1/chat/completions`, `POST /v1/responses`, `POST /v1/messages` | `mimo-v2.6-pro` and `mimo-v2.6-flash` for text |
| `POST /v1/chat/completions` | The three TTS models and the ASR model with MiMo's native JSON or SSE response |
| `POST /v1/audio/speech` | `mimo-v2.5-tts`, `mimo-v2.5-tts-voicedesign`, `mimo-v2.5-tts-voiceclone`. Returns MP3 by default, WAV, or PCM |
| `POST /v1/audio/transcriptions` | `mimo-v2.5-asr`. Accepts a multipart WAV or MP3 upload and returns JSON or plain text |

For speech synthesis, `alloy` selects MiMo's default voice. You can also pass a MiMo preset voice to the base model. Voice design takes `instructions` describing the voice. Voice cloning takes a WAV or MP3 Base64 data URL in `ref_audio`. Only the base TTS model supports `stream_format: "sse"`, with MP3 or PCM output.

For transcription, use the multipart field `file` and set `language` to `auto` (default), `zh`, or `en`. An encoded transcription upload or voice sample can be at most 10 MB in Base64.

## Billing

Configure prices for each model in new-api. The plugin has no separate price table. The gateway applies its prices to these usage quantities.

| Usage | Quantity |
| --- | --- |
| Input and output tokens | Text and native audio requests use upstream token counts when supplied. OpenAI speech SSE and JSON transcription report MiMo's input and output token counts when supplied. |
| Input text and output audio tokens for a binary speech response | The gateway estimates input text tokens and derives output audio tokens from the audio duration, with a size based fallback. |
| Input tokens for a plain text transcription | The gateway estimates input tokens from the uploaded audio and records zero output tokens for this response format. |

## Example

Send this request to your gateway with a new-api token.

```bash
curl "https://gateway.example.com/v1/audio/speech" \
  -H "Authorization: Bearer $NEW_API_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"model":"mimo-v2.5-tts","input":"Hello from MiMo.","voice":"alloy"}' \
  --output speech.mp3
```

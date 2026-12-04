const speechPath = "/v1/audio/speech";
const transcriptionPath = "/v1/audio/transcriptions";
const accountBalancePath = "/v1/platform/balance";
const tokenPlanPath = "/v1/platform/token_plan";

const tts = "mimo-v2.5-tts";
const voiceDesign = "mimo-v2.5-tts-voicedesign";
const voiceClone = "mimo-v2.5-tts-voiceclone";
const asr = "mimo-v2.5-asr";
const speechModels = [tts, voiceDesign, voiceClone];
const maxAudioBase64Bytes = 10_000_000;
const contentTypes = { mp3: "audio/mpeg", wav: "audio/wav", pcm: "audio/pcm" };

export const meta = {
  apiVersion: 1,
  key: "memoryshadow_mimo",
  name: { en: "MiMo", zh: "MiMo" },
  description: {
    en: "MiMo text, speech synthesis, and speech recognition in one channel",
    zh: "一个渠道接入 MiMo 文本、语音合成、语音识别",
  },
  website: "https://mimo.mi.com/docs/",
  version: "1.1.1",
  author: { name: "MemoryShadow" },
  baseUrl: "https://api.xiaomimimo.com",
  models: [
    "mimo-v2.5-tts",
    "mimo-v2.5-tts-voicedesign",
    "mimo-v2.5-tts-voiceclone",
    "mimo-v2.5-asr",
    "mimo-v2.6-pro",
    "mimo-v2.6-flash",
  ],
  channelConfig: {
    type: "object",
    properties: {
      upstreamType: {
        type: "string",
        title: { en: "Upstream type", zh: "上游类型" },
        enum: ["pay_as_you_go", "token_plan"],
        enumTitles: [
          { en: "Pay as you go", zh: "按量计费" },
          { en: "Token Plan", zh: "Token Plan" },
        ],
        description: {
          en: "Select the type that matches the channel's Base URL and API key.",
          zh: "选择与渠道 Base URL 和 API Key 对应的类型。",
        },
      },
    },
  },
  relay: [
    { incoming_path: "/v1/chat/completions", upstream_path: "/v1/chat/completions", models: ["mimo-v2.5-asr"], pass_through_body_enabled: true },
    { incoming_path: "/v1/chat/completions", upstream_path: "/v1/chat/completions", models: ["re:^mimo-v2.5-tts"], pass_through_body_enabled: true },
    { incoming_path: "/v1/chat/completions", upstream_path: "/v1/chat/completions" },
    { incoming_path: "/v1/responses", upstream_path: "/v1/chat/completions", converter: "openai_responses_to_openai_chat_completions", models: ["mimo-v2.5-asr"] },
    { incoming_path: "/v1/responses", upstream_path: "/v1/chat/completions", converter: "openai_responses_to_openai_chat_completions", models: ["re:^mimo-v2.5-tts"] },
    { incoming_path: "/v1/responses", upstream_path: "/v1/responses" },
    { incoming_path: "/v1/messages", upstream_path: "/v1/chat/completions", converter: "anthropic_messages_to_openai_chat_completions", models: ["mimo-v2.5-asr"] },
    { incoming_path: "/v1/messages", upstream_path: "/v1/chat/completions", converter: "anthropic_messages_to_openai_chat_completions", models: ["re:^mimo-v2.5-tts"] },
    { incoming_path: "/v1/messages", upstream_path: "/anthropic/v1/messages" },
    { incoming_path: "/v1/models", upstream_path: "/v1/models" },
    { incoming_path: "/v1/dashboard/billing/credit_grants", upstream_path: "/v1/platform/token_plan" },
    { incoming_path: "/v1/audio/speech", upstream_path: "/v1/chat/completions", converter: "plugin", models: ["mimo-v2.5-tts", "mimo-v2.5-tts-voicedesign", "mimo-v2.5-tts-voiceclone"] },
    { incoming_path: "/v1/audio/transcriptions", upstream_path: "/v1/chat/completions", converter: "plugin", models: ["mimo-v2.5-asr"] },
  ],
};

function speechRequest(request) {
  const { body, model } = request;
  if (!speechModels.includes(model) || typeof body?.input !== "string" || !body.input.trim()) {
    throw new Error("Speech requires a MiMo TTS model and nonempty input");
  }
  if (Array.from(body.input).length > 4096) {
    throw new Error("Speech input must be at most 4096 characters");
  }
  if (body.speed !== undefined && body.speed !== 1) {
    throw new Error("MiMo Speech supports only the default speed");
  }
  const format = body.response_format ?? "mp3";
  if (!Object.prototype.hasOwnProperty.call(contentTypes, format)) {
    throw new Error("MiMo Speech response_format must be mp3, wav or pcm");
  }
  if (body.stream_format !== undefined && !["audio", "sse"].includes(body.stream_format)) {
    throw new Error("Speech stream_format must be audio or sse");
  }
  const stream = body.stream_format === "sse";
  if (stream && (model !== tts || format === "wav")) {
    throw new Error("MiMo Speech SSE requires the base TTS model and mp3 or pcm");
  }

  const instructions = body.instructions?.trim();
  const messages = [];
  if (instructions) {
    messages.push({ role: "user", content: instructions });
  }
  messages.push({ role: "assistant", content: body.input });
  const audio = { format: format === "pcm" ? "pcm16" : format };
  if (model === voiceDesign) {
    if (!instructions) {
      throw new Error("MiMo voice design requires instructions describing the voice");
    }
  } else if (model === voiceClone) {
    const sample = body.ref_audio;
    const match = typeof sample === "string" && /^data:audio\/(?:wav|mpeg|mp3);base64,/.exec(sample);
    const encodedSize = match ? sample.length - match[0].length : 0;
    if (!encodedSize || encodedSize > maxAudioBase64Bytes || encodedSize % 4 !== 0) {
      throw new Error("MiMo voice clone requires a WAV or MP3 ref_audio Data URL of at most 10 MB in Base64");
    }
    audio.voice = sample;
  } else {
    if (typeof body.voice !== "string" || !body.voice.trim()) {
      throw new Error("MiMo Speech requires a preset voice");
    }
    audio.voice = body.voice === "alloy" ? "mimo_default" : body.voice;
  }

  const upstream = { model, messages, audio, stream };
  if (stream) {
    upstream.stream_options = { include_usage: true };
  }
  return { body: upstream, stream, state: { format } };
}

function transcriptionRequest(request) {
  const { form, model } = request;
  if (!form || form.files.length !== 1 || form.files[0].field !== "file" || model !== asr) {
    throw new Error("MiMo Transcriptions requires one multipart file and the MiMo ASR model");
  }
  const { fields, files: [file] } = form;
  for (const name of Object.keys(fields)) {
    if (Array.isArray(fields[name])) {
      throw new Error("MiMo Transcriptions expects one value for " + name);
    }
  }
  const format = fields.response_format ?? "json";
  if (!["json", "text"].includes(format)) {
    throw new Error("MiMo Transcriptions response_format must be json or text");
  }
  if (fields.stream !== undefined && fields.stream !== "false") {
    throw new Error("MiMo Transcriptions supports non-streaming responses only");
  }
  for (const name of ["prompt", "timestamp_granularities", "timestamp_granularities[]", "include", "include[]", "chunking_strategy", "known_speaker_names", "known_speaker_names[]", "known_speaker_references", "known_speaker_references[]", "keywords", "keywords[]", "languages", "languages[]"]) {
    if (fields[name] !== undefined) {
      throw new Error("MiMo Transcriptions does not support " + name);
    }
  }
  if (fields.temperature !== undefined && Number(fields.temperature) !== 0) {
    throw new Error("MiMo Transcriptions supports only the default temperature");
  }
  const language = fields.language ?? "auto";
  if (!["auto", "zh", "en"].includes(language)) {
    throw new Error("MiMo Transcriptions language must be auto, zh or en");
  }
  const filename = file.filename.toLowerCase();
  const mime = (file.contentType ?? "").toLowerCase().split(";")[0].trim();
  let audioFormat;
  if (filename.endsWith(".wav")) {
    audioFormat = "wav";
  } else if (filename.endsWith(".mp3")) {
    audioFormat = "mp3";
  } else if (mime === "audio/wav" || mime === "audio/x-wav") {
    audioFormat = "wav";
  } else if (mime === "audio/mpeg" || mime === "audio/mp3") {
    audioFormat = "mp3";
  } else {
    throw new Error("MiMo Transcriptions expects a WAV or MP3 file");
  }
  if (file.size <= 0 || Math.ceil(file.size / 3) * 4 > maxAudioBase64Bytes) {
    throw new Error("MiMo Transcriptions audio must be nonempty and at most 10 MB in Base64");
  }

  // The host encodes the multipart file. An explicit format also supports
  // SDKs that send the part with a generic MIME type.
  return {
    body: {
      model,
      messages: [{
        role: "user",
        content: [{
          type: "input_audio",
          input_audio: {
            data: { $file: "file", encoding: "base64" },
            format: audioFormat,
          },
        }],
      }],
      asr_options: { language },
      stream: false,
    },
    stream: false,
    state: { format },
  };
}

export function convertRequest(ctx, request) {
  if (ctx.path === speechPath) {
    return speechRequest(request);
  }
  if (ctx.path === transcriptionPath) {
    return transcriptionRequest(request);
  }
  throw new Error("Unsupported MiMo conversion route");
}

function upstreamError(status, message) {
  return {
    error: {
      status,
      message,
      type: status >= 500 ? "server_error" : "invalid_request_error",
    },
  };
}

function boundedUsage(usage) {
  const values = [usage?.prompt_tokens, usage?.completion_tokens, usage?.total_tokens];
  if (!values.every(value => Number.isInteger(value) && value >= 0 && value <= 2_147_483_647) ||
      values[0] + values[1] !== values[2]) {
    return undefined;
  }
  return { input_tokens: values[0], output_tokens: values[1], total_tokens: values[2] };
}

export function convertResponse(ctx, response) {
  if (response.status < 200 || response.status >= 300) {
    return upstreamError(response.status >= 400 ? response.status : 502, "MiMo rejected the audio request");
  }
  let body;
  try {
    body = JSON.parse(response.body);
  } catch {
    return upstreamError(502, "MiMo returned an invalid audio response");
  }
  if (body?.error) {
    return upstreamError(502, "MiMo returned an audio error");
  }
  const message = body?.choices?.[0]?.message;
  if (ctx.path === speechPath) {
    const audio = message?.audio?.data;
    if (typeof audio !== "string" || !audio) {
      return upstreamError(502, "MiMo returned no speech audio");
    }
    return { bodyBase64: audio, contentType: contentTypes[ctx.state.format] };
  }
  if (typeof message?.content !== "string") {
    return upstreamError(502, "MiMo returned no transcription text");
  }
  if (ctx.state.format === "text") {
    return { body: message.content, contentType: "text/plain; charset=utf-8" };
  }
  // The native host reads token usage from the OpenAI JSON response.
  // MiMo seconds are a separate measure and are not converted to tokens here.
  const usage = boundedUsage(body.usage);
  if (usage) {
    const audioTokens = body.usage.prompt_tokens_details?.audio_tokens;
    if (Number.isInteger(audioTokens) && audioTokens >= 0 && audioTokens <= usage.input_tokens) {
      usage.input_token_details = { audio_tokens: audioTokens, text_tokens: usage.input_tokens - audioTokens };
    }
  }
  return { body: { text: message.content, ...(usage && { usage: { type: "tokens", ...usage } }) } };
}

export function convertStreamEvent(ctx, event) {
  const state = ctx.state ?? {};
  if (state.finished) {
    return {};
  }
  if (event.data === "[DONE]") {
    if (!state.audioSeen || !state.usage) {
      return upstreamError(502, "MiMo ended the speech stream without audio or usage");
    }
    return {
      events: [{ event: "speech.audio.done", data: { type: "speech.audio.done", usage: state.usage } }],
      state: { finished: true },
    };
  }
  if (event.done) {
    return upstreamError(502, "MiMo speech stream closed before its end marker");
  }
  let chunk;
  try {
    chunk = JSON.parse(event.data);
  } catch {
    return upstreamError(502, "MiMo returned an invalid speech event");
  }
  if (chunk?.error) {
    return upstreamError(502, "MiMo returned a speech stream error");
  }
  const audio = chunk?.choices?.[0]?.delta?.audio?.data;
  const usage = boundedUsage(chunk?.usage) ?? state.usage;
  if (typeof audio !== "string" || !audio) {
    return usage ? { state: { ...state, usage } } : {};
  }
  return {
    events: [{ event: "speech.audio.delta", data: { type: "speech.audio.delta", audio } }],
    state: { ...state, audioSeen: true, ...(usage && { usage }) },
  };
}

export function buildBalanceRequest(ctx) {
  // Channels saved before the dropdown was added have no explicit type.
  const type = ctx.config?.upstreamType ?? (ctx.apiKey.startsWith("sk-") ? "pay_as_you_go" : "token_plan");
  return {
    path: type === "pay_as_you_go" ? accountBalancePath : tokenPlanPath,
    headers: { Authorization: "Bearer " + ctx.apiKey },
    state: { type },
  };
}

function balanceInCents(value) {
  if (typeof value !== "string" || !/^-?\d+\.\d{2}$/.test(value)) {
    return NaN;
  }
  return Number(value.replace(".", ""));
}

function parseAccountBalance(body) {
  const entries = body?.balance_infos;
  const balance = Array.isArray(entries) && entries.length === 1 ? entries[0] : null;
  const total = balanceInCents(balance?.total_available);
  const frozen = balanceInCents(balance?.frozen_balance);
  const available = total - frozen;
  const currency = balance?.currency;
  if (body?.object !== "balance" || typeof body.is_available !== "boolean" ||
      typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency) ||
      !Number.isSafeInteger(total) || !Number.isSafeInteger(frozen) || frozen < 0 ||
      !Number.isSafeInteger(available) || body.is_available !== (available > 0)) {
    return { error: "MiMo pay-as-you-go balance response has invalid amount or currency fields" };
  }
  return { amount: available / 100, currency };
}

export function parseBalance(ctx, response) {
  const payAsYouGo = ctx.state?.type === "pay_as_you_go";
  if (response.status !== 200) {
    return {
      error: payAsYouGo
        ? "MiMo pay-as-you-go balance lookup failed. Check the upstream type, Base URL and API key"
        : "MiMo Token Plan quota lookup failed. Check the upstream type, Base URL and API key",
    };
  }
  let body;
  try {
    body = JSON.parse(response.body);
  } catch {
    return { error: "MiMo returned an invalid balance response" };
  }
  if (payAsYouGo) {
    return parseAccountBalance(body);
  }
  const used = body?.quota?.used_credits;
  const limit = body?.quota?.total_credits;
  const end = body?.period?.end_at;
  const resetAt = typeof end === "number" ? end : Math.floor(Date.parse(end) / 1000);
  if (body?.object !== "token_plan" || !Number.isFinite(used) || used < 0 ||
      !Number.isFinite(limit) || limit < 0 || !Number.isSafeInteger(resetAt) || resetAt <= 0) {
    return { error: "MiMo Token Plan quota response is missing credit or period fields" };
  }
  return { windows: [{ name: { en: "Token Plan", zh: "Token Plan 套餐" }, used, limit, unit: "credits", resetAt }] };
}

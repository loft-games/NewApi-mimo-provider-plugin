---
changelogVersion: 1
plugin: "memoryshadow_mimo"
version: "1.1.1"
locale: en
translations:
  zh-CN: CHANGELOG.zh-CN.md
---
# Changelog

## [1.1.1]

### Added

- Serve MiMo V2.6 text models through Chat Completions, Responses, and Messages.
- Send native MiMo speech synthesis and recognition requests through Chat Completions and receive native responses.
- Generate speech through OpenAI Audio Speech and transcribe uploaded WAV or MP3 files through OpenAI Audio Transcriptions.
- Choose pay as you go or Token Plan per channel and view the corresponding account balance or credit quota.

### Migration

- For channels using the earlier local plugin `mimo`, install `memoryshadow_mimo`, bind each channel to it, and reselect the upstream type.

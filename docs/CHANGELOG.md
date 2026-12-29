# Historical development notes

This document preserves notes from earlier prototype versions. The current supported runtime and deployment instructions are in the root README and DEPLOYMENT.md.

# PATIENCE — Tuna, your everyday AI learning friend

Telegram-first ConstructEd MVP. Voice notes, text, pictures, and mixed-language conversation in Thai, Mandarin Chinese, and American English. Tuna is explicitly disclosed as AI.

## Quick start

Requires Node.js 22+ (no npm dependencies), a dedicated Telegram bot, OpenAI key with chat/audio/image model access, and a Supabase project.

1. In Telegram, open @BotFather, use /newbot, and keep the token private.
2. In a dedicated Supabase project's SQL Editor, run `supabase/migrations/202612280001_patience.sql`. RLS and database permissions deny public/ordinary authenticated client access. Never put the service-role key in a client.
3. Copy `.env.example` to `.env` if it does not already exist. Fill the four required secrets; do not commit or upload that file.
4. Run:
   ```sh
   npm test
   npm run check
   npm start
   ```
5. Open the bot link printed by the process. Tap Start, consent, choose native and learning languages, and send a message, voice note, or photo.

Only run one polling process per bot. It can run locally for the demo or as one always-on container with env injected by the host. It refuses to remove an existing webhook. Telegram calls are voice notes, not live calling.

## Learner experience

- Code-switch freely, including halfway through a sentence.
- Voice note -> speech recognition -> adaptive dialogue -> text + optional synthesized voice note.
- Photo -> multimodal LLM -> vocabulary/contextual explanation. /show umbrella creates an educational illustration (explicit request; image calls cost money).
- Learner can practice corrected expression. On a failed attempt, try another teaching strategy, capped at one immediate retry.
- Independent challenge in a different context; don't show reference answer. /test requests a challenge.
- /progress reports independent attempts, guided practice, and concept evidence. These are heuristic indicators, not standardized proficiency scores.
- /voice toggles automatic voice replies; /listen and the lesson’s audio button play only the target-language example. /reading toggles approximate native-script pronunciation guides. Guides fade for the practiced concept after two independent AI-assessed passes and return on explicit request. Independent tests do not supply guide/audio hints. /gentle reduces interventions.
- /remind opts into/out of a daily practice message.
- /privacy explains processing; /delete deletes the server-side learner profile.

## Architecture

```
Telegram -> media extraction -> speech/vision -> learner state [Supabase]
                                 |
                            decision engine
                    choose action, schedule, strategy
                                 |
                            Foundation LLM
                                 |
                  evaluate, record, reply (text/audio)
```

The JS engine controls action sequencing, guided practice vs independent transfer, retry limits, spaced challenges, and evidence counters. An initial UCB-style strategy selector explores recast, explicit explanation, example, visual support, and roleplay, based on independent transfer outcomes attributed to the previous strategy. It is a prototype heuristic, not validated causal attribution or trained learning-style classifier. It relies on model judgments and does not infer stable "learning styles". Skills are stored as canonical concept labels and evidence counts. Baseline and repetition attempts are excluded from independent transfer metrics.

## Privacy and limitations

- Private chats only, opt-in before learning, consent required. Recent 16 history messages and bounded concept records are stored; raw photos/audio not persisted by this code. Telegram and AI provider retention are separate. Only practice transcripts/text are stored, not a voice score.
- Model-based assessment may be wrong, especially in code-switched speech. No validated pronunciation or acoustic scoring; no claim of detecting accents, learning disabilities, or cognitive traits. Teachers should review example answers and results before use in research.
- This is a single-instance hackathon prototype. Network failures after persisting state can lose a reply; crashing after delivery can cause replay in exceptional cases. A production release needs durable outbox, queue/transaction controls, abuse/rate limits, monitoring, consent appropriate to age, verified data retention/export/deletion, and independent evaluation.
- AI-generated images are available using /show; image calls require model access and incur cost. The assistant does not autonomously generate costly images. /progress is an in-chat MVP dashboard; no Telegram Mini App has been implemented.
- Local unit/integration tests use mocks; live APIs and actual learners have not been tested until credentials and migration are configured.
- Test mode uses LOCAL_STORE=true with file-based storage (not recommended for real learner data).

## Evaluation plan for ConstructEd

Recruit consenting adults with beginner/intermediate target language level. Randomize sequence or groups between fixed LLM conversation tutor and Patience using the same model, equal practice time, and matched learning objectives. Use parallel held-out questions and blinded human bilingual graders for baseline, immediate posttest and delayed posttest (e.g. 24–48 hours). Avoid teaching the answer to the actual posttest. Track independently correct novel responses, support needed, completion, user sentiment, and intervention count; report sample size, raw counts, paired differences, uncertainty, and failures. Bot /progress is a proxy to inspect during testing; it is not the independent study outcome. No measured learning-gain claim yet.

## Demo script

1. Scan Telegram QR or open bot link, opt in, select Thai -> American English.
2. Say or type "I went to university แล้วก็กินข้าวกับเพื่อน".
3. Ask Tuna how to say it, try again, deliberately make an error.
4. Show that practice is tracked separately; send a food photo and ask for its name.
5. Request /test when a concept is due. Answer a new situation without help; inspect /progress.
6. Repeat with a second learner or target language to demonstrate isolated state.

## V0.4 — adaptive multimodal learning

- Six ordered language pairs from Thai, US English and Mandarin; /settings switches pair without discarding that pair's saved learning state. Mandarin onboarding asks about Pinyin; /pinyin changes the answer. Mandarin examples show tone-marked Pinyin and, when unfamiliar, native-friendly pronunciation support; Thai learners get Thai approximations. Examples have a target-only AI voice playback button. Transliterated typing is useful guided practice, not proof of target-script writing or spoken accuracy.
- Text and voice accept mixed languages and natural requests for pictures or audio. A photo with an optional question/caption goes to the vision-capable tutor. User-requested images and useful visual lessons may produce illustrations, subject to provider access and a per-user cooldown.
- Learner preferences (e.g. “ฉันชอบเรียนด้วยรูปภาพ”) and aggregate modality/session activity are stored with each language pair. Strategy selection explores correction, explanation, examples, visuals, listening, and roleplay; novel independent transfer results update strategy outcomes. These are provisional associations, not causal educational evidence.
- Natural daily reminders: “สอนฉันทุกวันตอน 2 ทุ่ม”, “teach me every day at 7 pm”, “每天晚上八点提醒我学习”, or “สอนฉันทุกวันเวลานี้”. Confirm a supported timezone before setting a reminder; clarify ambiguous times. /remind toggles reminders and “หยุดเตือน” cancels. If a time zone is known and repeated separate sessions occur around one hour, Tuna can offer that time, but does not automatically schedule.
- Polling runtime scans due reminders approximately every minute. It sends a native-language practice invitation, resumes a pending question or prepares a novel review of a due concept. Local process must remain running; missed/failed deliveries are not guaranteed. Edge preview includes a secret-authenticated reminder tick handler but is not deployed and requires an external scheduler.

## V0.5 — lesson reference memory

Each visible example stores native-language meaning, target phrase, reading/Pinyin and Telegram message IDs (text and voice). Short contextual questions such as “แปลว่าไรอะ”, “what does that mean?”, and “什么意思” resolve to the most recent visible lesson or the exact replied-to message. Telegram message IDs prevent a queued question from referring to a lesson generated after the question was sent. Clarification stays in the current lesson without advancing or scoring the exercise; asking for help during an independent test pauses it. Older profiles without a meaning cache request an explanation of the exact saved phrase from the model. Every new example requires a separate native-language meaning; Thai instructions must remain readable for Thai beginners.

## V0.6 — executable natural-language scheduling

The command router recognizes instructions such as “นายสอนฉันวันนี้ 6 โมงเช้าได้ไหม ฉันจะตื่นมาเรียนจีน” before the teaching model is invoked, including while a practice task is pending. It distinguishes a one-time appointment from an explicitly daily reminder, and supports today/tomorrow/day-after-tomorrow, local clock times and short relative delays in supported zones. Explicit translation requests and ordinary statements are not scheduled. Unclear times or a missing timezone are clarified; past fixed-date times are rejected rather than silently scheduled for another day. The bot confirms only after persistence and /schedule shows the saved appointment. One active appointment per learner is supported; changes require explicit replacement confirmation. One-time appointments clear after their scheduled dispatch rather than recurring. The polling process must remain online (or the cloud reminder tick must be configured and deployed); delivery is not guaranteed while offline.

## V0.7 — adaptive recovery when comprehension breaks down

“ฉันไม่เข้าใจ”, “งงอ่ะ”, “I don’t understand”, “我不懂” and similar messages are control signals, not attempts or phrases to translate. A wrong guided response also triggers recovery when the visible lesson matches the exercise. The app selects a different representation for that lesson: chunked explanation, concrete example, image-based situation, audio, or roleplay. It records attempted formats per visible lesson, uses prior preferences and independent outcomes to guide choices, and does not simply regenerate the initial translation. After several attempts it asks which component is hard (meaning, reading/pronunciation, word order, picture or example); the learner can explicitly request a new method or pause. Incomplete/repetitive model output falls back to a diagnostic question. Self-reported confusion, guided errors and self-reported resolution are stored separately from independent evidence. They inform selection but do not count as mastery. Recovery pauses an independent test instead of scoring a request for help. No causal effectiveness claim is made without real learner validation.

## V0.8 — emoji-first visual vocabulary

40+ common concrete concepts have a multilingual lookup (Thai, English, Mandarin) and an emoji when there is a suitable one. Examples such as 🍚 rice / 米饭 / ข้าวสวย show the symbol inline and offer a Real photo button. On confusion about a concrete noun, the app tries a real photo before asking the model to redraw the meaning. The rice photo is bundled from Wikimedia Commons (CC0; Douglas Perkins). Other known nouns may use the Commons search API with only the app's pre-defined generic noun query: raw learner messages, user photos and history are not sent to Commons. Results are filtered for image type, relevant metadata, source host and reusable license; captions include attribution and license links. Exact image relevance is not guaranteed for remote results; a suitable image may not be available. Successful Telegram photo file IDs are cached in memory for reuse; the image generation API is reserved for requested illustrations or contextual scenes when appropriate, not ordinary emoji vocabulary. Images and emojis are not supplied as independent-test hints. Docker includes the bundled photo; the edge preview uses its verified public URL if the local file is absent.

## Network recovery (v0.8.1)

Run `npm run network` to test Telegram DNS and HTTPS without sending credentials. An ENOTFOUND/EAI_AGAIN error means the runtime could not resolve api.telegram.org; check the network or try another trusted connection. `npm start` now retries transient startup network failures with a capped exponential backoff (3–30 seconds). Ctrl+C cancels the retry. Invalid credentials or an existing webhook still stop startup rather than silently changing configuration. Only an initialized bot prints “Tuna online”.

## V0.8.2 — reliable visual vocabulary
Apple, banana, building and rice photos are bundled locally. Known photos are uploaded to Telegram as files; remote Wikimedia photos can retry by downloading and uploading the bytes. Expired Telegram file IDs are retried with fresh media. If no suitable real photo can be delivered, an explicitly requested picture or confusion repair can try a clearly labeled AI illustration; if that fails, the bot provides a generic Commons image-search link. Saying “จำเป็นภาพน่าจะดี” is also recognized as a visual-learning preference. See assets/photos/README.md for image credits.

## V0.9.0 — prepared media and travel learning
- 72 common concrete concepts (including travel vocabulary) use a controlled multilingual Commons query. The four bundled photos work offline. For other words, Wikimedia or an optional AI illustration must actually return image bytes before a button is rendered. Prepared bytes stay in a bounded in-memory cache (24 entries, 15-minute TTL); the bot never regenerates when a displayed button is clicked. An unavailable image leaves only the vocabulary emoji, with no error bubble for normal lessons. AI illustrations are labeled and generated only for visual lessons or explicit requests, with a two-minute per-user cooldown. No promise of real-photo coverage for every noun.
- Say “ฉันมีทริปจีน ไปเซี่ยงไฮ้ 5 วัน อยากฝึกสั่งอาหาร” or use /trip. Travel mode remembers country, recognized city, duration, topic priorities, and independently assessed scenario results. It switches to the destination's supported learning language while retaining previous language-pair progress. “เริ่มเรียน” begins a scenario; “วันแรกไปโรงแรม วันที่ 2 ไปดิสนีย์แลนด์” orders practice topics; “ต่อไป” advances; /trip off exits. Supported destinations: China, United States, Thailand (language pairs follow existing rules; city recognition is a small curated list). No travel bookings, location tracking or live travel information. The trip goal is stored with learning state; /delete removes it. Reminder timing is unchanged.

## V0.9.1 — conversational pacing and anti-loop guard
Guided practice accepts exact normalized repeats and communicatively equivalent answers, even when the model's form-level judgment differs. An ambiguous or contradictory speech transcript is not treated as a pronunciation error. On guided voice answers with an unclear or negative assessment, Tuna can re-transcribe once with the target language hint only (never the reference phrase); this can cause one extra transcription API call. A confident semantic mismatch can receive a brief example, not a forced repeat. Feedback shows the transcript where useful and distinguishes intelligibility from acoustic pronunciation, which this system does not measure.

Accepted or uncertain guided turns close the exercise, defer review, and do not award independent mastery. Recent completed concepts cannot be immediately reissued in ordinary conversation. Clear typed errors get at most one optional adapted retry, or zero when gentle mode is on, the concept has previous independent evidence, or the learner has skipped guided prompts twice. Explicit requests for further help still work. Say “ข้าม”, “ไปต่อ”, or “พูดถูกแล้ว” to leave a stuck exercise without mastery credit. Uncertain independent assessments defer review without a pass or failure.

## V0.9.2 — natural language setup
An explicit learning goal such as “Hi I want to learn Thai” is routed locally, even without AI API access, and retains the previous language-pair profile. If the requested language was previously the native language, the request's language is used for explanations when different. Translation requests and exact expected practice responses are not treated as switches. Run `npm run check` to verify actual structured English-to-Thai lesson generation, in addition to basic model access; API errors now expose safe status/connection codes (not credentials).

## V0.9.3 — resilient vocabulary lookup and structured response validation
Explicit common noun requests such as “How do I say Apple in Thai?” can use a built-in dictionary (24 terms for supported English/Thai and Thai/Mandarin directions) before remote AI. This is clearly labeled, renders the pronunciation guide and ready photo if available, and produces no independent mastery credit. General conversation, novel lessons, independent assessment, and voice/vision remain dependent on their respective AI services. Structured tutor outputs have a bounded retry on malformed or truncated JSON; validation failures are distinguishable from network/HTTP errors. Run `npm run check` for current API access and actual structured lesson generation.

## V0.9.4 — readable pronunciation and fresh-start language selection
English explanations require Latin-script pronunciation, not Thai or Chinese characters. Thai explanations use Thai approximations; Mandarin learners retain a separate Latin Pinyin field when learning Mandarin. Invalid guides trigger a bounded model repair or a reviewed exact-phrase fallback; if still unavailable the app omits the invalid guide and offers example audio. The guard validates script, not pronunciation accuracy.

/start, /fresh, or “fresh start” prompts for the preferred explanation language, then the learning language. Selecting the pair clears the visible lesson context/pending exercise, but keeps concept evidence, preferences, and trip goals. /settings changes language selection without intentionally clearing the previous conversation context. Telegram does not notify bots when users clear their chat history, so use /start after clearing chat.

## V0.9.5 — direct lesson contract
Direct teaching uses a compact content-only response schema, separate from independent assessment. The model must provide a target-language phrase and native-language meaning; the app derives identical practice answer, local practice prompt/label defaults, and non-scoring bookkeeping. A bounded repair includes the previous structured output, and a last recovery requests only the four actual language content fields. Invalid pronunciation remains omitted or replaced by a reviewed exact-phrase guide; missing meanings are never invented. `npm run check` now prints the public synthetic English-to-Thai lesson fields for live verification, not personal learner data or API credentials.

## V0.9.6 — learner-friendly progress
/progress now shows a short, localized list of covered topics and recent actual example phrases, merging common overlapping topics. It may suggest a topic with an unsuccessful independent assessment for review. It does not claim mastery or modify scores. /evidence retains the full independent transfer, guided attempts and adaptation evidence dashboard for evaluation.

# Tuna — an AI that teaches you to need AI less

**ConstructEd 2026 · A patient, adaptive language-learning friend in Telegram.**

[Try Tuna on Telegram](https://t.me/tunafriendbot) · [Watch the 3-minute demo](https://github.com/Nicesaktawat/tuna-ConstructEd/releases/tag/v1.0.0) · [How it works](#how-it-works) · [Run locally](#run-locally) · [Deployment](docs/DEPLOYMENT.md)

## The problem

Getting an answer from AI is not the same as learning to answer independently. Language learners need a safe place to practice, make mistakes, receive understandable explanations and eventually communicate without assistance. One-size-fits-all tutoring can repeat a method even when it is not working.

Tuna offers practice in an app learners already use. It responds to confusion by changing how it teaches and separates supported repetition from independent transfer.

## What it does

- **A friend in chat:** text, mixed-language messages, voice notes, photo questions and synthesized example audio.
- **Six language directions:** Thai, American English and Mandarin Chinese; explanations in the learner's chosen language, approximate readable pronunciation and optional Pinyin support.
- **Adaptive learning:** notices explicit confusion, accepts intelligible guided responses, tries alternative representations, and remembers per-language preferences and evidence.
- **Visual vocabulary:** emoji plus verified available photos, or an optional labeled AI illustration. It prepares media before showing a photo button.
- **Travel mode:** plans practical language scenarios around a trip to Thailand, China or the United States.
- **Scheduling:** natural-language one-time and daily learning reminders with explicit time-zone and replacement confirmation.
- **Independent challenges:** /test; /progress summarizes studied topics; /evidence exposes AI-assessed transfer separately from guided practice.

## How it works

```mermaid
flowchart TD
    A[Telegram text / voice / photo] --> R[Intent and context router]
    R --> E[Adaptive teaching engine]
    R --> M[Media and scheduling]
    E <--> S[(Supabase learner state)]
    E --> L[OpenAI language / speech / vision]
    L --> C[Feedback and scaffold]
    C --> T[Novel independent challenge]
    T --> V[AI-assessed evidence]
    V --> S
    M --> A
    C --> A
```

The JavaScript engine decides when to teach, clarify, repair, defer, or test; the model supplies teaching content and assessments. A bounded exploration heuristic uses per-concept evidence, explicit preferences, and method feedback to choose among explanations, recasts, examples, visuals, listening, and roleplay. Independent outcomes can affect later choices. Guided repetition, translation requests and ambiguous transcripts do not count as independent mastery. Pronunciation guidance is instructional, not measured acoustic accuracy.

## Demo

1. Open Tuna, tap Start, choose English explanations and Thai as the target.
2. Say or type “I'm completely new to Thai. I can't read the script.”
3. Ask how to introduce yourself; listen to the example and send a voice note.
4. Ask how to order an apple and show the real photo; send your own coffee photo.
5. Say “I'm traveling to Chiang Mai for five days.” Try ordering in a restaurant.
6. Ask to practice every day at 8 PM and confirm the time zone.
7. Try /test, /progress and /evidence.

The public demo is served by a Supabase Edge Function using Telegram webhook delivery and database Cron for reminders. The recorded demonstration shows actual prototype interactions; it is not a controlled learning-effectiveness study.

## Run locally

Requires Node.js 22+, Telegram BotFather token, OpenAI API key, and a dedicated Supabase project. No npm runtime dependencies.

1. Apply `supabase/migrations/202612280001_patience.sql` in the dedicated Supabase SQL Editor. Only the server service role is granted access to learner records.
2. Copy `.env.example` to `.env` and fill the four required values. **Never commit secrets.**
3. Run:

```bash
npm ci
npm test
npm run check
npm start
```

For local development, use a separate test bot token while the deployed webhook is active. Run only one worker per Telegram token. A webhook and polling worker cannot coexist. For Docker and always-on hosting, see [deployment instructions](docs/DEPLOYMENT.md).

## Evaluation and next steps

The prototype's automated tests exercise adaptive decisions, independent/guided separation, language setup, contextual clarification, scheduling, voice handling and prepared visuals. They do not measure learning gains.

For a real educational evaluation, recruit consenting adults, compare Tuna with a fixed conversational tutor using the same model and practice time, and assess novel held-out questions before, immediately after and 24–48 hours after learning. Use blinded bilingual human raters. Report independent correctness, support needed, completion, intervention count, sample size, uncertainty and failures. Separate self-reported improvement from assessed transfer. No causal claim is made from this prototype.

Next: properly consented pilot, validated human grading, durable delivery and retries, multilingual quality review, rate-limit/usage telemetry and scalable scheduling.

## Privacy and safety

Private Telegram chats only, consent before learning, and AI disclosure. The app persists bounded text history, learning state, preferences, optional trip goals and schedules in Supabase. Raw voice/photo uploads are not stored by this app; Telegram and AI provider retention are separate. /delete removes the app's learner record, not Telegram or provider records. Do not submit sensitive information. AI judgments, approximate pronunciations and speech transcripts can be wrong.

The webhook and worker are production-deployable **hackathon prototypes**, not a validated educational or enterprise-grade service. API cost controls are best-effort and in-memory (per serverless isolate); delivery, privacy compliance, and independent evaluation need further work before broad rollout.

[Deployment & security](docs/DEPLOYMENT.md) · [Detailed development history](docs/CHANGELOG.md) · [Image credits](assets/photos/README.md)

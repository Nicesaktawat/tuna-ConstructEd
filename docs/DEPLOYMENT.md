# Production deployment

Tuna supports a long-polling Node.js worker and a Supabase Edge Function webhook. It needs continuous outbound internet access to Telegram, OpenAI, Supabase and optionally Wikimedia. No publicly exposed HTTP endpoint is required; the optional HTTP endpoint is for readiness probes only.

## Required private configuration

| Variable | Purpose |
|---|---|
| TELEGRAM_BOT_TOKEN | Dedicated BotFather token |
| OPENAI_API_KEY | AI service key |
| SUPABASE_URL | Project API URL |
| SUPABASE_SERVICE_ROLE_KEY | Server-only Supabase secret/service-role key |
| LOCAL_STORE | false in production |
| NODE_ENV | production |

Check optional model and rate-limit settings in `.env.example`. Keep secrets in the host's private environment variables, not the repo, Docker image, logs or screenshots. Rotate exposed credentials before public distribution; revoke the old credentials after verifying the new ones. Set OpenAI project-level spend controls and monitor billing. Application rate limits are approximate, reset on restart and do not guarantee a spend cap.

## Always-on container

```bash
docker build -t tuna:latest .
docker run -d --name tuna --restart unless-stopped --env-file .env -e NODE_ENV=production -e PORT=8080 tuna:latest
```

The container runs as a non-root user. It checks Supabase and initializes Telegram before becoming ready. `GET /healthz` returns only a generic status; no profile data or secret values. The Docker health check polls the endpoint inside the container. Stop the local `npm start` worker before switching to the hosted one.

## Railway or another Docker host

Create a private background/worker service from this repository or upload the Docker build context. Select the root Dockerfile. Add the four secrets via the host's private variable UI, plus `NODE_ENV=production`, `LOCAL_STORE=false` and `PORT=8080`. Configure **one replica**, a restart-on-failure policy, and HTTP readiness path `/healthz` with a startup allowance of at least 120 seconds. Do not expose a public domain. Use the provider's service settings; the repository does not use Railway's deprecated legacy configuration format.

Inspect logs for `Tuna online`. Run `npm run check` locally with the same credentials, and perform a real Telegram smoke test: /start, a lesson, voice note, photo, test, progress and a reminder. Stop any legacy webhook/polling runtime before cutover; the worker deliberately refuses to remove webhooks automatically.

## Continuous integration

GitHub Actions runs offline regression tests and builds the Docker image without live credentials. A green CI run verifies mechanics, not API access or educational effectiveness.

## Operational limitations

One instance only: update processing and reminders need durable claims/outbox for multi-instance operation. Reminders depend on uptime; delivery failures are not guaranteed to replay. Rate limits are bounded in-memory best-effort controls, not a distributed quota. No production monitoring dashboard, formal security audit, legal-compliance certification or validated quality study is included. Configure provider budget limits, backups, incident monitoring and retention policies before broad availability.

## Supabase Edge deployment (v1.0.1)
The live submission uses the Edge Function, sharing the same source modules with the Node worker. Generate the bundle with `npm run build:edge`. Set `TELEGRAM_BOT_TOKEN`, `OPENAI_API_KEY`, `TUNA_WEBHOOK_SECRET` and a distinct `TUNA_CRON_SECRET` via private Supabase function secrets. Generate both authentication secrets independently. Supabase supplies its own server-side database credentials. Deploy `supabase functions deploy tuna --project-ref YOUR_PROJECT --no-verify-jwt --use-api`. JWT verification is disabled because Telegram uses its own secret-token header; the function rejects unauthenticated calls. The admin endpoint uses a separate secret. Call POST with `{"admin":"health"}` and the private `x-tuna-cron-secret` header before setting the Telegram webhook with its distinct secret token and max_connections=1. Do not drop pending updates or run polling simultaneously.

For schedules, enable Supabase Cron and pg_net, store the function URL and cron secret in Vault under `tuna_edge_url` and `tuna_cron_secret`, then run `supabase/schedule-reminders.sql`. The cron job only invokes the function when a reminder is due. Edge reminders send a practice invitation rather than generating an expensive AI challenge in the cron invocation.
Prepared pictures are delivered immediately in Edge mode, since in-memory photo caches might not survive between webhook requests. Rate limiting is per isolate, and occasional webhook retry/cron race, cold start, instance lifetime, and provider outages remain operational limitations. Monitor the Free plan's invocation quota and OpenAI usage. Use a separate bot for local tests.

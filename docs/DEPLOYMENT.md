# Production deployment

Tuna runs as a long-polling Node.js worker. It needs continuous outbound internet access to Telegram, OpenAI, Supabase and optionally Wikimedia. No publicly exposed HTTP endpoint is required; the optional HTTP endpoint is for readiness probes only.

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

The earlier Supabase Edge preview is not a supported deployment target for this release; only migrations and the Node worker are included in the public repository.

# Environment Variables

All environment variables are documented in `.env.example`. Copy it to `.env.local` (gitignored) for local values.

## Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `SADHANA_PASSCODE` | Non-localhost only | none | Auth passcode for remote access. Without it, non-localhost requests fail closed with HTTP `503`. |
| `SADHANA_TRUSTED_LOCAL_HOSTS` | Optional | none | Comma-separated extra local hostnames allowed without a passcode. |
| `SADHANA_DEMO_MODE` | Optional | `false` | Set `true` only for ephemeral public portfolio demos to bypass remote auth gate. |
| `SADHANA_DB_URL` | Optional | `file:.data/sadhana.db` | libSQL connection URL. For Turso: `libsql://your-db.turso.io`. |
| `SADHANA_DB_AUTH_TOKEN` | For remote Turso | none | Auth token for remote libSQL/Turso databases. |
| `SADHANA_CRON_SECRET` | For scheduled push | none | Authorizes `POST /api/cron/notify` via `x-cron-secret` or `Authorization: Bearer`. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | For push | none | VAPID public key for Web Push. |
| `VAPID_PRIVATE_KEY` | For push | none | VAPID private key (server-only). |
| `VAPID_SUBJECT` | For push | `mailto:sadhana@localhost` | VAPID subject (`mailto:` or URL). |
| `SADHANA_CONTACT_EMAIL` | Optional | none | Contact email sent in the Crossref polite-pool `User-Agent` header. |
| `YOUTUBE_API_KEY` | Optional | none | YouTube Data API key for live video search. |

## Security Rules

- Never use the `NEXT_PUBLIC_` prefix for secrets. Only `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is client-exposed because it is a public key.
- Never commit `.env.local`. It is gitignored.
- Fail-closed: if `SADHANA_PASSCODE` is unset and the request comes from a non-loopback host or forwarded IP, `proxy.ts` returns HTTP `503`. When set, unauthenticated HTML requests redirect to `/login` and API requests return HTTP `401`.

## Generating VAPID Keys

```bash
npm run keys:vapid
```

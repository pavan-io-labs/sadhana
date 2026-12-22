# Deployment

## Local Development (Default)

```bash
npm ci
npm run db:migrate
npm run dev
```

Open `http://localhost:3000`. Loopback traffic bypasses authentication automatically; all migrations apply lazily on first DB access as well.

## Recommended Cloud Hosting: Vercel + Turso (Free Tier)

Sadhana is a dynamic Next.js 16 App Router application with server-side API routes and SQLite/libSQL storage. Static hosts like GitHub Pages cannot run its API routes or database.

The lowest-friction, zero-cost HTTPS architecture uses:

- **App hosting:** Vercel Hobby (free, automatic HTTPS, GitHub CI/CD previews, global edge routing)
- **Database:** Turso Starter (free tier libSQL, already supported natively by `lib/db/index.ts`)
- **Scheduled push (optional):** External cron or Vercel Cron invoking `POST /api/cron/notify`

### Steps

1. Create a Turso database:
   ```bash
   turso db create sadhana
   turso db show sadhana --url
   turso db tokens create sadhana
   ```
2. Import `pavan-io-labs/sadhana` in Vercel (framework preset: Next.js, build command: `npm run build`).
3. Configure environment variables in Vercel Project Settings:
   - `SADHANA_DB_URL`: `libsql://sadhana-<org>.turso.io`
   - `SADHANA_DB_AUTH_TOKEN`: `<turso token>`
   - `SADHANA_PASSCODE`: strong random passcode
   - `SADHANA_CRON_SECRET`: strong random secret (if using scheduled push)
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (optional push)
   - `SADHANA_CONTACT_EMAIL` (optional Crossref polite pool)
4. Deploy. Migrations run automatically on the first server request, or explicitly via `npm run db:migrate` with the Turso env vars set.

## Alternative: Self-Hosted VPS / Fly.io / Railway

For a single-file SQLite database on a persistent volume:

1. Attach a persistent volume mounted at `.data/` (or set `SADHANA_DB_URL=file:/data/sadhana.db`).
2. Build and run with Node.js 22+:
   ```bash
   npm ci
   npm run db:migrate
   npm run build
   npm start
   ```
   Do not pass `--omit=dev` before `npm run build`, because TypeScript and Tailwind CSS v4 are build-time devDependencies.

## Scheduled Push Notifications

Configure a cron job every 1 to 5 minutes to call:

```bash
curl -fsS -X POST "https://your-domain.example/api/cron/notify" \
  -H "x-cron-secret: $SADHANA_CRON_SECRET"
```

Deliveries are deduplicated idempotently in `notification_log`.

## Reverse Proxy (nginx)

```nginx
server {
    listen 443 ssl;
    server_name sadhana.example.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## Security Checklist

- `SADHANA_PASSCODE` is set and strong (never empty on public hosts)
- `SADHANA_CRON_SECRET` is set if `/api/cron/notify` is enabled
- HTTPS is enforced (required for service worker and Web Push)
- `.env.local` is never committed or exposed
- Regular JSON backups downloaded from Settings (`/api/export`)
- `npm audit --omit=dev` reports `0 vulnerabilities`

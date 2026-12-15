# Deploying StudyAI

**Live deployment:** <https://yathish-ai.vercel.app> (project `yathish-ai`, team
`yathish3`, region Mumbai). The GitHub repo is connected to the project, so every
push to `main` deploys automatically.

Two things are deployed separately:

| Piece | Where | How |
|---|---|---|
| **Web app + API** | Vercel | this document |
| **Android APK** | your phone | `/download` page or the GitHub mirror |

## The APK download link

- From the running app: `http://localhost:3000/download` (or `<your-deployed-url>/download`)
- Direct file: `/Paraspara-Diksha.apk` (the web app serves it from `public/`)
- Always-available mirror:
  `https://raw.githubusercontent.com/yathish-082/-Paraspara-D-k-apk-web-app/main/Paraspara-Diksha-debug.apk`

Open the link on the phone, allow installs from the browser, install, then type the
server address once inside the app.

## Vercel

The name you asked for, `yathish ai.vercel.app`, is not a valid hostname (Vercel
names use lowercase letters, digits and hyphens). The closest valid choices are
`yathish-ai.vercel.app` or `yathishai.vercel.app` - the project name decides it.
This repo is configured for the project name **yathish-ai**.

### One-time sign-in (you must do this)

I cannot log in to your Vercel account. On this laptop run:

```powershell
vercel login
```

...or create a token at <https://vercel.com/account/tokens> and set
`$env:VERCEL_TOKEN` for the session. `vercel login` prints a device link you can
approve in the browser where you are already signed in.

### Deploy from the terminal

```powershell
vercel            # first run: links/creates the project (choose yathish-ai)
vercel --prod     # production deploy
```

### Deploy from GitHub (recommended)

In the Vercel dashboard: **Add New → Project → Import Git Repository**, pick
`yathish-082/-Paraspara-D-k-apk-web-app`, set the project name to `yathish-ai` and
deploy. After that every push to `main` (which the post-commit hook does
automatically) deploys a new version.

### Environment variables to set in Vercel

| Key | Value |
|---|---|
| `APP_SECRET` | 32+ random characters |
| `OWNER_EMAIL` | your owner email |
| `OWNER_PASSWORD` | a new password - do not keep the committed default |
| `OTP_DEV_MODE` | `true` for now (no SMS gateway) |
| `SESSION_DAYS` | `30` |
| `OPENAI_API_KEY` | optional |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | optional, sandbox |

Do **not** set `JAVA_ENGINE_URL` on Vercel - the Java service runs locally; the
TypeScript engines are the fallback.

## Database on Vercel: Turso

The production database is **Turso** (serverless SQLite), connected through the
Vercel Marketplace. `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set on the
Vercel project (Production); locally they live in `.env.turso` (gitignored).

- The app uses `node:sqlite` on `.data/studyai.db` locally and libSQL/Turso in
  production - same SQL, one async interface in `src/lib/db.ts`.
- Copy/sync the local database into Turso:

  ```powershell
  npm run db:push      # scripts/migrate-to-turso.mjs
  ```

- File uploads still land in `/tmp` on Vercel (ephemeral); extracted text and all
  study data live in Turso, so the app keeps working after a restart.
- If `TURSO_DATABASE_URL` is unset, the app simply uses the local SQLite file.

## Important: the database on Vercel (history)

Before Turso, StudyAI used a SQLite file. Vercel's serverless filesystem is
read-only except `/tmp`, and `/tmp` is ephemeral - it disappears when instances
recycle. That caused sessions to expire mid-use and data resets. Turso removes
that limitation; the old notes are kept here for context.

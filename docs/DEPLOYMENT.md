# Deployment

PaisaPilot deploys as three free-tier pieces:

| Piece | Host | Config in repo |
|---|---|---|
| Frontend (React SPA) | Vercel | `frontend/vercel.json` (SPA routing, caching, security headers) |
| Backend (Express API) | Render | `render.yaml` (Blueprint) |
| Database | MongoDB Atlas | — |

```mermaid
flowchart LR
    U[Browser] -->|HTTPS| V[Vercel<br/>static React build]
    U -->|HTTPS JSON, CORS allowlist| R[Render<br/>Express API]
    R --> A[(MongoDB Atlas)]
    R --> G[Gemini API]
```

The frontend is built with `VITE_API_URL` pointing at the API. The API only accepts browser requests from the origins in `CORS_ORIGINS`.

---

## 1. MongoDB Atlas: allow Render to connect

Render's free tier has no fixed outbound IP addresses, so Atlas must accept connections from anywhere:

Atlas → **Network Access** → **Add IP Address** → **Allow access from anywhere** (`0.0.0.0/0`).

Access is still protected by the database user's password. Use a long random one. On a paid Render plan, use its static outbound IPs instead.

## 2. Backend on Render

1. Sign in at [render.com](https://render.com) with GitHub.
2. **New → Blueprint** → select the `PaisaPilot` repo. Render reads `render.yaml`.
3. Fill in the values it asks for:

   | Variable | Value |
   |---|---|
   | `MONGO_URI` | Your Atlas connection string (the same as in `backend/.env`) |
   | `GEMINI_API_KEY` | A Gemini key. Prefer a fresh one created for production. |
   | `CORS_ORIGINS` | Enter `https://example.com` for now and fix it in step 4 |

   `JWT_SECRET` is generated automatically. `NODE_ENV=production` and `TZ=Asia/Kolkata` are preset.
4. Click **Apply**. When the deploy is live, open `https://<your-service>.onrender.com/api/health`. It should return `{"status":"ok",...}`.

> **Free tier note:** the service sleeps after about 15 minutes without traffic. The first request after that takes around 30–60 seconds while it wakes up. Open the API URL a minute before a demo.

## 3. Frontend on Vercel

1. Sign in at [vercel.com](https://vercel.com) with GitHub → **Add New → Project** → import `PaisaPilot`.
2. **Root Directory:** `frontend`. The framework (Vite) is detected automatically.
3. **Environment Variables:** `VITE_API_URL` = `https://<your-service>.onrender.com` (no trailing slash).
4. **Deploy.** Note the URL, e.g. `https://paisapilot.vercel.app`.

## 4. Connect them

Render → your service → **Environment** → set `CORS_ORIGINS` to the exact Vercel URL (e.g. `https://paisapilot.vercel.app`, no trailing slash) → **Save**. Render redeploys automatically.

Open the Vercel URL, register or log in, and you're live.

---

## After deploying

- **Auto-deploys:** every push to `main` redeploys both services. CI runs tests on the same push.
- **Changing `VITE_API_URL`:** it's baked into the build, so redeploy the frontend on Vercel after changing it.
- **Custom domain:** add it in Vercel, then add it to `CORS_ORIGINS` (comma-separated).
- **Backups:** Atlas M0 (free) has no automated backups. Export important data periodically with `mongodump`, or use a paid tier for continuous backups.
- **Logs:** Render → service → **Logs** (structured JSON from pino; secrets are redacted).

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Render deploy fails with `Invalid environment configuration` | A variable is missing; the log names it. |
| Render health check fails, logs show `Server selection timed out` | Atlas Network Access doesn't allow `0.0.0.0/0`. |
| Site loads but login says "Network Error" | `CORS_ORIGINS` doesn't exactly match the Vercel URL, or `VITE_API_URL` is wrong. Check the browser console. |
| Refreshing `/budgets` shows a 404 | `frontend/vercel.json` is missing, or the Root Directory isn't `frontend`. |
| First request takes about a minute | Free-tier cold start; expected. |
| AI Help says "not configured" | `GEMINI_API_KEY` isn't set on Render. |

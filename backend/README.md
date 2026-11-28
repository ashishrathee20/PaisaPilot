# Backend – database setup

The API uses MongoDB Atlas through Mongoose. The connection string is read from the
`MONGO_URI` environment variable in `backend/.env`. That file is git-ignored; `.env.example` shows the format.

## One-time Atlas setup

1. Sign in at https://cloud.mongodb.com and create a project and a cluster (the free M0 tier is fine).
2. **Database Access** → Add New Database User → password authentication, a strong password,
   role **Read and write to any database** (or limit it to the `trackexpense` database).
3. **Network Access** → Add IP Address → **Add Current IP Address**.
   `0.0.0.0/0` (allow from anywhere) works for quick testing but should not be left on.
4. Cluster → **Connect** → **Drivers** → copy the connection string.

## Configure the app

Open `backend/.env` and set:

```
MONGO_URI=mongodb+srv://<db_user>:<db_password>@<cluster-host>/trackexpense?retryWrites=true&w=majority
PORT=4000
JWT_SECRET=<at least 32 random characters>
CORS_ORIGINS=http://localhost:5173
```

Generate `JWT_SECRET` with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
See `.env.example` for all options. The server checks these at startup and exits with a clear message if one is missing.

- Replace `<db_password>` with the user's password. If it contains `@ : / ? # %`, URL-encode it.
- `trackexpense` before the `?` is the database name; Atlas creates it on the first write.

## Run

```
cd backend
npm install
npm run dev      # auto-restarts on changes (use `npm start` in production)
npm test         # runs the test suite against an in-memory database
```

You should see `DB connected` and then `Server started on http://localhost:4000`.
The server only starts listening after the database connects. It retries 5 times, then exits with an error.

To check reads and writes, register a user from the frontend (or `POST /api/user/register`)
and confirm the document appears in Atlas under **Browse Collections** → `trackexpense`.

## Troubleshooting

| Error | Fix |
|---|---|
| `Invalid environment configuration` | A required variable in `backend/.env` is missing or invalid; the message names it. |
| `bad auth : authentication failed` | Wrong user or password in the URI, or the password is not URL-encoded. |
| `Server selection timed out` / `ECONNREFUSED` | Your IP is not on the Atlas Network Access list. |
| `querySrv ENOTFOUND` | Wrong cluster host, or your network blocks DNS SRV lookups. |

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
```

- Replace `<db_password>` with the user's password. If it contains `@ : / ? # %`, URL-encode it.
- `trackexpense` before the `?` is the database name; Atlas creates it on the first write.

## Run

```
cd backend
npm install
npm start
```

You should see `DB connected` and then `Server Started on http://localhost:4000`.
The server only starts listening after the database connects. It retries 5 times, then exits with an error.

To check reads and writes, register a user from the frontend (or `POST /api/user/register`)
and confirm the document appears in Atlas under **Browse Collections** → `trackexpense`.

## Troubleshooting

| Error | Fix |
|---|---|
| `MONGO_URI is not set` | Fill in `backend/.env`. |
| `bad auth : authentication failed` | Wrong user or password in the URI, or the password is not URL-encoded. |
| `Server selection timed out` / `ECONNREFUSED` | Your IP is not on the Atlas Network Access list. |
| `querySrv ENOTFOUND` | Wrong cluster host, or your network blocks DNS SRV lookups. |

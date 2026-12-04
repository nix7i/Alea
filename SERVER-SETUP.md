# Putting Alea online (accounts) — free setup

You need three free accounts: **GitHub** (you have it), **Neon** (stores the accounts) and **Render** (runs the game + account server).
Everything below can be done from a phone browser. Nothing secret ever goes into the code; it goes into Render's settings.

## 1. Put the project on GitHub
Upload the whole `alea-project` folder to a repository (the `server/` folder included, but NOT `node_modules`; the `.gitignore` already skips it).

## 2. Make the database on Neon
1. Go to neon.tech, sign up (free), tap **Create project** (any name, any region close to you).
2. On the project page tap **Connect** and copy the **connection string**. It starts with `postgresql://` and ends with `?sslmode=require`.
   Keep it private. This is your `DATABASE_URL`.

(Supabase works too: Project Settings > Database > **Session pooler** connection string. Neon is simpler and does not pause the project when idle.)

## 3. Run it on Render
1. Go to render.com, sign up, tap **New > Web Service**, and pick your GitHub repo.
2. Fill in:
   - **Runtime:** Node
   - **Build command:** `cd server && npm install --omit=dev`
   - **Start command:** `node server/server.js`
   - **Instance type:** Free
3. Open **Environment** and add these variables:

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | the Neon connection string from step 2 |
| `JWT_SECRET` | a long random string (mash the keyboard for 40+ characters, or use a password generator) |
| `ADMIN_USER` | your owner username. It may break the normal rules (e.g. `Admin`, `x`, `The Boss`) |
| `ADMIN_PASS` | a very strong password (a long phrase is best) |

4. Tap **Create Web Service**. After a few minutes Render gives you an address like `https://alea-xxxx.onrender.com`. Open it: that is the game, and accounts work.

## 4. Using it
- Sign in with the admin account and a **Dev panel** button appears on the Player tab.
- To change the admin password later, change `ADMIN_PASS` in Render and redeploy. The account is refreshed on every start.
- The free Render plan sleeps after ~15 minutes without visitors, so the first load can take up to a minute. The game says so while it waits.
- If you host the game files somewhere else (like GitHub Pages), set `window.ALEA_API` in `js/config.js` to your Render address and add the game's address to `ALLOWED_ORIGINS` in Render.

## Testing on your own computer
```
cd server
npm install
npm test          # checks the account rules and login (uses a temporary in-memory database)
npm start         # then open http://localhost:3000
```

## How passwords are kept safe
Passwords are never stored. The server keeps only a bcrypt hash (a one-way scramble), the connection is HTTPS on Render, and login attempts are rate limited (8 tries per username per 10 minutes, 20 per visitor).
Login tokens last 30 days and live only on the player's device.

## Cloud saves and deleting accounts (v1.6)
- Your progress (coins, skins, chests, XP, achievements, tasks, stats, profile) is copied to your account every few seconds while you are signed in, and loaded when you sign in on another device.
- Signing out clears the progress from that device (it is safe in your account). Volume and display settings stay.
- If an account has a save AND the device has different progress, the game asks which to keep.
- **Delete account** (Player tab) asks for the password, then removes the account and its save. The owner account cannot be deleted from the game.
- No new Render settings are needed. The server creates its new `saves` table by itself on the next deploy.

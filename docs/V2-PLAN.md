# LineLess v2 A: any restaurant opens its own line (plan, lane ll1)

Spec: "checkpoint x lineage/docs/PLAN.md" section A. That file wins over this one.

## Data shapes

```ts
// What every screen uses (unchanged shape, so guest screens need no change).
type Restaurant = { slug; name; avgCheckPerPerson; menu: MenuItem[]; timeZone; tables: TableDef[] };

// What the store keeps for a restaurant made at /start (never sent to the browser).
type StoredRestaurant = Restaurant & {
  createdAt: string;               // ISO
  pins: Record<Role, string>;      // "scrypt$<salt hex>$<hash hex>" per role, never the PIN itself
};
```

- `demo` (White Crab) is NOT in the store. It stays the hard-coded object in `src/lib/restaurants.ts`,
  its PINs stay the env vars (HOST_PIN / STAFF_PIN / OWNER_PIN), and its floor still starts from the busy
  "Reset demo" layout. So the demo behaves exactly as before.
- New restaurants: all tables free, no guests, no sample week.

## Keys (Upstash Redis, or the in-memory store when no Redis env is set)

Prefix `NS` = `LINELESS_KEY_PREFIX` env if set, else the old rule (`tt`, or `tt-preview-<branch>` on a
Vercel preview). Tests set `LINELESS_KEY_PREFIX=tt-test` in vitest.config.ts and also blank the Redis env,
so a test can never touch live data.

| Key | Value | Written by |
|---|---|---|
| `NS:restaurant:<slug>` | StoredRestaurant JSON | /start (only if the key is empty), owner settings (compare-and-set) |
| `NS:party:<id>`, `NS:queue:<slug>`, `NS:tables:<slug>` | unchanged | unchanged |
| `NS:pinfail:<slug>:<ip>` | wrong-PIN counter, expires after 15 min | every PIN check that fails |
| `NS:created:<ip>` | new-restaurant counter, expires after 24 h | POST /api/restaurants |

## Rules

- Slug: made from the name (`blue-door-cafe`); if taken (or reserved, like `demo`, `start`), a short random
  ending is added (`blue-door-cafe-k7m2`). Created with "set only if empty", so two people can't get one slug.
- PINs: three different random 8-digit PINs (6 digits for restaurants opened before Dec 23, evening) (node crypto `randomInt`), each stored as scrypt(salt, PIN).
  Shown once on the /start done screen. A PIN is checked only against its own restaurant's hashes, so a PIN
  from restaurant 1 never opens restaurant 2 (tested on every PIN route).
- Wrong tries: 10 wrong PINs per restaurant per IP in 15 minutes, then 429 "Too many wrong PINs" until the
  window ends. Since Dec 24 they also add up for the whole restaurant. Each try is counted before the PIN check (a right PIN gives it back), so a burst of guesses
  can't slip past. The demo is NOT locked: its PINs are public, and judges share one Wi-Fi.
  A device that already used a right PIN gets a signed cookie (HMAC keyed by the restaurant's PIN hashes,
  30 days) and counts wrong tries on its own counter instead of the IP one, so a guest on the restaurant's
  Wi-Fi can't lock out its signed-in tablets, and a staff tablet still can't guess the owner PIN forever.
  New restaurants: 10 per IP per 24 hours, counted the same way.
- Sample tools ("Add sample guests", "Reset demo") and the sample week in insights: demo only. Other
  restaurants get 403 from those routes, the buttons are hidden, and insights says "Not enough data yet"
  until there are real finished parties.
- Owner settings: name, average spend per guest, tables, menu. A table with a seated party, or one held for a
  notified party, can't be removed. Demo settings are read-only (so the demo can't be broken).

## Routes

| Route | Who | What |
|---|---|---|
| `/` | anyone | first screen leads to /start; demo link second |
| `/start` | anyone | wizard: name + time zone → tables by seat size → menu (or skip) → done screen (links, PINs, "I saved these") |
| `/sign/<slug>` | anyone | one-page printable QR sign (print CSS) |
| `/settings/<slug>` | owner PIN | edit name, spend, tables, menu |
| `POST /api/restaurants` | anyone (rate-limited) | create; returns slug + PINs once |
| `GET/POST /api/r/<slug>/settings` | owner PIN | read / save settings (compare-and-set) |
| every `/api/r/<slug>/...` | unchanged roles | now loads the restaurant from the store and checks PINs per restaurant |

## How "demo" stays unchanged

`getRestaurant("demo")` returns the same object as before (no store read); demo PIN check = the old env
check; `initialTableStates` gives the demo floor only for `demo`; sample tools and the sample week stay on for
demo. The old tests (route-access, demo-proof, store) keep running against `demo`.

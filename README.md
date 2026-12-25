# Rahal (رحّال)

An Arabic-first daily geography game: connect two countries by naming the ones between them.
What we are building, and why, is in [PRD.md](PRD.md). Progress is tracked in
[issue #40](https://github.com/amaharek/rahal/issues/40).

## Start it

You need Docker. Nothing else.

```sh
make up
```

- Game: http://localhost:8088
- Emails it sends, such as sign-in links: http://localhost:8026

`make down` stops it and keeps the data. `make` on its own lists every command.

**On your phone:** in `.env`, set `RAHAL_BIND=0.0.0.0` and
`RAHAL_PUBLIC_URL=http://<your computer's address>:8088`, then run `make up` again.

## Work on it

You also need [uv](https://docs.astral.sh/uv/) and Node 24.

| Command | What it does |
|---|---|
| `make install` | Installs tools for local checks |
| `make dev` | Runs everything with hot reload |
| `make check` | Style, types and tests, side by side |
| `make e2e` | Browser tests against the running app |
| `make load` | Speed with 100,000 players and 200 live rooms |
| `make data` | Rebuilds the maps from their sources |
| `make migration name=add_x` | Writes a database migration from the models |

**Moderation:** `make reported` lists reported players, `make hide player=ID` and
`make show player=ID` hide them or bring them back. A player reported by five different accounts is
hidden until someone runs `make show`.

## How it fits together

```
browser ── Caddy :8088 ─┬─ /          web    Next.js
                        ├─ /api       api    FastAPI, with the rules in rahal_engine
                        └─ /auth/v1   auth   Supabase Auth
                                      db     Postgres
```

- **`backend/rahal_engine`** holds the rules of the game: paths, marks, limits, daily routes. It
  knows nothing about the web or the database, and every mode uses it.
- **`backend/app`** is the API. The server scores every guess. The browser never gets the answer
  before the game ends.
- **Live races** are ordinary games on one shared route. Guesses go through the API like any other
  and everything is saved in Postgres, so a dropped phone or a restarted server loses nothing. A
  WebSocket only tells players that something changed, and Postgres (`LISTEN`/`NOTIFY`) carries that
  news between API processes.
- **`frontend`** is the website. Words live in `messages/`, one file per language, and a missing
  translation fails the tests.
- **`data`** turns public map sources into map packs. Border decisions, names and switches are in
  [`overrides.yaml`](data/overrides.yaml). A new map is a new entry there, not new code.

Map data licences are listed in [data/LICENSES.md](data/LICENSES.md).

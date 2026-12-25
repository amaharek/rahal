# Rahal (رحّال)

An Arabic-first daily geography game: connect two countries by naming the ones between them.
Three questions a day about Arab and Muslim history come with it.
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

**In your phone's browser:** in `.env`, set `RAHAL_BIND=0.0.0.0` and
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

| `make android`, `make ios` | Builds a phone app and opens it |
| `make e2e-android` | Tests the Android app on the emulator |

**Daily content:** the borders, names and first 30 routes are in `data/overrides.yaml`, and the
questions are in `data/questions.yaml`. Run `make data` after changing them. The 30 routes start on
`RAHAL_FIRST_DAY`, so set it to the launch day.

**Moderation:** `make reported` lists reported players, `make hide player=ID` and
`make show player=ID` hide them or bring them back. A player reported by five different accounts is
hidden until someone runs `make show`.

## The phone apps

The iPhone and Android apps show the same screens as the website. The pages are packed inside the
app, so it opens without a connection, and [Capacitor](https://capacitorjs.com) adds what only an app
can do: daily notifications, the share menu, vibration, and links that open the app.

**Android.** You need Java 21 and Google's Android tools. On a Mac:

```sh
brew install openjdk@21 && brew install --cask android-commandlinetools
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=~/Library/Android/sdk
sdkmanager --sdk_root=$ANDROID_HOME "cmdline-tools;latest" platform-tools emulator \
  "platforms;android-37.0" "build-tools;37.0.0" "system-images;android-37.0;google_apis;arm64-v8a"
$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager create avd -n rahal -d pixel_7 \
  -k "system-images;android-37.0;google_apis;arm64-v8a"
```

Then `make up` and `make android`. It uses a phone connected by cable if there is one, and the
emulator if not.

**iPhone.** You need a Mac with Xcode 27 from the App Store, opened once so it can finish installing.
Then `make up` and `make ios`.

**Another server.** `make android SITE=https://rahal.example` builds an app that plays there. The
server is fixed when the app is built.

**Links that open the app.** `rahal://race/CODE` works at once. For ordinary `https://` links, set
these in `.env` on the server, so the phones can check that the app and the website belong together:

| Setting | What it is |
|---|---|
| `RAHAL_ANDROID_CERTS` | SHA-256 fingerprint of the certificate that signs the Android app |
| `RAHAL_APPLE_TEAM` | The team ID of the Apple developer account |
| `RAHAL_APP_ID` | The app's permanent name in the stores, `app.rahal.game` unless you change it |

The iPhone app also needs the "Associated Domains" capability for that address, set in Xcode.

**Not in the apps yet:** sign-in with Google or Apple. The apps sign in with a code sent by email.

## How it fits together

```
browser ─┬─ Caddy :8088 ─┬─ /          web    Next.js
apps ────┘               ├─ /api       api    FastAPI, with the rules in rahal_engine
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
- **`frontend`** is the website and the screens of both apps. Files called `*.web.*` are only for the
  website, and everything the apps ask of the phone goes through `src/lib/native.ts`. Words live in
  `messages/`, one file per language, and a missing translation fails the tests.
- **`mobile`** holds the Android and iPhone projects around those screens: icons, permissions and
  links. A website knows its player by a cookie. An app keeps a signed key on the phone instead.
- **`data`** turns public map sources into map packs. Border decisions, names and switches are in
  [`overrides.yaml`](data/overrides.yaml). A new map is a new entry there, not new code.

Map data licences are listed in [data/LICENSES.md](data/LICENSES.md).

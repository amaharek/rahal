# Rahal (رحّال) — MVP

**Owner:** Abdelrahman Maharek · **Status:** Draft · **Updated:** 2026-12-25

**Contents:** [Problem](#problem) · [Solution](#solution--the-mvp) · [Travle feature table](#travle-feature-table) · [Requirements](#requirements) · [Non-goals](#non-goals) · [Metrics](#success-metrics) · [Phases](#phases) · [Decisions](#decisions) · [Open questions](#open-questions) · [References](#references)

## TL;DR

Travle is a daily puzzle where you connect two countries by naming the ones between them. It comes in 28 languages, and none of them is Arabic.
Rahal is the same game built for Arabic first, in 8 languages, on the web and as iPhone and Android apps, with three things we did not find in Travle: live races between friends, rankings by country, and three daily questions about Arab and Muslim history.
We'll know it works if 40% of new players are still playing a week later ([M-1](#m-1)) and at least half of them play in Arabic ([M-2](#m-2)).

## Problem

Arabic speakers who like daily puzzles have to play geography in someone else's language. Travle offers [28 languages](https://travle.earth/), from Estonian to Chinese. It has no Arabic, and no other language written right to left, so Urdu and Persian speakers are left out too.

Language matters more here than in most games, because **the whole game is typing country names**. Picture a student in Cairo who knows exactly where قيرغيزستان is. In Travle she has to spell "Kyrgyzstan". When she wins, the result she shares with her family group is in English. (This is an illustration. We have not interviewed players yet; the [Phase 1](#phase-1) beta is how we find out.)

**How people cope today**

| Option | Where it falls short |
|---|---|
| Play Travle in a second language | Tests spelling as much as geography |
| Play [Travle: Country Border Puzzle](https://apps.apple.com/us/app/travle-country-border-puzzle/id6760892359), an iOS app from a different developer | 7 languages, no Arabic; one reviewer objects to paying a ticket for each round |
| Don't play | Most likely the biggest group, but we have no numbers |

**Why now**

- **The gap is open but the field is moving.** Travle has already added friend challenges. The iOS lookalike added friend codes, cups and a streak leaderboard within 2026.
- **The language work got cheap.** [Natural Earth](https://www.naturalearthdata.com/), a free public map dataset, already has country names in all 8 of our languages. They need review, not translation from zero.

## Insight

**Everyone gets the same puzzle each day, so every result can be compared.** Travle uses that to show you a percentile. We think national pride is a stronger pull: "Egypt beat Morocco today" is something people will send to a group chat.

Arabic is why someone tries Rahal. Friends and country are why they come back.

## Solution — the MVP

Travle's whole game and all its modes, in Arabic and 7 other languages, plus live races and country rankings. Most of Travle's regional maps, its classroom tools and paid features come [after the MVP](#phase-6).

| | Travle | iOS lookalike | Rahal MVP |
|---|---|---|---|
| Arabic, Urdu, Persian | No | No | **Yes** |
| Maps of Arab countries' regions | No | None listed | **Yes** |
| Challenge a friend by link | Yes | Yes | Yes |
| Compare with the world | "Top X%" chart | Leaderboards | Full ranking |
| Live race, same moment | Not found | None listed | **Yes** |
| Ranking by country | Not found | None listed | **Yes** |
| Daily questions on Arab and Muslim history | Not found | None listed | **Yes** |

*Checked 2026-12-24 from Travle's site and the app's store page. "Not found" means we looked and saw no sign of it.*

## Travle feature table

Every feature we found in Travle, and what we do with it. Phases are defined [below](#phases). The MVP is Phases 0–5c.

| Travle feature | In Rahal | Phase | Where |
|---|---|---|---|
| **Core game** | | | |
| New world route every day | Yes | 1 | [R-01](#r-01) |
| Win by connecting start and end, in any order | Yes | 1 | [R-02](#r-02) |
| Warnings for unknown, repeated or not-allowed guesses | Yes | 1 | [R-03](#r-03) |
| Five levels of guess feedback | Yes | 1 | [R-04](#r-04) |
| Guess limit based on route length | Yes | 1 | [R-05](#r-05) |
| Three hints: one outline, all outlines, initials | Yes | 1 | [R-06](#r-06) |
| Border rules for bridges, exclaves, islands, territories | Yes | 0 | [R-07](#r-07) |
| Country search box | Yes, better for Arabic | 1 | [R-08](#r-08) |
| Map of guesses, zoom, past-guess list | Yes | 1 | [R-09](#r-09) |
| Help page and FAQ | Yes | 1 | [R-10](#r-10) |
| **After the game** | | | |
| Result summary, missing countries, best route | Yes | 1 | [R-11](#r-11) |
| Share results | Yes | 1 | [R-12](#r-12) |
| Countdown and reminder for the next game | Yes | 1 | [R-13](#r-13) |
| Send this route to a friend | Yes | 1 | [R-14](#r-14) |
| **Stats and accounts** | | | |
| Played, win %, streaks, guess distribution | Yes | 2 | [R-15](#r-15) |
| Perfect rate, no-hint rate, hints used, last 10 games | Yes | 2 | [R-15](#r-15) |
| Share your stats | Yes | 2 | [R-15](#r-15) |
| Today's world chart and "Top X%" | Yes | 2 | [R-16](#r-16) |
| Account by email, Google or Apple; stats saved online | Yes | 2 | [R-17](#r-17) |
| Account by X | Later | 6 | [Phase 6](#phase-6) |
| Move stats to a new device with a code | Yes | 2 | [R-17](#r-17) |
| **Modes** | | | |
| Practice with settings | Yes | 3 | [R-18](#r-18) |
| Archive of past dailies, random past game | Yes, free | 3 | [R-19](#r-19) |
| Weekly Challenge with a special rule | Yes | 3 | [R-20](#r-20) |
| Trivia bonus round: flags, languages, anthems, population | Yes | 3 | [R-21](#r-21) |
| Common Ground bonus round | Yes | 3 | [R-22](#r-22) |
| **Maps** | | | |
| Map picker with groups, search and pins | Yes | 3 | [R-23](#r-23) |
| 27 country and region maps, 49 US state maps, London, Paris | Later; Arab maps come first | 6 | [R-24](#r-24) |
| Coast map, world of 1880 | Later | 6 | [Phase 6](#phase-6) |
| Middle-earth map | No | — | [D-12](#d-12) |
| **Settings** | | | |
| Hard mode, hide map | Yes | 2 | [R-25](#r-25) |
| Light, dark, high contrast, map projection | Yes | 2 | [R-26](#r-26) |
| 28 languages | 8, including 3 Travle lacks | 1–2 | [R-27](#r-27) |
| Privacy and cookie choices | Yes | 1 | [R-40](#r-40) |
| **Friends** | | | |
| Challenge Friends: link, nickname and flag, leaderboard | Yes | 4 | [R-35](#r-35) |
| **Other** | | | |
| Install to home screen | Yes, and as real apps | 1, 5b | [R-40](#r-40), [R-41](#r-41) |
| Send feedback | Yes | 1 | [R-40](#r-40) |
| Classroom: teacher access, QR and Google Classroom sharing | Later | 6 | [Phase 6](#phase-6) |
| Ads, paid ad-free membership, gifts, donations | Later | 6 | [Q-3](#q-3) |
| Links to the publisher's other games | No, we have none | — | — |

## Requirements

### Core game

<a id="r-01"></a>
**R-01 · Everyone in the world gets the same new route each day** · *Phase 1*
The shortest answer has at least 3 countries. No two routes in the same week share a start, an end, or a country on a shortest answer. Lengths vary from day to day. The day changes at the time set in [D-08](#d-08).

<a id="r-02"></a>
**R-02 · You win by connecting the start to the end** · *Phase 1*
The game is won the moment the guessed countries form an unbroken land path between the two, whatever order they were guessed in. If two shortest answers exist, both are equally right.

<a id="r-03"></a>
**R-03 · A mistyped or invalid guess never costs a turn** · *Phase 1*
The game refuses unknown names, repeats, the start country, the end country, and any country the route says to avoid. Each refusal says why.

<a id="r-04"></a>
**R-04 · Every guess tells you how good it was** · *Phase 1*
"Remaining" means the fewest extra countries still needed to win, counting everything guessed so far.

| Mark | Meaning | Rule |
|---|---|---|
| ✅ | On track | Remaining drops, and the country connects to the start through your guesses |
| 🟩 | Right, not joined yet | Remaining drops, but it doesn't connect to the start yet |
| 🟧 | Close | Remaining doesn't drop. The way from the start to this country, plus the way on to the end, is at most 1 guess longer than the best path |
| 🟥 | Detour | It is longer than that |
| ⬛ | Different landmass | No land path reaches it |

The two ways are counted separately, as Travle does, so a country both ways pass through counts twice. This matches the example in Travle's help and the 16 marks we saw there, all from one route.

Marks depend on earlier guesses. Example, Spain to Austria: Germany first is 🟩. Italy after that is 🟧, because Germany already got you closer. ⬛ is about land, not continents: many good routes cross from Africa to Asia to Europe.

<a id="r-05"></a>
**R-05 · You get a fair number of guesses** · *Phase 1*

| Countries in the shortest answer | 3 | 4–6 | 7–9 | 10–12 | 13+ |
|---|---|---|---|---|---|
| Extra guesses allowed | 4 | 5 | 6 | 7 | 8 |

A 6-country answer gives 11 guesses. The counter shows guesses used and the total.

<a id="r-06"></a>
**R-06 · Stuck players can use three hints** · *Phase 1*
They unlock one after another, in this order: the outline of a country on the way, the outlines of all remaining countries, the initials of the remaining countries. Hints don't use up guesses, but they show in the shared result and lower ranking points ([R-30](#r-30)).

<a id="r-07"></a>
**R-07 · Borders follow one published set of rules** · *Phase 0*

| Rule | Examples |
|---|---|
| Bridges, tunnels and causeways count, once built | UK–France, Denmark–Sweden, **Saudi Arabia–Bahrain**, Malaysia–Singapore |
| Touching at a point counts | — |
| Separate pieces of a country are not joined to each other | No Spain–Morocco through Ceuta. Russia's Kaliningrad gives no path from Russia to Poland |
| Palestine is one country, from the sea to the river, and the Golan is Syrian ([D-15](#d-15)) | Palestine borders Egypt, Jordan, Lebanon and Syria |
| Island links are allowed in three named cases | Ireland–UK, Indonesia–Malaysia, Greenland–Canada |
| Far-away territories are their own entry | French Guiana is separate from France |
| Planned bridges don't count | Egypt–Saudi Arabia |

How Western Sahara appears is open: [Q-1](#q-1). The help page ([R-10](#r-10)) shows these rules.

<a id="r-08"></a>
**R-08 · You find a country the way you'd naturally type it** · *Phase 1*
Search works in the player's language and in English at the same time. It ignores differences that don't change the name:

- Arabic: أ إ آ ا; ة ه; ى ي; vowel marks; a missing or extra "ال"
- Persian and Urdu: ی and ي, ک and ك, typed on any keyboard
- Turkish: İ, I, ı and i
- Accents in Spanish and French
- Prefixes such as محافظة, ولاية and منطقة on regional maps
- Common other names, such as أمريكا for الولايات المتحدة

<a id="r-09"></a>
**R-09 · The map shows your progress** · *Phase 1*
Every guess appears at once in its real place, whatever the order, named and in the colour of its mark. The map moves so that all guesses stay in view. Countries joined to the start get a dark border. On a phone, the map and the guess box stay on screen together while the keyboard is open. Past guesses are listed with their marks. Winning draws the route from start to end and stamps it. Players can zoom and move the map. It never flips for right-to-left languages.

<a id="r-10"></a>
**R-10 · A new player understands the game in under a minute** · *Phase 1*
The first screen has one line of help above the guess box, and asks nothing else until a game is finished. The first 30 daily routes are picked by hand: familiar countries, 3 to 5 between start and end. Help covers the goal, the marks, the hints and the border rules, using one worked example with countries the player is likely to know.

### After the game

<a id="r-11"></a>
**R-11 · The result teaches you something** · *Phase 1*
Win or lose, the player sees their guess count, the shortest answer, that answer drawn on the map, and the countries they missed. Results are named the same way everywhere:

- **Perfect** — a shortest answer, guessed in order from start to end
- **+0** — a shortest answer, out of order
- **+1, +2 …** — that many extra guesses
- **Failed** — ran out of guesses, shown with how many countries were still missing

<a id="r-12"></a>
**R-12 · Results share cleanly into a group chat** · *Phase 1*
One tap copies or shares the game number, the marks, the result, hints used, hard mode if on, and a link. It names no countries, so it spoils nothing. It is in the player's language and reads correctly right to left in WhatsApp, Telegram and iMessage.

<a id="r-13"></a>
**R-13 · Players are reminded to come back** · *Phase 1*
After a game, a countdown shows when the next route opens. Players can set a reminder: a notification in the apps, a calendar entry on the website.

<a id="r-14"></a>
**R-14 · Any route can be sent to a friend** · *Phase 1*
A link opens the same start and end for the friend, in the friend's language.

### Stats and accounts

<a id="r-15"></a>
**R-15 · Players can see how they're improving** · *Phase 2*
Games played, win %, current and longest streak, results by type ([R-11](#r-11)) with and without hints, perfect rate, no-hint rate, total hints used, and win rate over the last 10 games. Stats are kept for each map separately and can be shared as text. Practice and archive games never change daily stats or streaks.

<a id="r-16"></a>
**R-16 · Players see how the world did today** · *Phase 2*
After the daily game, a chart shows everyone's results and the player's own place, such as "Top 12%".

<a id="r-17"></a>
**R-17 · Stats are never lost** · *Phase 2*
Sign in with email link, Google or Apple, and stats follow the player to any device. Guests can move stats with a code; they are warned before it replaces anything. Signing in for the first time keeps the guest's stats.

### More ways to play

<a id="r-18"></a>
**R-18 · Unlimited practice, set up how you like** · *Phase 3*
Random or chosen start and end; one continent only; up to two countries to avoid; extra guesses set to default, none or unlimited; hard mode; any available map. If no route fits the settings, the game says so.

<a id="r-19"></a>
**R-19 · Every past daily can be played, free** · *Phase 3*
A calendar shows which days were played and how they went, with a "random past game" button. See [D-11](#d-11).

<a id="r-20"></a>
**R-20 · A harder route every Monday** · *Phase 3*
Each Weekly Challenge adds one rule, such as "without going through Turkey", "along the coast" or "only along the border of China". Its stats are separate from the daily.

<a id="r-21"></a>
**R-21 · Bonus round: match the facts** · *Phase 3*
After the daily, players match the route's countries to flags, languages, national anthems or populations. Each try shows how many are right, not which ones.

<a id="r-22"></a>
**R-22 · Bonus round: Common Ground** · *Phase 3*
The start and end countries share two facts. Players find other countries that share both. They can give up and see the answers. On days with no good pair of facts, the round is hidden.

<a id="r-23"></a>
**R-23 · Players can find and pin maps** · *Phase 3*
Maps are grouped, searchable and can be pinned to the top. Each map has its own daily route, archive and stats. Adding a map means adding data, not code.

<a id="r-24"></a>
**R-24 · Arab countries get their own maps** · *Phase 3*
A map ships only when its regions match the country's current official list ([D-10](#d-10)).

| Map | Regions in the free data | Official now | Ready? |
|---|---|---|---|
| Egypt | 27 | 27 | Yes |
| Saudi Arabia | 13 | 13 | Yes |
| Iraq | 18 | [19](https://www.thenationalnews.com/news/mena/2025/04/14/iraq-declares-halabja-scene-of-saddams-gas-attack-on-kurds-as-19th-province) | Yes, Halabja added |
| Tunisia | 23 | [24](https://en.wikipedia.org/wiki/Governorates_of_Tunisia) | Yes, Ariana added |
| Morocco | 16 | [12](https://en.wikipedia.org/wiki/Regions_of_Morocco) | Built, switched off until [Q-1](#q-1) is decided |
| Algeria | 48 | [69](https://www.algerie360.com/organisation-territoriale-lalgerie-passe-officiellement-a-69-wilayas/) | After the MVP ([D-16](#d-16)) |

### Settings

<a id="r-25"></a>
**R-25 · Players can make it harder** · *Phase 2*
Hard mode hides country names on the map. Another setting hides the map. Only one can be on at a time. A change to hard mode starts with the next game, so nobody switches halfway through.

<a id="r-26"></a>
**R-26 · Players can make it easier to see** · *Phase 2*
Light, dark and high contrast, plus two map projections: one with less distortion (default) and standard Mercator (faster).

### Languages

<a id="r-27"></a>
**R-27 · The whole game works in 8 languages** · *Phase 1: Arabic, English · Phase 2: the rest*

| Right to left | Left to right |
|---|---|
| Arabic (default), Urdu, Persian | English, Spanish, Turkish, French, Indonesian |

"Whole game" means screens, country and region names, help, errors, shared text and emails. A missing translation blocks release of that language.

<a id="r-28"></a>
**R-28 · Right-to-left feels native, not mirrored** · *Phase 1*
Layout, keyboard movement and progress run right to left. Mixed text, such as an Arabic sentence with "+2" or an English nickname, keeps its correct order. Urdu uses a Nastaliq-style font.

<a id="r-29"></a>
**R-29 · Names, initials and digits follow local habits** · *Phase 1*

- The initials hint skips "ال". Otherwise الأردن, السعودية and الجزائر would all start with the same letter and the hint would be useless.
- Arabic players can choose ٤٢ or 42, since usage differs between the Gulf and the Maghreb.
- Every country and region name is checked by a native speaker before release ([Q-2](#q-2)).

### Leaderboards

<a id="r-30"></a>
**R-30 · Every ranked result earns points** · *Phase 4*
Perfect is 100, +0 is 90, and each extra guess takes off 10 more. Each hint takes off 5. A win is worth at least 5; a fail is 0. Equal points are ordered by solving time. The order of what matters is settled in [D-09](#d-09); the numbers are starting values to tune in Phase 4.

<a id="r-31"></a>
**R-31 · Global ranking** · *Phase 4*
Today, this week and all time. Players always see their own place, even at number 48,201, along with the people just above and below.

<a id="r-32"></a>
**R-32 · Ranking inside my country** · *Phase 4*
The same views, limited to players who represent the same country. Players choose the country they represent when they join, and can change it once every 30 days. Past results stay with the country they were earned for.

<a id="r-33"></a>
**R-33 · Country against country** · *Phase 4*
A daily and weekly table of countries, ranked by average points per ranked player. A country needs at least 20 ranked players that day to appear, so large countries don't win on size and one strong player can't carry a small one. Results can be shared.

<a id="r-34"></a>
**R-34 · Rankings are fair and safe to read** · *Phase 4*
One ranked try per account per day. The server checks every guess ([D-07](#d-07)). Nicknames are filtered for abuse in all 8 languages, and any player can be reported and hidden.

### Multiplayer

<a id="r-35"></a>
**R-35 · Challenge friends with a link** · *Phase 4*
Anyone can turn a practice route, with its settings, into a link. Friends play whenever they like, with just a nickname and a flag, no account. The challenge has its own leaderboard, which marks who used hints.

<a id="r-36"></a>
**R-36 · Race friends live** · *Phase 5*

- A player opens a private room and shares a link or a short code. Rooms hold 2–8 players.
- The host picks the map and settings. A countdown starts everyone on the same route at the same moment.
- Players see each other's **marks** as they happen, never the country names.
- First to connect wins. Others can finish until time runs out (5 minutes to start with).
- The end screen shows everyone's route and offers a rematch.
- Guests can join. Live games don't count toward daily stats or rankings.

<a id="r-37"></a>
**R-37 · A bad connection doesn't ruin a race** · *Phase 5*
A player who drops can return within 60 seconds with their guesses intact. If the host leaves, the room carries on. The server decides who won, by the time guesses reach it.

### Quality

<a id="r-38"></a>
**R-38 · Fast on an ordinary phone** · *Every phase*
Playable within 2 seconds on a mid-range Android phone on 4G. Search suggestions appear within 100 ms.

<a id="r-39"></a>
**R-39 · Everyone can play** · *Every phase*
Works with keyboard only and with a screen reader in Arabic and English. Marks differ by symbol or label, not only by colour. Meets WCAG 2.2 level AA, the common web accessibility standard.

<a id="r-40"></a>
**R-40 · The basics people expect** · *Phase 1*
Install to the home screen. A feedback form in every language. A privacy page and a real choice about tracking before any starts.

<a id="r-41"></a>
**R-41 · Rahal is on the phone, not only in the browser** · *Phase 5b*
An iPhone app and an Android app with every MVP feature, in all 8 languages. They add what a website can't do well: a daily notification, the phone's share menu, vibration on a guess, and links that open the app. Players in the app, on the website and in both play the same routes, race each other and share one set of stats when signed in. Without a connection the app still opens and says what is wrong.

<a id="r-42"></a>
**R-42 · Three questions a day about our cities and history** · *Phase 5c*
Such as: which city was Salah al-Din born in? Everyone in the same age group gets the same three. They cover Arab and Muslim history and geography from the dawn of Islam to today. There is no timer.

- Before the first question we ask for an age group, never a birth date: under 12, 12 to 17, or 18 and older. It is asked once and can be changed in the settings. Once a day's questions are begun they stay, so a new age gives no new tries.
- Under 12: two easy ones and a medium one, without killing, slavery and the like. 12 to 17: one easy, two medium. 18 and older: easy, medium, then harder.
- Four cities to choose from and two tries. A wrong city is pinned on the map, with the distance and direction to the right one.
- Some ask about old and new names, both ways: which city used to be called Yathrib, and what was Istanbul called before? A wrong old name says which city it belongs to.
- After each question the map shows the city, its country today, one fact, and a short "Know more" to learn from. Both can be read again in the day's summary. Every question has a "report a mistake" link.
- ✅ first try, 🟧 second try, 🟥 missed. The line can be shared and joins the daily result ([R-12](#r-12)). There are no points and no effect on streaks or rankings.
- As with routes, the answer never reaches the player's device before the question is over ([D-07](#d-07)).

The questions are in `data/questions.yaml`: 115 of them, 24 about old names. That is enough for 37 days for adults, 25 for teenagers and 17 for children before one comes back. Each names its source. **None has been checked by a historian yet** ([Q-6](#q-6)).

## Non-goals

- **Payments, ads and memberships.** See [D-11](#d-11) and [Q-3](#q-3).
- **Playing without a connection.** The server checks every guess ([D-07](#d-07)).
- **Racing strangers.** Private rooms come first ([D-06](#d-06)).
- **Achievements, endless quizzes or an admin tool for questions.** Questions are three a day, kept in one file. See [D-05](#d-05).
- **Chat.** Rooms show marks only, so there is nothing to moderate but nicknames.

## Success metrics

Targets for M-1 and M-3 come from the [January 2026 PRD](https://github.com/amaharek/rahal/blob/main/PRD-Rahal.md); the others are proposals. None has been tested. The [Phase 1](#phase-1) beta gives us the first real numbers.

<a id="m-1"></a>
**M-1 · People come back** — 40% of players who finish their first daily game play again 7 days later.

<a id="m-2"></a>
**M-2 · Arabic is the reason** — at least 50% of daily players in the beta use Arabic. If most choose English, our main bet is wrong.

<a id="m-3"></a>
**M-3 · It grows** — 10,000 daily players within 3 months of the MVP launch.

<a id="m-4"></a>
**M-4 · Friends and country matter** — each week, 15% of players join a challenge link or live room, and 30% open a ranking.

<a id="m-5"></a>
**M-5 · Must not get worse: trust in the map** — every confirmed border or name mistake is fixed within 48 hours.

<a id="m-6"></a>
**M-6 · Must not get worse: speed** — 75% of visits meet [R-38](#r-38).

## Phases

Each phase ends with a check that either passes or doesn't. There are no dates, because we don't yet know who is building. Phases run in order. Speed ([R-38](#r-38)) and accessibility ([R-39](#r-39)) are checked at the end of every one.

| Phase | Ships | Done when |
|---|---|---|
| [0 · Foundation](#phase-0) | Border data, project setup | Every border rule has a passing test |
| [1 · Daily game](#phase-1) | Core game in Arabic and English | **Public beta is live** |
| [2 · Stats and languages](#phase-2) | Accounts, stats, 8 languages | Each language is approved by a native speaker |
| [3 · Modes and maps](#phase-3) | Practice, archive, weekly, bonus rounds, Arab maps | Every Travle row marked Phase 0–3 passes |
| [4 · Rankings and links](#phase-4) | Global and country rankings, challenge links | Faked results are rejected |
| [5 · Live races](#phase-5) | Private rooms | **MVP launch** |
| [5b · iPhone and Android apps](#phase-5b) | Both apps, from the same screens | Both apps pass the checks below on real phones |
| [5c · Worth coming back to](#phase-5c) | The map as the heart of the game, three daily questions | Ten people play it on a private address |
| [6 · After the MVP](#phase-6) | The rest of Travle, matchmaking, income | Planned after launch |

<a id="phase-0"></a>
### Phase 0 · Foundation

**Build, in this order**
1. Project setup with automatic tests and a preview site for each change ([D-02](#d-02)).
2. The world map and border data from Natural Earth, storing each separate piece of a country on its own ([R-07](#r-07)).
3. The rules of the game as a small, separate library: shortest path, marks, guess limit, win check ([R-02](#r-02), [R-04](#r-04), [R-05](#r-05)). Every mode reuses it.
4. An empty app shell that runs right to left and left to right ([R-28](#r-28)).

**Done when**
- Every example in [R-07](#r-07) and the Spain–Austria example in [R-04](#r-04) is a passing test.
- Guessing only the end country can't win. (It does in the old code, see [D-01](#d-01).)
- A generated year of daily routes passes every rule in [R-01](#r-01).

<a id="phase-1"></a>
### Phase 1 · Daily game → public beta

**Build:** [R-01](#r-01) to [R-06](#r-06), [R-08](#r-08) to [R-14](#r-14), [R-28](#r-28), [R-29](#r-29), [R-40](#r-40), and [R-27](#r-27) for Arabic and English.

**Done when**
- [Q-1](#q-1) is decided and the map follows it.
- Five Arabic speakers who have never played finish a game without help from us.
- The beta is public, and [M-1](#m-1) and [M-2](#m-2) are being measured.

**Then stop and look.** If [M-2](#m-2) fails, rethink the plan before building Phase 2.

<a id="phase-2"></a>
### Phase 2 · Stats and languages

**Build:** [R-15](#r-15) to [R-17](#r-17), [R-25](#r-25), [R-26](#r-26), and the other 6 languages of [R-27](#r-27).

**Done when**
- A guest's stats survive signing in and moving to a second device.
- A native speaker has approved each language, including every country name.

<a id="phase-3"></a>
### Phase 3 · Modes and maps

**Build:** [R-18](#r-18) to [R-24](#r-24). Egypt, Saudi Arabia, Iraq and Tunisia. Morocco waits for [Q-1](#q-1), Algeria for [Phase 6](#phase-6).

**Done when**
- Every row marked Phase 0–3 in the [feature table](#travle-feature-table) passes.
- A seventh map can be added without changing code.

<a id="phase-4"></a>
### Phase 4 · Rankings and challenge links

**Build:** [R-30](#r-30) to [R-35](#r-35).

**Done when**
- A made-up result sent straight to the server is rejected.
- Rankings load in under 1 second with 100,000 test players.
- Two people on two phones finish the same challenge link without accounts.

<a id="phase-5"></a>
### Phase 5 · Live races → MVP launch

**Build:** [R-36](#r-36), [R-37](#r-37).

**Done when**
- An 8-player race works across three countries on mobile data, including one player who drops and returns.
- 200 rooms can run at once.
- Every MVP row in the [feature table](#travle-feature-table) passes.

<a id="phase-5b"></a>
### Phase 5b · iPhone and Android apps

Part of the MVP. It has its own number so the phases after it keep theirs.

**Build:** [R-41](#r-41).

**Done when**
- A player can finish a daily game, share it, close the app and find the game still there, on an iPhone and on an Android phone.
- The daily reminder arrives as a notification at the chosen time, in the player's language.
- Someone in the app and someone in a browser finish the same race.
- A link sent by a friend opens the right screen in the app.
- Both apps are ready to send to the stores. Sending them waits for [Q-4](#q-4) and [Q-5](#q-5).

<a id="phase-5c"></a>
### Phase 5c · Worth coming back to

Part of the MVP. It comes from the reviews by a UX designer and a game designer on 2026-12-25 (both AI reviewers), ranked by the product review after them.

**Now, before anyone outside sees it**
1. The map stays in view, and every guess lands on it in its mark's colour ([R-09](#r-09)). *Built.*
2. Maps from an Arab and Muslim point of view ([D-15](#d-15)). *Built.*
3. Fairer "close" marks ([R-04](#r-04)) and 30 hand-picked first routes ([R-10](#r-10)). *Built.*
4. A clear first screen and a short menu: Today, Questions, Race, My stats, Help. *Built.*
5. Winning draws and stamps the route, then shows the streak and one Share button. *Built.*
6. Three questions a day ([R-42](#r-42)). *Built, facts not reviewed.*
7. A private web address with backups, error alerts and a simple daily count. *Not started: needs [Q-4](#q-4).*

**Next, before a public beta and the stores:** better races (3–5 familiar countries, 45 seconds left once someone wins, quick rematch); deleting an account from inside the app, which the stores require; native reviewers and real phones; weeks that go from easy to hard; more Arab character in the design, and the app's four tabs on the phone website too.

**Later:** questions tied to today's route, race points, hint costs.

**Suggested to hide at launch, not decided:** weekly, bonus rounds, regional maps, rankings, the world chart, map settings, and each language until a native speaker approves it.

**Done when**
- Five first-time Arabic players finish a game without help.
- Four in ten of the first players play again a week later ([M-1](#m-1)).
- Half of those who finish the route also finish the questions.

<a id="phase-6"></a>
### Phase 6 · After the MVP

Likely order, to be decided with real numbers: racing strangers; more Arab maps; Travle's other country, city and US state maps; coast and 1880 maps; classroom; income ([Q-3](#q-3)); more languages; sign-in with X.

## Decisions

<a id="d-01"></a>
**D-01 · Start from an empty branch.** The old code is something to copy pieces from, not a base to build on.
*Why:* its rules differ from Travle's at the core. [Guessing the end country wins at once](https://github.com/amaharek/rahal/blob/6d63f0519618de45c9ae7bfe85ca77872560e9e7/backend/app/routers/game.py#L257-L264), there is no guess limit, [the answer is sent to the browser](https://github.com/amaharek/rahal/blob/6d63f0519618de45c9ae7bfe85ca77872560e9e7/backend/app/routers/game.py#L169-L199), and [its border list](https://github.com/amaharek/rahal/blob/6d63f0519618de45c9ae7bfe85ca77872560e9e7/data/borders.json) covers 104 countries and gives South Africa, the UK and Ireland no borders at all.
*Worth copying:* [Arabic text matching](https://github.com/amaharek/rahal/blob/6d63f0519618de45c9ae7bfe85ca77872560e9e7/backend/app/utils/arabic.py), [language setup](https://github.com/amaharek/rahal/blob/6d63f0519618de45c9ae7bfe85ca77872560e9e7/frontend/lib/i18n.ts), [existing translations](https://github.com/amaharek/rahal/tree/6d63f0519618de45c9ae7bfe85ca77872560e9e7/frontend/messages) and sign-in.
*Don't copy:* scoring, game rules, country list, border list.

<a id="d-02"></a>
**D-02 · Keep Next.js, FastAPI and Supabase.**
*Why:* the owner knows them, the useful old pieces fit, and Supabase covers sign-in, database and live updates in one service.
*Revisit if:* the Phase 5 load test fails.

<a id="d-03"></a>
**D-03 · Match Travle's rules exactly.** No Rahal version of the marks, limits or hints.
*Why:* players already know them, and Travle's community voted on the border rules.
*Revisit if:* beta players keep misunderstanding the same rule.

<a id="d-04"></a>
**D-04 · Match the features, not the content.** All words, art, sounds and map data are our own or openly licensed.
*Why:* copying Travle's text, data files or name invites a legal claim. Its public files are fine to check our rules against, not to ship.

<a id="d-05"></a>
**D-05 · Three daily questions, but no achievements in the MVP.**
*Why:* the owner's decision, 2026-12-25: questions about our own history give people a second reason to come back, and Travle has nothing like it. Three a day keep them small enough not to split the audience.
*Replaces:* "no standalone quiz".
*Revisit if:* fewer than half of those who finish the route finish the questions.

<a id="d-06"></a>
**D-06 · Links first, then private rooms, then strangers.**
*Why:* links work with two players. Matching strangers needs many people online at the same moment, and an empty waiting room looks like a dead game.
*Revisit if:* 500 or more people are online at once at a normal hour.

<a id="d-07"></a>
**D-07 · The server scores every ranked, linked and live game.** The browser never decides a result, and never gets the answer before the game ends.
*Why:* rankings are half our edge, and scores worked out in the browser are easy to fake. This can't stop someone looking at an atlas. That's why solving time only breaks ties.

<a id="d-08"></a>
**D-08 · The day changes at 00:00 UTC everywhere.** Not at each player's own midnight.
*Why:* one shared day keeps the rankings fair and stops answers leaking from countries that start earlier. It falls between midnight and 4 am across Arab countries.
*Revisit if:* players in the Americas, where it lands in the evening, leave faster than others.

<a id="d-09"></a>
**D-09 · Rankings reward knowledge before speed.** Fewer guesses first, then fewer hints, then time.
*Why:* putting speed first would favour fast typists and fast connections. Racing has its own mode ([R-36](#r-36)).

<a id="d-10"></a>
**D-10 · A regional map ships only if it matches today's official regions.**
*Why:* players know their own country best. A map of Algeria with 48 provinces instead of 69 would be noticed in the first hour.

<a id="d-11"></a>
**D-11 · Everything in the MVP is free, including the archive.** Travle's own text describes its archive as a paid feature.
*Why:* we need players before income, and a free archive is an easy reason to switch.
*Revisit if:* running costs pass what the owner is willing to pay, or [M-3](#m-3) is met.

<a id="d-12"></a>
**D-12 · No Middle-earth map.**
*Why:* it uses characters and places owned by someone else.

<a id="d-13"></a>
**D-13 · Eight languages, not Travle's 28.**
*Why:* each needs a native reviewer for every name. Arabic, Urdu and Persian fill the gap Travle leaves. French reaches the Maghreb, and Indonesian reaches the largest Muslim-majority country.
*Revisit if:* 5% of visitors have a browser set to a language we lack.

<a id="d-14"></a>
**D-14 · Guests can play everything except global and country rankings.**
*Why:* asking people to sign up before their first game loses them. Rankings need an account to limit each person to one try.

<a id="d-15"></a>
**D-15 · Our maps show the world from an Arab and Muslim point of view.** Palestine is one country from the sea to the river, and there is no Israel on the map, in the search box or in the questions. The Golan is part of Syria.
*Why:* the owner's decision, 2026-12-25. It replaces the one from the day before, where both appeared.
*How:* `cede` and `merge` in `data/overrides.yaml`. Other lands can follow the same way once [Q-7](#q-7) is answered.

<a id="d-16"></a>
**D-16 · Algeria's regional map comes after the MVP.**
*Why:* the open map sources we checked still have the old 48 provinces, and [D-10](#d-10) needs today's 69.

<a id="d-17"></a>
**D-17 · One set of screens for the website and both apps.** The apps are the website's screens packed with [Capacitor](https://capacitorjs.com), not a second app written from zero.
*Why:* the owner's decision, 2026-12-25: Rahal is mobile and web, not just web. One codebase means a rule, a word or a map is fixed once, in 8 languages.
*What it costs:* an app keeps a signed key on the phone instead of a cookie, and it can't use anything that needs a server to build the page.
*Revisit if:* the apps miss [R-38](#r-38) on a mid-range phone, or a store rejects them for being a website in a box.

## Open questions

<a id="q-1"></a>
**Q-1 · How do we show Western Sahara?** — Owner: Abdelrahman Maharek · Needed by: before the public beta. Blocks the Morocco map in [R-24](#r-24).
It decides whether Morocco borders Mauritania, and whether we release a Morocco map whose 12 official regions include two that cover Western Sahara.
*Until decided:* it is its own entry on the world map, and the finished Morocco map stays switched off. Both are one-line changes in `data/overrides.yaml`. Palestine is settled in [D-15](#d-15).

<a id="q-2"></a>
**Q-2 · Who reviews each language?** — Owner: **needs one** · Needed by: Arabic before Phase 1 ends, the rest before Phase 2 ends. Blocks [R-27](#r-27), [R-29](#r-29).
We need one native speaker each for Arabic, Urdu, Persian, Turkish, Spanish, French and Indonesian.

<a id="q-3"></a>
**Q-3 · How does Rahal pay for itself?** — Owner: Abdelrahman Maharek · Needed by: Phase 6.
Travle uses ads plus a paid ad-free membership. A classroom version for schools is another option.

<a id="q-4"></a>
**Q-4 · Is the name "Rahal" free to use, and which web address do we launch on?** — Owner: Abdelrahman Maharek · Needed by: before the Phase 1 beta, because shared links ([R-12](#r-12)) can't change easily later. The apps depend on it too: the name `app.rahal.game` is permanent once an app is in a store.

<a id="q-5"></a>
**Q-5 · Who publishes the apps?** — Owner: Abdelrahman Maharek · Needed by: before the apps go to the stores. Blocks the last step of [Phase 5b](#phase-5b).
Apple and Google each need a paid developer account in someone's name or a company's, and whoever holds the Android signing key controls every update.

<a id="q-6"></a>
**Q-6 · Who checks the history questions?** — Owner: **needs one** · Needed by: before the first players. Blocks [R-42](#r-42).
Someone who knows Arab and Muslim history should read at least the first 42 questions, their facts and their Arabic. Dates and birthplaces in old sources often disagree.

<a id="q-7"></a>
**Q-7 · Which other lands need their original name or borders?** — Owner: Abdelrahman Maharek · Needed by: before the public beta.
Palestine and the Golan are done ([D-15](#d-15)). Not decided: Kashmir, East Turkestan, Ceuta and Melilla, Mayotte, Crimea, Chechnya, and Western Sahara ([Q-1](#q-1)). They stay as the map source shows them until then.

## References

**Travle, checked 2026-12-24**
- [FAQ and border rules](https://travle.earth/extra_info)
- [All interface text in English](https://travle.earth/locales/base/en.json), the main source for the feature table
- [Map picker](https://travle.earth/maps) and [full page list](https://travle.earth/sitemap.xml)
- [Archive](https://travle.earth/archive), open since 15 December 2022 although the FAQ says past dailies can't be played
- [Weekly Challenge](https://travle.earth/challenge)
- [Stats page](https://travle.earth/stats)
- [Border data](https://travle.earth/data/countries/adjacency.json), used only to check rules ([D-04](#d-04))

**Market**
- [iOS lookalike on the App Store](https://apps.apple.com/us/app/travle-country-border-puzzle/id6760892359)
- [Hacker News discussion of Travle](https://brianlovin.com/hn/38456692): players ask for unlimited play and complain about machine-translated Dutch and German

**Data**
- [Natural Earth](https://www.naturalearthdata.com/): free map data with names in all 8 languages
- [Natural Earth's policy on disputed borders](https://www.naturalearthdata.com/about/disputed-boundaries-policy/), for [Q-1](#q-1)

**Earlier Rahal work**
- [January 2026 PRD](https://github.com/amaharek/rahal/blob/main/PRD-Rahal.md), replaced by this document

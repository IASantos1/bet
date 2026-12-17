# Instagram API integration

This branch implements the first server-side OAuth callback for Instagram Login.

## Exact Meta callback URL

Register this exact URL in the Meta app after the change has been reviewed and deployed:

`https://bet62.plus/auth/instagram/callback`

The application route is mounted at `/auth/instagram/callback`. The admin-only flow begins at `/api/admin/instagram/connect`.

## OAuth flow now implemented

1. An authenticated administrator opens `/api/admin/instagram/connect`.
2. The server creates a signed, ten-minute state value and stores its SHA-256 digest in the existing settings table.
3. The browser is redirected to Instagram authorization with the configured callback URL and publishing scopes.
4. Meta redirects to `/auth/instagram/callback`. The server verifies the signature, expiry and exact pending digest, then consumes the state before exchanging any code.
5. The authorization code is exchanged for a short-lived token, then for a long-lived token.
6. The long-lived token is encrypted with AES-256-GCM and saved through the existing SQLite settings store. The callback never returns the token.

The pending-state record is single-use. Starting a new connection replaces any previous pending attempt.

## Required server secrets

Configure these in the hosting provider's secret/environment settings; never commit or paste them into chat:

New Meta apps (since late October 2026) only offer Instagram's **Unified Login** (Facebook dialog + configuration),
not the old instagram.com login: that one answers "Invalid platform app". So:

- `INSTAGRAM_APP_ID`: the **App ID** of the Meta app (App settings → Basic → "ID do aplicativo").
- `INSTAGRAM_APP_SECRET`: the **App secret** from the same page.
- `INSTAGRAM_CONFIG_ID`: the **Configuration ID** (Use cases → Instagram → API setup with Instagram login → Unified
  login → "Identificação de configuração"). The configuration must include the Instagram account as an asset.
- `INSTAGRAM_REDIRECT_URI`: exactly `https://bet62.plus/auth/instagram/callback`.
- `INSTAGRAM_TOKEN_ENCRYPTION_KEY`: base64 encoding of a cryptographically random 32-byte key.

Generate the encryption key in a trusted terminal:

```sh
openssl rand -base64 32
```

Store it only in the hosting provider's secret manager. Back it up securely: if lost, stored tokens cannot be decrypted. Never paste it into chat, commit it, or put it in logs.

## Important deployment and Meta setup notes

- The callback code is committed to this feature branch; it is not live on bet62.plus until the pull request is reviewed, merged and deployed.
- Do not register or test the callback against production until the route is deployed and all four environment variables are configured.
- The Meta app must have the Instagram Login use case and the requested scopes enabled. Meta may require app review or business verification before non-role accounts can authorize or publish.
- The server's database must be persistent across deploys so the encrypted token survives restarts.
- No publishing endpoint, scheduled publishing, refresh/revocation administration, or frontend connection button is included yet.
- Run the full test suite in the project's supported Node.js environment before deployment.

## Instagram content centre (operations panel → Instagram)

`server/igcontent.js` analyses the site's own games at the configured Lisbon times (default 07:00, 13:00, 17:00;
switched off until enabled in the panel). Each time covers the games that start before the next time (the last one
until midnight), so 07:00 → 07:00–13:00, 13:00 → 13:00–17:00, 17:00 → 17:00–24:00. For each chosen sport (football,
basketball, tennis, ice hockey) the candidates come from big leagues (`leagueTier` / `promoTier` 1), or from medium
leagues only when no big league plays in that period; OpenAI picks the one most relevant game per sport and writes the
caption. Winner-only markets (no draw) show two odds. Each banner is drawn (`server/igbanner.js`) and the posts are
queued.

- **Approval mode (default):** nothing is published until a person clicks "Aprovar e publicar". Automatic mode can
  only be switched on by a technical admin (an operations login gets 403).
- **Nothing invented:** candidates are real football games from the events table (promoted leagues, full open 1X2,
  shown on the site, not posted yet). OpenAI chooses by id only; every caption is checked: any price or hour must be
  the game's own, no promises of winning, at most 10 hashtags, 18+ always present.
- **Before publishing** the game is checked again: still scheduled, not within `minLeadMinutes` of kick-off, every
  price unchanged, post younger than `maxAgeHours`. Otherwise it becomes "desatualizada" and can be redone.
- **One post per game** (teams + Lisbon day) — unique index; one publish at a time.
- **Published only with Meta's confirmation:** container → `status_code` FINISHED → `media_publish` → media id and
  permalink. If Meta answers an error but the container reports PUBLISHED, the media is looked up on the account
  instead of publishing again. Failed analyses and publications can be repeated from the panel; everything is logged.

Railway variables (server only, never sent to the page):

- `OPENAI_API_KEY` — an OpenAI **API** key (platform.openai.com → API keys; API usage is billed separately from
  ChatGPT). Optional `OPENAI_MODEL` (default `gpt-4.1-mini`; also editable in the panel).
- `PUBLIC_URL` — `https://bet62.plus` (Meta downloads the banner from `/ig-media/<key>.jpg`). If missing, the origin
  of `INSTAGRAM_REDIRECT_URI` is used.

Meta requirements: the Unified Login configuration must grant **instagram_basic** and **instagram_content_publish**
for the connected professional account; Meta accepts JPEG images only and allows about 100 API-published posts per
24 hours (checked with `content_publishing_limit` before each publish). Gambling content must follow Meta's rules
(18+ audience; paid gambling ads need Meta's written permission).

### Stories 9:16 (default format)

Each post is a 1080×1920 Story (`renderStory` in `server/igbanner.js`): an OpenAI-generated scene (two fictional
players in the teams' kit colours; the prompt forbids text, numbers, badges and real people), both club badges
(the same sources as the site's game cards, downloaded server-side), the date and time in Lisbon, the 1X2 odds and
real GOAL API stats — last five results, table position and points, head-to-head — each shown only when GOAL API
has it. Every word and number on the image is drawn by the server from that data; the scene decides nothing.
If the image generation fails, the stadium background is used and the analysis says why. Stories are published with
`media_type=STORIES` (Stories have no caption; the caption is kept only as a record). The format, the AI scene and
the image model (default `gpt-image-1`) are set in the panel's Configuração tab. No news is added: the project has
no source of confirmed news.

### AI-drawn poster (default design)

With "Desenho do Story: Cartaz gerado pela IA" (the default), OpenAI draws the whole poster (`gpt-image-1`,
quality high, 1024×1536, placed whole on the 1080×1920 Story): fictional players in the teams' colours, the
competition name in text (no official logos), both club crests passed as reference images (when both are
available; otherwise no crests are asked for), team names, date and time in Lisbon, the 1X2, each side's last five
with goals scored/conceded, BET62 and 18+ — every text given to it exactly. Image models can misspell or misprint,
so OpenAI then reads the poster back and the server compares odds, time, date, teams, form, goals and 18+ with the
data: a mismatch is retried once; if it still does not match, the post shows the differences and **cannot be
approved** ("Gerar outra vez" makes a new one). If OpenAI cannot generate images (no credit, organisation not
verified for the image model…), the BET62 template is used and the analysis says why.

## AI studio (Instagram → Criar com IA)

A chat with OpenAI in the operations panel for promotion images (first-deposit bonus, free spins, scratch card,
wheel…). The operator writes what they want; OpenAI (as BET62's designer, given the site's running promotions with
their real values) asks for what is missing or writes the brief and the exact texts, and the image is generated —
a 9:16 Story or a 1:1 feed post. A change request edits the last image (sent back as the reference). Each image's
texts are read back: every required text must be there and no other number may appear (retried once); only a checked
image can be sent to the approval queue, where it goes through the same approval and confirmed publishing as the
game posters (as a 'promo' post: no game or odds to re-check). Images can also be downloaded. Code: `server/igstudio.js`.

## AI assistant (every page of /operacao: the "IA" button)

`server/opsassistant.js`: OpenAI's Responses API with its `web_search` tool (answers cite their sources) and the
site's own functions — `estatisticas_site` (registrations, people online now, visits, deposits, withdrawals, sports
bets, casino, gross revenue, balances: totals only), `tarefas_pendentes`, `jogos_do_site` (games and odds on the
site), `instagram_conta` (followers, posts) — plus two draft actions: `criar_publicacoes_instagram` (an analysis whose
posts wait for approval) and `criar_imagem_promocao` (a request to the AI studio). It never publishes, approves,
moves money, changes settings or sees a player's personal data. Voice: the panel records the microphone, OpenAI
transcribes it (`gpt-4o-mini-transcribe`, then `gpt-transcribe` / `whisper-1`) and an answer can be read aloud
(`gpt-4o-mini-tts`, voice "coral", told to speak European Portuguese). **Conversar** opens a hands-free voice
conversation: the microphone stays open, the browser detects when the person stops talking (~1.1 s of silence), and
`POST /api/admin/assistant/talk` transcribes it, asks the assistant in voice mode (short spoken answers, no lists or
links) and returns the answer's audio in the same reply; the panel plays it and listens again. Talking over the answer
(or tapping the circle) interrupts it. Nothing is sent while nobody talks. Asked to create something, it does it: `criar_imagem_promocao`
(new, or `alterar_ultima` to change the last studio image), `ver_criacoes` (status) and `enviar_imagem_para_aprovacao`
(the last verified studio image into "Para aprovar" — not published). During a call the panel follows a studio request,
shows the picture when it is ready and says so. Uses the same OPENAI_API_KEY; the text model is the one in the Instagram configuration.

## Jarvis (the panel's AI assistant) and the providers' watch

The assistant is called **Jarvis** (button "Jarvis" on every page of /operacao). It searches the web by itself for
outside or current questions, answers "how do I set up X" from a guide of our two panels (`server/panelguide.js`,
tool `ajuda_painel`) and reports on the data providers (tool `estado_fornecedores`). Spoken answers use the "ash" voice.

`server/feedwatch.js` checks every 2 minutes: WinHouse answering (its health monitor), BETBY reads fresh (< 6 min),
the BETBY import running (< 12 min, when BETBY is the main source), games starting in the next 24 h, live games
updating (15 min), games stuck "live" for 5 h, and finished games with open bets for over an hour. Two failed checks
in a row open an incident (`feed_incidents`): the administrators get a push notification, every page of /operacao
shows a red "Jarvis" bar, and with OPENAI_API_KEY a short diagnosis is written from the figures (no player data).
Two good checks close it and a "Resolvido" push is sent. It only reads; it never changes the feed, games or bets.
`GET /api/admin/feedwatch` returns the checks and the open/recent incidents.

## OpenAI credits: usage, caps and retired models

Every OpenAI call goes through `server/openai.js`, which counts it (`server/aiusage.js`, table `ai_usage`, per Lisbon
day and feature) and checks the daily caps first. Instagram → Configuração shows the estimate for today and this
month by feature, and sets: the quality of the AI pictures (high / medium / low — pictures are most of the cost),
the maximum AI pictures per day (default 30) and text requests per day (default 400; 0 switches a kind off). Jarvis
answers "how much are we spending?" with the tool `consumo_openai`. The estimate uses rough prices; the bill is on
platform.openai.com → Usage, where a monthly budget can also be set.

OpenAI retires models: if the asked model no longer exists for the account, the next one is tried and remembered —
pictures `gpt-image-2` → `gpt-image-1.5` → `gpt-image-1` → `gpt-image-1-mini`; text `gpt-4.1-mini` → `gpt-5-mini`
→ `gpt-4o-mini` (asked again without `temperature` when the model refuses it). A model typed in the configuration is
tried first.

## Games stuck "live" (Jarvis can fix them)

A provider sometimes stops sending a game without the "ended" signal, and games left from a provider that is no
longer the main one (WinHouse's after the switch to BETBY) are imported by nothing; our copies stayed "live" for ever.
`server/stuckfix.js` (`isStuck`): still live and either dropped/flagged by the provider (left the feed, or a WinHouse
review note: incomplete, retirement…) at least 3 h after the start, or older than its sport can last (football,
basketball, hockey 4 h; futsal, handball 3 h; volleyball 5 h; tennis 8 h; anything else 12 h) — unless the provider
is still updating it and it is under 12 h. Those WITHOUT open bets are closed as finished (any source): by themselves
every 10 minutes, with the "Fechar jogos sem apostas" button in Operação → Liquidação, or by Jarvis
(`corrigir_jogos_presos`, after the person confirms). Games WITH open bets are never closed with an invented score:
they stay in Liquidação for the real result (or the usual automatic void 72 h after the start).
Routes: `GET/POST /api/admin/fix/stuck`.

## Team badges on the banners

The banner takes each team's badge from: the feed (BETBY / WinHouse), GOAL API (football), the badge already kept
from API-Football / TheSportsDB (`teamlogos.js`) — and when none is known yet, it is looked up at that moment:
1. the whole game in API-Sports' games of its day (`teamLogos.pairNow`: one request per sport and day,
   `fixtures?date=` for football, `games?date=` for basketball/hockey/…). Both teams are matched together, so a
   different spelling or abbreviation ("LA Lakers", "Man Utd", "Wolves") still finds them, and the badges are
   remembered under the feed's own names;
2. each missing team by name (`teamLogos.fetchNow`: TheSportsDB, then API-Sports' team search).
API_FOOTBALL_KEY's daily quota applies; the background keeps up to 15 of each day's requests for the banners. Badges
kept on our server (`/team-logo/<id>`) are read directly. For other sports the league emblem (NBA, NHL…) comes from
API-Sports too. Tennis has no API-Sports source: players are shown with their initials.

## Poster style: only crests (default) or with athletes

Instagram → Configuração → "Imagens IA dos cartazes": "Só os emblemas dos clubes (sem pessoas)" (default) or "Com dois
atletas fictícios". With crests only, the AI poster and the AI background of the BET62 template show an empty
stadium/arena and the two crests large (or the team names when there are no crests) — the prompt forbids any person,
crowd or silhouette. A post waiting for approval has a "Só emblemas" button (redone with crests only), and Jarvis
accepts the style for one run (`criar_publicacoes_instagram` with `estilo`) or redoes the waiting posters
(`refazer_cartazes`).

## BETBY: breaks between periods are not the end (fixed)

Betradar's match statuses 301–303 are the breaks between periods (basketball quarters, ice hockey intermissions,
volleyball sets, American football quarters). The importer used to read every status of 100 and up as "ended", so
those games were closed at their first break — they left the live list and any bets on them were settled on the score
at that moment. `endedStatus` is now 100–199 only. A game closed that way that BETBY still has in play comes back live
by itself when no bet was settled on it; when bets were settled it stays closed and is listed for review
(`betbyFeed.closedEarly()`), together with the finished games that look incomplete (`server/earlyclose.js`: basketball
or American football under 4 periods, hockey under 3, volleyball with nobody on 2 sets) that have settled bets —
`GET /api/admin/fix/early-closed`, or ask Jarvis (`jogos_liquidados_a_meio`). Those tickets are reopened in Operação →
Apostas and settled with the real final score.

## Football extra time and penalties: page and settlement

In play (`betbyfeed.js phaseGone`): in extra time only extra time's markets and the whole tie's ("Qualificar-se",
the winner) stay on the page; in the penalties only the whole tie's (and the shootout's winner). A level knockout
tie that BETBY marks "ended" (100 / 110) while "to qualify" / shootout markets are still offered stays live, in the
penalties phase, until 120 or BETBY's confirmation; games in extra time / penalties get the per-game market list first.

Settlement (`betbysettle.js extraTimeDecide`, `qualifyDecide`): extra time's own markets ("Prolongamento - total",
"- 1x2", "- handicap", "- hipótese dupla", "- <equipa> total", "- 1.º golo", "1ª parte - …", corners and cards of extra
time) are read on extra time alone — goals = score after it minus the regular score, its halves = periods 41 / 42,
corners / cards = the counts since the last tick of regular time. An "over" passed wins at once (after the VAR
delay), the rest when extra time (or its half) is over. Markets that INCLUDE extra time keep reading the whole match.
"Qualificar-se" is settled after extra time (its winner, or the shootout's); after 90 minutes alone (maybe a
two-legged tie) it waits for the operator. The shootout's own markets were already settled (`shootoutDecide`).

## "Construa o seu ganho": six models, priced with correlation

The six cards on the sports page follow six fixed models, in order (server/builderprice.js `BUILDER_MODELS`):
1. Home win · goals over 1.5 · both teams score. 2. Home or draw · goals under 3.5 · both teams do not score.
3. Home or draw at half time · 1st-half goals over 0.5 · 1st-half goals under 2.5. 4. Corners: total over 7.5 ·
home over 3.5 · away over 2.5. 5. Cards: total over 2.5 · home over 0.5 · away over 0.5. 6. Shots on target: total
over 5.5 · home over 2.5 · away over 1.5 (total shots, on and off target, are settled by no feed, so model 6 uses
the shots on target the tracker counts; it shows only on games that have those markets).
Each model takes the next game that has its markets (the same line, else the nearest, same direction); a model no
game can fill is skipped and the others fill the six. These are ways of organising markets, not predictions.
Price = legs multiplied × builder margin (admin) × correlation. The correlation (≤ 1) comes from a small model
fitted to the game's own prices (goals: Poisson on the 1X2 and a goals line; corners / cards / shots: one count
per side fitted to its line), = P(legs one by one) / P(legs together). Legs that cannot all happen are refused.
The same price is used on the card, in the slip, when the bet is placed and when it is settled; "Melhores
escolhas" builders use it too.

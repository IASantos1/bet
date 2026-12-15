import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id              INTEGER PRIMARY KEY,
  email           TEXT    NOT NULL UNIQUE,
  name            TEXT    NOT NULL,
  birthdate       TEXT    NOT NULL,
  phone           TEXT,
  password_hash   TEXT    NOT NULL,
  role            TEXT    NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  balance_cents   INTEGER NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  excluded_until  TEXT,
  created_at      TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT    PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TEXT    NOT NULL,
  created_at  TEXT    NOT NULL
);

-- Wallet ledger: every balance change is recorded here with the resulting balance.
CREATE TABLE IF NOT EXISTS transactions (
  id                  INTEGER PRIMARY KEY,
  user_id             INTEGER NOT NULL REFERENCES users(id),
  type                TEXT    NOT NULL CHECK (type IN ('deposit', 'withdrawal', 'withdrawal_refund', 'bet', 'payout', 'refund', 'casino_out', 'casino_in', 'admin_credit', 'admin_debit', 'bonus_convert', 'chargeback', 'casino_bet', 'casino_win', 'free_spin_win', 'cashout', 'affiliate_commission', 'affiliate_reversal', 'vip_reward', 'race_prize')),
  amount_cents        INTEGER NOT NULL,
  balance_after_cents INTEGER NOT NULL,
  description         TEXT    NOT NULL,
  ref                 TEXT,
  created_at          TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(user_id, id);

-- Identity documents a player sends for verification (KYC); the administrator approves or rejects them.
CREATE TABLE IF NOT EXISTS kyc_documents (
  id          INTEGER PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        TEXT    NOT NULL,
  file_name   TEXT    NOT NULL,
  mime_type   TEXT    NOT NULL,
  file_size   INTEGER NOT NULL,
  data        BLOB    NOT NULL,
  status      TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at  TEXT    NOT NULL,
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_kyc_user ON kyc_documents(user_id, id);

CREATE TABLE IF NOT EXISTS withdrawals (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  iban         TEXT    NOT NULL,
  status       TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at   TEXT    NOT NULL,
  decided_at   TEXT
);

-- Stripe deposits (session_id = the PaymentIntent id): one row per deposit; credited once, when Stripe says it is paid.
CREATE TABLE IF NOT EXISTS stripe_payments (
  id             INTEGER PRIMARY KEY,
  session_id     TEXT    NOT NULL UNIQUE,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  amount_cents   INTEGER NOT NULL CHECK (amount_cents > 0),
  currency       TEXT    NOT NULL,
  status         TEXT    NOT NULL DEFAULT 'pending',
  payment_intent TEXT,
  method         TEXT,
  entity         TEXT,
  reference      TEXT,
  expires_at     TEXT,
  created_at     TEXT    NOT NULL,
  updated_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_stripe_user ON stripe_payments(user_id, id);

-- Eupago deposits: the provider callback credits each deposit once after checking identifier, API key and exact amount.
CREATE TABLE IF NOT EXISTS eupago_payments (
  id             INTEGER PRIMARY KEY,
  session_id     TEXT    NOT NULL UNIQUE,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  amount_cents   INTEGER NOT NULL CHECK (amount_cents > 0),
  currency       TEXT    NOT NULL DEFAULT 'eur',
  status         TEXT    NOT NULL DEFAULT 'pending',
  method         TEXT    NOT NULL CHECK (method IN ('mbway', 'multibanco', 'cartao')),
  identifier     TEXT    NOT NULL UNIQUE,
  provider_id    TEXT,
  entity         TEXT,
  reference      TEXT,
  expires_at     TEXT,
  created_at     TEXT    NOT NULL,
  updated_at     TEXT,
  promo_opt      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_eupago_user ON eupago_payments(user_id, id);

-- Settings changed in the admin (key → JSON value), read by the server while it runs.
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY,
  sport       TEXT    NOT NULL,
  competition TEXT    NOT NULL,
  home        TEXT    NOT NULL,
  away        TEXT    NOT NULL,
  start_time  TEXT    NOT NULL,
  status      TEXT    NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'finished', 'cancelled')),
  home_score  INTEGER,
  away_score  INTEGER,
  clock       TEXT,
  result      TEXT    CHECK (result IN ('1', 'X', '2')),
  featured    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL,
  updated_at  TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_status ON events(status, start_time);

-- Priced selections per market (see server/markets.js). Odds are integer hundredths (2.15 -> 215).
CREATE TABLE IF NOT EXISTS selections (
  id        INTEGER PRIMARY KEY,
  event_id  INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  market    TEXT    NOT NULL DEFAULT '1x2' CHECK (market IN ('1x2', 'dc', 'dnb', 'ou', 'btts', 'ml', 'hcp', 'gou', 'ghcp', 'goe', 'pw', 'pou', 'phcp', 'poe', 'pbtts', 'cs', 'oe', 'tou', 'x')),
  code      TEXT    NOT NULL,
  odds_x100 INTEGER NOT NULL CHECK (odds_x100 > 100),
  active    INTEGER NOT NULL DEFAULT 1,
  UNIQUE (event_id, market, code)
);

CREATE TABLE IF NOT EXISTS bets (
  id              INTEGER PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users(id),
  type            TEXT    NOT NULL CHECK (type IN ('single', 'multiple', 'builder')),
  stake_cents     INTEGER NOT NULL CHECK (stake_cents > 0),
  total_odds      REAL    NOT NULL,
  potential_cents INTEGER NOT NULL,
  status          TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost', 'void', 'cashout')),
  payout_cents    INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT    NOT NULL,
  settled_at      TEXT,
  -- How the bet was paid for (real / bonus / free bet) and what of its payout was real money.
  real_stake_cents    INTEGER,
  bonus_stake_cents   INTEGER NOT NULL DEFAULT 0,
  freebet_stake_cents INTEGER NOT NULL DEFAULT 0,
  bonus_id            INTEGER,
  freebet_id          INTEGER,
  protected           INTEGER NOT NULL DEFAULT 0,
  real_payout_cents   INTEGER
);
CREATE INDEX IF NOT EXISTS idx_bets_user ON bets(user_id, id);

CREATE TABLE IF NOT EXISTS bet_legs (
  id           INTEGER PRIMARY KEY,
  bet_id       INTEGER NOT NULL REFERENCES bets(id) ON DELETE CASCADE,
  event_id     INTEGER NOT NULL REFERENCES events(id),
  selection_id INTEGER NOT NULL REFERENCES selections(id),
  market       TEXT    NOT NULL DEFAULT '1x2',
  code         TEXT    NOT NULL,
  odds_x100    INTEGER NOT NULL,
  status       TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost', 'void'))
);
CREATE INDEX IF NOT EXISTS idx_bet_legs_event ON bet_legs(event_id, status);
CREATE INDEX IF NOT EXISTS idx_bet_legs_bet ON bet_legs(bet_id);

-- BETBY player legs of a bet (markets WinHouse has no, settled by us from GOAL API). They belong to the
-- same bets row as any WinHouse legs, so one ticket can mix both; combined odds multiply all legs.
CREATE TABLE IF NOT EXISTS betby_legs (
  id             INTEGER PRIMARY KEY,
  bet_id         INTEGER NOT NULL REFERENCES bets(id) ON DELETE CASCADE,
  event_id       INTEGER NOT NULL REFERENCES events(id),
  betby_event_id TEXT,
  market_id      TEXT,
  market_kind    TEXT    NOT NULL,
  market_name    TEXT,
  player         TEXT    NOT NULL,
  side           TEXT,
  odds_x100      INTEGER NOT NULL,
  status         TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'won', 'lost', 'void')),
  note           TEXT,
  settled_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_betby_legs_event ON betby_legs(event_id, status);
CREATE INDEX IF NOT EXISTS idx_betby_legs_bet ON betby_legs(bet_id);

-- Promotions (server/promotions.js). A bonus is promotional money kept apart from the real balance
-- (never withdrawable) until its rollover is met; ref makes each grant unique (deposit / week).
CREATE TABLE IF NOT EXISTS bonuses (
  id                      INTEGER PRIMARY KEY,
  user_id                 INTEGER NOT NULL REFERENCES users(id),
  kind                    TEXT    NOT NULL CHECK (kind IN ('welcome', 'reload', 'cashback')),
  ref                     TEXT    NOT NULL UNIQUE,
  status                  TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'expired', 'cancelled')),
  deposit_cents           INTEGER NOT NULL DEFAULT 0,
  amount_cents            INTEGER NOT NULL CHECK (amount_cents > 0),
  balance_cents           INTEGER NOT NULL CHECK (balance_cents >= 0),
  rollover_target_cents   INTEGER NOT NULL,
  rollover_progress_cents INTEGER NOT NULL DEFAULT 0,
  min_odds_x100           INTEGER NOT NULL DEFAULT 100,
  max_count_cents         INTEGER,
  period                  TEXT,
  expires_at              TEXT    NOT NULL,
  created_at              TEXT    NOT NULL,
  ended_at                TEXT,
  cancel_reason           TEXT
);
CREATE INDEX IF NOT EXISTS idx_bonuses_user ON bonuses(user_id, status);

-- Free bets: a stake the player places without paying it (only the net winnings are paid).
CREATE TABLE IF NOT EXISTS freebets (
  id            INTEGER PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id),
  amount_cents  INTEGER NOT NULL CHECK (amount_cents > 0),
  source        TEXT    NOT NULL,
  ref           TEXT    NOT NULL UNIQUE,
  status        TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'used', 'expired', 'cancelled')),
  min_odds_x100 INTEGER NOT NULL DEFAULT 100,
  expires_at    TEXT    NOT NULL,
  created_at    TEXT    NOT NULL,
  used_at       TEXT,
  bet_id        INTEGER
);
CREATE INDEX IF NOT EXISTS idx_freebets_user ON freebets(user_id, status);

-- Promotional ledger (bonus and free-bet money, rollover); (type, ref) unique so nothing is applied twice.
CREATE TABLE IF NOT EXISTS promo_ledger (
  id                  INTEGER PRIMARY KEY,
  user_id             INTEGER NOT NULL REFERENCES users(id),
  bonus_id            INTEGER,
  freebet_id          INTEGER,
  type                TEXT    NOT NULL,
  amount_cents        INTEGER NOT NULL,
  balance_after_cents INTEGER,
  description         TEXT    NOT NULL,
  ref                 TEXT,
  created_at          TEXT    NOT NULL,
  UNIQUE (type, ref)
);
CREATE INDEX IF NOT EXISTS idx_promo_ledger_user ON promo_ledger(user_id, id);

-- Every promotion decision (granted / refused and why), for the administrator.
CREATE TABLE IF NOT EXISTS promo_log (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  campaign   TEXT    NOT NULL,
  ref        TEXT,
  outcome    TEXT    NOT NULL,
  reason     TEXT,
  created_at TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_promo_log_user ON promo_log(user_id, id);

-- Weekly casino rewards: one immutable, audited result per player, reward kind and Lisbon week.
CREATE TABLE IF NOT EXISTS casino_weekly_rewards (
  id             INTEGER PRIMARY KEY,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  kind           TEXT    NOT NULL CHECK (kind IN ('scratch', 'wheel', 'wheel_scratch')),
  period         TEXT    NOT NULL,
  deposits_cents INTEGER NOT NULL DEFAULT 0,
  reward_type    TEXT    NOT NULL,
  reward_cents   INTEGER NOT NULL DEFAULT 0,
  weight         INTEGER NOT NULL DEFAULT 0,
  roll           INTEGER NOT NULL DEFAULT 0,
  status         TEXT    NOT NULL DEFAULT 'revealed' CHECK (status IN ('issued', 'revealed')),
  details_json   TEXT    NOT NULL DEFAULT '{}',
  created_at     TEXT    NOT NULL,
  UNIQUE (user_id, kind, period)
);
CREATE INDEX IF NOT EXISTS idx_casino_weekly_rewards_period ON casino_weekly_rewards(period, kind);

-- Casino (BigBang, seamless wallet): every balance move the provider sends, once per transaction_id.
-- Players already created at BigBang (users/create): kept across restarts, so a real game opens
-- with one call to BigBang, not two.
CREATE TABLE IF NOT EXISTS bigbang_players (token TEXT PRIMARY KEY, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS casino_moves (
  id                  INTEGER PRIMARY KEY,
  transaction_id      TEXT    NOT NULL UNIQUE,
  user_id             INTEGER NOT NULL REFERENCES users(id),
  spins_id            INTEGER,
  amount_cents        INTEGER NOT NULL,
  balance_after_cents INTEGER NOT NULL,
  round_id            TEXT,
  type                TEXT,
  round_end           INTEGER,
  game                TEXT,
  game_id             INTEGER,
  provider            TEXT,
  created_at          TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_casino_moves_user ON casino_moves(user_id, id);

-- Casino free spins: a separate balance (spins × spin value) played only in the eligible games;
-- what it holds above the value granted is paid as real money when it closes.
CREATE TABLE IF NOT EXISTS casino_spins (
  id              INTEGER PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users(id),
  ref             TEXT    NOT NULL UNIQUE,
  status          TEXT    NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed', 'expired', 'cancelled')),
  spins           INTEGER NOT NULL,
  spin_value_cents INTEGER NOT NULL,
  value_cents     INTEGER NOT NULL,
  balance_cents   INTEGER NOT NULL CHECK (balance_cents >= 0),
  games           TEXT    NOT NULL,
  deposit_cents   INTEGER NOT NULL DEFAULT 0,
  paid_cents      INTEGER NOT NULL DEFAULT 0,
  expires_at      TEXT    NOT NULL,
  created_at      TEXT    NOT NULL,
  ended_at        TEXT,
  cancel_reason   TEXT
);
CREATE INDEX IF NOT EXISTS idx_casino_spins_user ON casino_spins(user_id, status);

-- Cash outs done (audit): what was paid, the fair value at that moment and what the player had seen.
CREATE TABLE IF NOT EXISTS cashouts (
  id           INTEGER PRIMARY KEY,
  bet_id       INTEGER NOT NULL UNIQUE REFERENCES bets(id),
  user_id      INTEGER NOT NULL REFERENCES users(id),
  stake_cents  INTEGER NOT NULL,
  value_cents  INTEGER NOT NULL,
  fair_cents   INTEGER NOT NULL,
  seen_cents   INTEGER NOT NULL,
  live         INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT    NOT NULL
);

-- Settlement audit log: every result or void applied to an event, by whom and with what effect.
CREATE TABLE IF NOT EXISTS settlements (
  id           INTEGER PRIMARY KEY,
  event_id     INTEGER NOT NULL REFERENCES events(id),
  action       TEXT    NOT NULL CHECK (action IN ('result', 'void')),
  home_score   INTEGER,
  away_score   INTEGER,
  bets_settled INTEGER NOT NULL DEFAULT 0,
  payout_cents INTEGER NOT NULL DEFAULT 0,
  source       TEXT    NOT NULL CHECK (source IN ('feed', 'admin', 'engine')),
  user_id      INTEGER REFERENCES users(id),
  note         TEXT,
  created_at   TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_settlements_event ON settlements(event_id);

-- Affiliate programme (affiliates.js). One profile per player: the referral code is the server's.
CREATE TABLE IF NOT EXISTS affiliate_profiles (
  id                          INTEGER PRIMARY KEY,
  user_id                     INTEGER NOT NULL UNIQUE REFERENCES users(id),
  referral_code               TEXT    NOT NULL UNIQUE,
  status                      TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'blocked')),
  -- Which commission model this affiliate is on: first_deposit (10% of a guest's first deposit) or
  -- revshare (20% of the guests' monthly NGR). The two never run together for the same affiliate.
  model                       TEXT    NOT NULL DEFAULT 'first_deposit' CHECK (model IN ('first_deposit', 'revshare')),
  admin_status                TEXT    CHECK (admin_status IN ('suspended', 'blocked')),
  admin_reason                TEXT,
  first_qualifying_deposit_at TEXT,
  clicks                      INTEGER NOT NULL DEFAULT 0,
  created_at                  TEXT    NOT NULL,
  updated_at                  TEXT    NOT NULL
);

-- Who brought each player: one attribution per referred player, never replaced by a later link.
CREATE TABLE IF NOT EXISTS referral_attributions (
  id                INTEGER PRIMARY KEY,
  affiliate_user_id INTEGER NOT NULL REFERENCES users(id),
  referred_user_id  INTEGER NOT NULL UNIQUE REFERENCES users(id),
  referral_code     TEXT    NOT NULL,
  source            TEXT    NOT NULL DEFAULT 'link',
  ip_hash           TEXT,
  status            TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'qualified', 'rejected')),
  reason            TEXT,
  attributed_at     TEXT    NOT NULL,
  CHECK (affiliate_user_id <> referred_user_id)
);
CREATE INDEX IF NOT EXISTS idx_referrals_affiliate ON referral_attributions(affiliate_user_id, attributed_at);

-- One commission per referred player and per deposit, in cents; paid through the wallet ledger.
CREATE TABLE IF NOT EXISTS affiliate_commissions (
  id                  INTEGER PRIMARY KEY,
  affiliate_user_id   INTEGER NOT NULL REFERENCES users(id),
  referred_user_id    INTEGER NOT NULL UNIQUE REFERENCES users(id),
  deposit_tx_id       INTEGER NOT NULL UNIQUE REFERENCES transactions(id),
  deposit_ref         TEXT    NOT NULL UNIQUE,
  deposit_cents       INTEGER NOT NULL CHECK (deposit_cents > 0),
  rate_bps            INTEGER NOT NULL CHECK (rate_bps BETWEEN 0 AND 10000),
  commission_cents    INTEGER NOT NULL CHECK (commission_cents >= 0),
  status              TEXT    NOT NULL CHECK (status IN ('pending', 'approved', 'paid', 'reversed', 'rejected')),
  review_reason       TEXT,
  approved_by         INTEGER REFERENCES users(id),
  approved_at         TEXT,
  paid_by             INTEGER REFERENCES users(id),
  paid_at             TEXT,
  payout_tx_id        INTEGER REFERENCES transactions(id),
  reversed_cents      INTEGER NOT NULL DEFAULT 0,
  created_at          TEXT    NOT NULL,
  updated_at          TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_aff_comm_affiliate ON affiliate_commissions(affiliate_user_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_aff_comm_status ON affiliate_commissions(status, created_at);

-- Monthly affiliate Revenue Share snapshots. Test rows never touch wallet balances.
CREATE TABLE IF NOT EXISTS affiliate_revshare_periods (
  id                    INTEGER PRIMARY KEY,
  affiliate_user_id     INTEGER NOT NULL REFERENCES users(id),
  period                TEXT NOT NULL CHECK (period GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  mode                  TEXT NOT NULL CHECK (mode IN ('test','live')),
  sports_stake_cents    INTEGER NOT NULL DEFAULT 0,
  sports_payout_cents   INTEGER NOT NULL DEFAULT 0,
  casino_stake_cents    INTEGER NOT NULL DEFAULT 0,
  casino_payout_cents   INTEGER NOT NULL DEFAULT 0,
  cost_cents            INTEGER NOT NULL DEFAULT 0,
  ggr_cents             INTEGER NOT NULL DEFAULT 0,
  ngr_cents             INTEGER NOT NULL DEFAULT 0,
  opening_carry_cents   INTEGER NOT NULL DEFAULT 0,
  closing_carry_cents   INTEGER NOT NULL DEFAULT 0,
  commission_cents      INTEGER NOT NULL DEFAULT 0 CHECK (commission_cents >= 0),
  status                TEXT NOT NULL CHECK (status IN ('simulated','pending_approval','approved','paid','cancelled')),
  approved_by           INTEGER REFERENCES users(id),
  approved_at           TEXT,
  paid_by               INTEGER REFERENCES users(id),
  paid_at               TEXT,
  payout_tx_id          INTEGER REFERENCES transactions(id),
  snapshot              TEXT NOT NULL DEFAULT '{}',
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL,
  UNIQUE (affiliate_user_id, period, mode)
);
CREATE INDEX IF NOT EXISTS idx_aff_revshare_period ON affiliate_revshare_periods(period, mode, status);

-- Contractual deductions are explicit and auditable; no unknown supplier cost is guessed.
CREATE TABLE IF NOT EXISTS affiliate_revshare_costs (
  id                INTEGER PRIMARY KEY,
  affiliate_user_id INTEGER NOT NULL REFERENCES users(id),
  period            TEXT NOT NULL,
  cost_cents        INTEGER NOT NULL CHECK (cost_cents >= 0),
  reason            TEXT NOT NULL,
  created_by        INTEGER REFERENCES users(id),
  created_at        TEXT NOT NULL,
  UNIQUE (affiliate_user_id, period)
);
CREATE INDEX IF NOT EXISTS idx_aff_revshare_costs_period ON affiliate_revshare_costs(period, affiliate_user_id);

-- Promotional campaigns (campaigns.js): one email or SMS sent to the players who asked for promotions.
CREATE TABLE IF NOT EXISTS campaigns (
  id            INTEGER PRIMARY KEY,
  channel       TEXT    NOT NULL CHECK (channel IN ('email', 'sms', 'push')),
  segment       TEXT    NOT NULL,
  days          INTEGER,
  subject       TEXT,
  body          TEXT    NOT NULL,
  cta_text      TEXT,
  cta_url       TEXT,
  status        TEXT    NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'sent', 'failed')),
  total         INTEGER NOT NULL DEFAULT 0,
  sent          INTEGER NOT NULL DEFAULT 0,
  failed        INTEGER NOT NULL DEFAULT 0,
  error         TEXT,
  created_by    TEXT,
  created_at    TEXT    NOT NULL,
  finished_at   TEXT
);

-- Telegram channel (telegram.js): the administrator's posts, one row per attempt (sent or failed).
CREATE TABLE IF NOT EXISTS telegram_posts (
  id          INTEGER PRIMARY KEY,
  type        TEXT    NOT NULL,
  title       TEXT    NOT NULL,
  body        TEXT    NOT NULL,
  cta_text    TEXT,
  cta_url     TEXT,
  status      TEXT    NOT NULL,
  message_id  TEXT,
  error       TEXT,
  created_by  TEXT,
  created_at  TEXT    NOT NULL,
  sent_at     TEXT
);
-- The games posted automatically, followed until deleted: sent → live → finished → deleted
-- (or failed, tried again later). One message per game.
-- Instagram content centre (igcontent.js). A run is one analysis (4 a day, or by hand / retry); a post is one
-- banner + caption, from 'pending' (waiting for approval) to 'published' only once Meta confirms it.
CREATE TABLE IF NOT EXISTS ig_runs (
  id          INTEGER PRIMARY KEY,
  slot        TEXT,
  trigger     TEXT    NOT NULL,
  status      TEXT    NOT NULL,
  considered  INTEGER NOT NULL DEFAULT 0,
  created     INTEGER NOT NULL DEFAULT 0,
  analysis    TEXT,
  error       TEXT,
  started_at  TEXT    NOT NULL,
  finished_at TEXT
);
CREATE TABLE IF NOT EXISTS ig_posts (
  id               INTEGER PRIMARY KEY,
  run_id           INTEGER,
  event_id         INTEGER NOT NULL,
  dedupe_key       TEXT    NOT NULL,
  status           TEXT    NOT NULL,
  caption          TEXT    NOT NULL,
  reason           TEXT,
  model            TEXT,
  snapshot         TEXT    NOT NULL,
  image            BLOB,
  image_key        TEXT    NOT NULL UNIQUE,
  format           TEXT    NOT NULL DEFAULT 'feed',
  verify           TEXT,
  kind             TEXT    NOT NULL DEFAULT 'match',
  container_id     TEXT,
  media_id         TEXT,
  permalink        TEXT,
  attempts         INTEGER NOT NULL DEFAULT 0,
  error            TEXT,
  decided_by       TEXT,
  decided_at       TEXT,
  published_at     TEXT,
  created_at       TEXT    NOT NULL,
  updated_at       TEXT    NOT NULL
);
-- One live post per game (its teams and Lisbon day): a rejected / failed / outdated one frees the game again.
CREATE UNIQUE INDEX IF NOT EXISTS idx_ig_posts_dedupe ON ig_posts(dedupe_key) WHERE status IN ('pending', 'publishing', 'published');
CREATE INDEX IF NOT EXISTS idx_ig_posts_status ON ig_posts(status, id);
-- The AI studio (igstudio.js): a conversation with OpenAI that makes promotion images; each assistant turn may
-- carry one generated image (and the check of its texts).
CREATE TABLE IF NOT EXISTS ig_studio_chats (
  id          INTEGER PRIMARY KEY,
  title       TEXT    NOT NULL,
  created_by  TEXT,
  created_at  TEXT    NOT NULL,
  updated_at  TEXT    NOT NULL
);
CREATE TABLE IF NOT EXISTS ig_studio_msgs (
  id          INTEGER PRIMARY KEY,
  chat_id     INTEGER NOT NULL REFERENCES ig_studio_chats(id) ON DELETE CASCADE,
  role        TEXT    NOT NULL,
  text        TEXT    NOT NULL DEFAULT '',
  status      TEXT    NOT NULL DEFAULT 'done',
  format      TEXT,
  prompt      TEXT,
  texts       TEXT,
  caption     TEXT,
  image       BLOB,
  png         BLOB,
  verify      TEXT,
  post_id     INTEGER,
  actor       TEXT,
  created_at  TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ig_studio_msgs_chat ON ig_studio_msgs(chat_id, id);

CREATE TABLE IF NOT EXISTS ig_log (
  id       INTEGER PRIMARY KEY,
  at       TEXT    NOT NULL,
  run_id   INTEGER,
  post_id  INTEGER,
  action   TEXT    NOT NULL,
  actor    TEXT,
  detail   TEXT
);
CREATE INDEX IF NOT EXISTS idx_ig_log_post ON ig_log(post_id, id);

CREATE TABLE IF NOT EXISTS telegram_promos (
  id          INTEGER PRIMARY KEY,
  event_id    INTEGER NOT NULL,
  tier        TEXT,
  status      TEXT    NOT NULL,
  message_id  TEXT,
  error       TEXT,
  signature   TEXT,
  edited_at   TEXT,
  finished_at TEXT,
  delete_at   TEXT,
  created_at  TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_telegram_promos_status ON telegram_promos(status);
-- Suggested tickets (telegram.js): a multiple drawn from the day's games, posted to the channel only
-- (no bet is placed). legs: JSON [{ selectionId, eventId, code, odds, home, away, competition, startTime }].
CREATE TABLE IF NOT EXISTS telegram_tickets (
  id          INTEGER PRIMARY KEY,
  slot        TEXT,
  legs        TEXT    NOT NULL,
  odds_x100   INTEGER NOT NULL,
  stake_cents INTEGER NOT NULL,
  status      TEXT    NOT NULL,
  message_id  TEXT,
  error       TEXT,
  signature   TEXT,
  created_at  TEXT    NOT NULL,
  settled_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_telegram_tickets_slot ON telegram_tickets(slot);

-- Audit trail of the programme (append-only: the triggers refuse changes and deletions).
-- The VIP programme's rewards paid (vip.js): a level reached, the daily refund, the instant rakeback.
CREATE TABLE IF NOT EXISTS vip_claims (
  id           INTEGER PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  kind         TEXT    NOT NULL CHECK (kind IN ('levelup', 'daily', 'instant')),
  ref          TEXT    NOT NULL UNIQUE,
  amount_cents INTEGER NOT NULL,
  base_cents   INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_vip_claims_user ON vip_claims(user_id, kind);

-- The prizes paid by the betting races (races.js): each place of each period once.
CREATE TABLE IF NOT EXISTS race_prizes (
  id           INTEGER PRIMARY KEY,
  ref          TEXT    NOT NULL UNIQUE,
  kind         TEXT    NOT NULL,
  period       TEXT    NOT NULL,
  pos          INTEGER NOT NULL,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  points       INTEGER NOT NULL,
  amount_cents INTEGER NOT NULL,
  created_at   TEXT    NOT NULL
);

-- A BETBY game's 'x' selections: the Betradar market, variant and outcome each came from, so a leg is
-- settled by what it is (betbysettle.js), not by reading its name.
CREATE TABLE IF NOT EXISTS betby_outcomes (
  event_id   INTEGER NOT NULL,
  code       TEXT    NOT NULL,
  market_id  TEXT    NOT NULL,
  variant    TEXT    NOT NULL,
  outcome_id TEXT    NOT NULL,
  PRIMARY KEY (event_id, code)
);

-- WinHouse ↔ BETBY: which BETBY game each WinHouse game is (betbylink.js), and the team names learned.
CREATE TABLE IF NOT EXISTS betby_links (
  event_id   INTEGER PRIMARY KEY,
  betby_id   TEXT    NOT NULL,
  swapped    INTEGER NOT NULL DEFAULT 0,
  how        TEXT,
  score      REAL,
  created_at TEXT    NOT NULL
);
CREATE TABLE IF NOT EXISTS betby_names (
  sport      TEXT    NOT NULL,
  ours       TEXT    NOT NULL,
  theirs     TEXT    NOT NULL,
  hits       INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT    NOT NULL,
  PRIMARY KEY (sport, ours)
);

CREATE TABLE IF NOT EXISTS affiliate_audit (
  id            INTEGER PRIMARY KEY,
  actor_user_id INTEGER,
  action        TEXT    NOT NULL,
  entity_type   TEXT    NOT NULL,
  entity_id     TEXT,
  result        TEXT    NOT NULL,
  metadata      TEXT,
  created_at    TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_aff_audit_entity ON affiliate_audit(entity_type, entity_id);
CREATE TRIGGER IF NOT EXISTS affiliate_audit_no_update BEFORE UPDATE ON affiliate_audit BEGIN SELECT RAISE(ABORT, 'affiliate_audit is append-only'); END;
CREATE TRIGGER IF NOT EXISTS affiliate_audit_no_delete BEFORE DELETE ON affiliate_audit BEGIN SELECT RAISE(ABORT, 'affiliate_audit is append-only'); END;
`;

export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  migrate(db);
  cacheStatements(db);
  return db;
}

/**
 * Statements are compiled once and reused: the code prepares its SQL where it runs it (in the feed's
 * loops over thousands of games, on every request), and compiling costs more than running. The most
 * recently used 1000 are kept (SQL built with varying parts would otherwise pile up).
 */
function cacheStatements(db, max = 1000) {
  const prepare = db.prepare.bind(db);
  const cache = new Map();
  db.prepare = (sql) => {
    let stmt = cache.get(sql);
    if (stmt) cache.delete(sql);
    else stmt = prepare(sql);
    cache.set(sql, stmt);
    if (cache.size > max) cache.delete(cache.keys().next().value);
    return stmt;
  };
}

/** Additive migrations for databases created by earlier versions. */
function migrate(db) {
  // Manual affiliate attribution: preserve the original attribution date while allowing an audited effective date.
  const attributionCols = new Set(db.prepare('PRAGMA table_info(referral_attributions)').all().map((c) => c.name));
  if (!attributionCols.has('effective_from')) {
    db.exec('ALTER TABLE referral_attributions ADD COLUMN effective_from TEXT');
    db.exec('UPDATE referral_attributions SET effective_from = attributed_at WHERE effective_from IS NULL');
  }
  // Credit-card support widens the CHECK constraint without losing existing deposits.
  const eupagoSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'eupago_payments'").get()?.sql || '';
  if (eupagoSql && !eupagoSql.includes("'cartao'")) rebuildKeeping(db, 'eupago_payments');
  const pay = new Set(db.prepare('PRAGMA table_info(stripe_payments)').all().map((c) => c.name));
  for (const c of ['method', 'entity', 'reference', 'expires_at']) if (!pay.has(c)) db.exec(`ALTER TABLE stripe_payments ADD COLUMN ${c} TEXT`);
  const cols = new Set(db.prepare('PRAGMA table_info(events)').all().map((c) => c.name));
  // Events imported from an external data feed: where they came from and their id there.
  if (!cols.has('source')) db.exec("ALTER TABLE events ADD COLUMN source TEXT NOT NULL DEFAULT 'manual'");
  if (!cols.has('external_id')) db.exec('ALTER TABLE events ADD COLUMN external_id TEXT');
  if (!cols.has('odds_next_at')) db.exec('ALTER TABLE events ADD COLUMN odds_next_at TEXT');
  // Provider team ids, used for the club badges served by the provider's image proxy.
  if (!cols.has('home_team_ext')) db.exec('ALTER TABLE events ADD COLUMN home_team_ext TEXT');
  if (!cols.has('league_ext')) db.exec('ALTER TABLE events ADD COLUMN league_ext TEXT');
  if (!cols.has('away_team_ext')) db.exec('ALTER TABLE events ADD COLUMN away_team_ext TEXT');
  // When the current in-play price was received (live odds over the provider's WebSocket).
  if (!cols.has('live_odds_at')) db.exec('ALTER TABLE events ADD COLUMN live_odds_at TEXT');
  // When the provider first reported the match postponed (voided after 48 h without a new date).
  if (!cols.has('postponed_at')) db.exec('ALTER TABLE events ADD COLUMN postponed_at TEXT');
  if (!cols.has('home_country')) db.exec('ALTER TABLE events ADD COLUMN home_country TEXT');
  if (!cols.has('away_country')) db.exec('ALTER TABLE events ADD COLUMN away_country TEXT');
  // Live scoreboard details that do not fit the score/clock columns (tennis: set, point, server).
  if (!cols.has('live_detail')) db.exec('ALTER TABLE events ADD COLUMN live_detail TEXT');
  if (!cols.has('reg_home_score')) db.exec('ALTER TABLE events ADD COLUMN reg_home_score INTEGER');
  if (!cols.has('reg_away_score')) db.exec('ALTER TABLE events ADD COLUMN reg_away_score INTEGER');
  // Tennis: games won over every set (games markets) and whether the match ended in a retirement.
  if (!cols.has('home_games')) db.exec('ALTER TABLE events ADD COLUMN home_games INTEGER');
  if (!cols.has('away_games')) db.exec('ALTER TABLE events ADD COLUMN away_games INTEGER');
  if (!cols.has('retired')) db.exec('ALTER TABLE events ADD COLUMN retired INTEGER NOT NULL DEFAULT 0');
  // Score per period ([[home, away], …]: games per set in tennis, goals per half in football), for
  // the period markets; ht_home / ht_away hold the football half-time score seen in play.
  if (!cols.has('period_scores')) db.exec('ALTER TABLE events ADD COLUMN period_scores TEXT');
  if (!cols.has('ht_home')) db.exec('ALTER TABLE events ADD COLUMN ht_home INTEGER');
  if (!cols.has('ht_away')) db.exec('ALTER TABLE events ADD COLUMN ht_away INTEGER');
  // Second odds source (PropLine): when its in-play price was last confirmed, and when the score
  // last changed (a price must be newer than the last goal to be offered in play).
  if (!cols.has('pl_live_at')) db.exec('ALTER TABLE events ADD COLUMN pl_live_at TEXT');
  if (!cols.has('score_at')) db.exec('ALTER TABLE events ADD COLUMN score_at TEXT');
  // WinHouse: last time seen in a list, last clock minute, when it left the live list, ice-hockey
  // overtime seen; review_reason sends a match to the operator (Admin → Liquidação).
  for (const [c, type] of [['wh_seen_at', 'TEXT'], ['wh_minute', 'REAL'], ['wh_missing_since', 'TEXT'], ['wh_overtime', 'INTEGER NOT NULL DEFAULT 0'], ['review_reason', 'TEXT'],
    // Red cards of each side in play (from the match tracker), for the event cards.
    ['red_home', 'INTEGER'], ['red_away', 'INTEGER'], ['cards_at', 'TEXT'],
    // The tracker's corners, yellow cards and shots on target ({ corners: [h, a], …, minute, final }): they settle those markets.
    ['match_stats', 'TEXT'],
    // BETBY football in play: the game's timeline (score, corners, cards at each change, with the clock),
    // so markets by minute, the Nth goal / corner, races and halves settle by themselves.
    ['bb_ticks', 'TEXT']]) {
    if (!cols.has(c)) db.exec(`ALTER TABLE events ADD COLUMN ${c} ${type}`);
  }

  // Markets beyond 1X2: selections gain a market column (the table is rebuilt, keeping ids so
  // bet legs stay linked) and bet legs record the market they were placed on.
  // Casino free spins counted as spins, each played at the game's own bet: the spins left, what they
  // won (paid as real money when they end) and each game's bet.
  const fsCols = new Set(db.prepare('PRAGMA table_info(casino_spins)').all().map((c) => c.name));
  if (!fsCols.has('won_cents')) db.exec('ALTER TABLE casino_spins ADD COLUMN won_cents INTEGER');
  if (!fsCols.has('game_bets')) db.exec('ALTER TABLE casino_spins ADD COLUMN game_bets TEXT');
  if (!fsCols.has('spins_left')) db.exec('ALTER TABLE casino_spins ADD COLUMN spins_left INTEGER');
  // The game the player picked among the eligible ones (only that one afterwards), and for a
  // Palace game the money put on the player's free-spins casino account (null: not there).
  if (!fsCols.has('chosen_game')) db.exec('ALTER TABLE casino_spins ADD COLUMN chosen_game INTEGER');
  // A Palace game picked for free spins is played on BigBang's copy of it (the fixed bet enforced there).
  if (!fsCols.has('play_game')) db.exec('ALTER TABLE casino_spins ADD COLUMN play_game INTEGER');
  if (!fsCols.has('palace_cents')) db.exec('ALTER TABLE casino_spins ADD COLUMN palace_cents INTEGER');
  // Palace: whether the last fall of that balance may still have its win to come, and when it last moved.
  if (!fsCols.has('palace_pending')) db.exec('ALTER TABLE casino_spins ADD COLUMN palace_pending INTEGER');
  if (!fsCols.has('palace_at')) db.exec('ALTER TABLE casino_spins ADD COLUMN palace_at TEXT');
  // When the player last bet above the free spins' fixed bet (the game page warns them).
  if (!fsCols.has('bet_warn_at')) db.exec('ALTER TABLE casino_spins ADD COLUMN bet_warn_at TEXT');
  // Free Spins promotions (fspromos.js): the promotion a grant came from and a copy of its terms when
  // granted (later edits never change a grant), a suspension, and the winnings waiting on an approved
  // conversion rule (pending → converted to real money, or forfeited when its time runs out).
  for (const [c, type] of [['promotion_id', 'INTEGER'], ['conversion', 'TEXT'], ['suspended_at', 'TEXT'], ['pending_cents', 'INTEGER NOT NULL DEFAULT 0'],
    ['wager_required_cents', 'INTEGER'], ['wager_done_cents', 'INTEGER NOT NULL DEFAULT 0'], ['wager_until', 'TEXT'], ['wager_status', 'TEXT'], ['converted_cents', 'INTEGER NOT NULL DEFAULT 0']]) {
    if (!fsCols.has(c)) db.exec(`ALTER TABLE casino_spins ADD COLUMN ${c} ${type}`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS fs_promotions (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT, terms TEXT,
    spins INTEGER NOT NULL CHECK (spins > 0), spin_value_cents INTEGER NOT NULL CHECK (spin_value_cents > 0), games TEXT NOT NULL,
    starts_at TEXT, ends_at TEXT, validity_days INTEGER NOT NULL DEFAULT 7, max_uses INTEGER, max_per_user INTEGER NOT NULL DEFAULT 1,
    eligibility TEXT NOT NULL DEFAULT '{}', conversion TEXT NOT NULL DEFAULT '{"type":"none"}',
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'available', 'suspended', 'cancelled', 'ended')),
    created_by INTEGER, created_at TEXT NOT NULL, updated_by INTEGER, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS fs_promotion_history (
    id INTEGER PRIMARY KEY, promotion_id INTEGER NOT NULL REFERENCES fs_promotions(id), admin_id INTEGER, action TEXT NOT NULL, changes TEXT, created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_fs_promo_history ON fs_promotion_history(promotion_id, id);
  -- Free Spins technical history (append-only): every grant, spin, refused bet, win, rollback,
  -- conversion step and end. A provider transaction is recorded once per action (no double debit,
  -- credit or wagering count).
  CREATE TABLE IF NOT EXISTS fs_audit (
    id INTEGER PRIMARY KEY, spins_id INTEGER, user_id INTEGER NOT NULL, action TEXT NOT NULL, tx_id TEXT, round_id TEXT,
    cents INTEGER NOT NULL DEFAULT 0, spins_left INTEGER, detail TEXT, created_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_fs_audit_tx ON fs_audit(action, tx_id) WHERE tx_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_fs_audit_spins ON fs_audit(spins_id, id);
  CREATE INDEX IF NOT EXISTS idx_fs_audit_user ON fs_audit(user_id, id);`);

  // A ticket settled by hand in the admin (its legs decided one by one): who, when and why.
  const manualCols = new Set(db.prepare('PRAGMA table_info(bets)').all().map((c) => c.name));
  // Multiple boost (promotions.js accaBoost): the % promised when placed, and what it paid.
  // Early payout promised when placed: the goals of lead that pay a pre-match 1X2 pick (null: not eligible).
  for (const [c, type] of [['boost_pct', 'INTEGER NOT NULL DEFAULT 0'], ['boost_cents', 'INTEGER NOT NULL DEFAULT 0'], ['early_goals', 'INTEGER']]) {
    if (!manualCols.has(c)) db.exec(`ALTER TABLE bets ADD COLUMN ${c} ${type}`);
  }
  for (const [c, type] of [['manual_by', 'INTEGER'], ['manual_at', 'TEXT'], ['manual_note', 'TEXT']]) {
    if (!manualCols.has(c)) db.exec(`ALTER TABLE bets ADD COLUMN ${c} ${type}`);
  }

  const selCols = new Set(db.prepare('PRAGMA table_info(selections)').all().map((c) => c.name));
  if (!selCols.has('market')) {
    rebuild(db, 'selections', `INSERT INTO selections (id, event_id, market, code, odds_x100, active)
      SELECT id, event_id, '1x2', code, odds_x100, active FROM selections_old`);
  }
  // Match-winner market for other sports ('ml') and tennis handicaps / games totals: the market
  // CHECK is widened by a rebuild.
  const selSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'selections'").get()?.sql || '';
  if (!selSql.includes("'x'")) {
    rebuild(db, 'selections', `INSERT INTO selections (id, event_id, market, code, odds_x100, active)
      SELECT id, event_id, market, code, odds_x100, active FROM selections_old`);
  }
  // Which source priced a selection: NULL = the main provider (Bzzoiro), 'pl' = PropLine. Each
  // source only closes its own prices; a goal or the kick-off closes everything.
  if (!new Set(db.prepare('PRAGMA table_info(selections)').all().map((c) => c.name)).has('src')) {
    db.exec('ALTER TABLE selections ADD COLUMN src TEXT');
  }
  // When a (non-main) line stopped being offered: kept a while before it is removed, so a bet slip built
  // just before a line shift still finds it and closes cleanly instead of failing with "doesn't exist".
  if (!new Set(db.prepare('PRAGMA table_info(selections)').all().map((c) => c.name)).has('closed_at')) {
    db.exec('ALTER TABLE selections ADD COLUMN closed_at TEXT');
  }
  // Provider event ids matched to our events (PropLine has its own ids and team spellings).
  db.exec(`CREATE TABLE IF NOT EXISTS provider_links (
    provider TEXT NOT NULL, provider_event_id TEXT NOT NULL, event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    sport_key TEXT NOT NULL, swapped INTEGER NOT NULL DEFAULT 0, matched_at TEXT NOT NULL,
    PRIMARY KEY (provider, provider_event_id)
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_provider_links_event ON provider_links(event_id)');
  const legCols = new Set(db.prepare('PRAGMA table_info(bet_legs)').all().map((c) => c.name));
  if (!legCols.has('market')) db.exec("ALTER TABLE bet_legs ADD COLUMN market TEXT NOT NULL DEFAULT '1x2'");
  // Early payout (promotions.js earlyPayout): the leg was paid as won before the end (its team led by N goals).
  if (!legCols.has('early')) db.exec('ALTER TABLE bet_legs ADD COLUMN early INTEGER NOT NULL DEFAULT 0');
  // Instagram content: each post's format ('feed' 4:5 post, 'story' 9:16) — posts made before it were feed posts.
  const igCols = new Set(db.prepare('PRAGMA table_info(ig_posts)').all().map((c) => c.name));
  if (!igCols.has('format')) db.exec("ALTER TABLE ig_posts ADD COLUMN format TEXT NOT NULL DEFAULT 'feed'");
  // The check of a poster OpenAI drew: { ok, problems, attempts, design } — not ok blocks its approval.
  if (!igCols.has('verify')) db.exec('ALTER TABLE ig_posts ADD COLUMN verify TEXT');
  // 'match' (a game's poster) or 'promo' (an image made in the AI studio: no game, no odds to re-check).
  if (!igCols.has('kind')) db.exec("ALTER TABLE ig_posts ADD COLUMN kind TEXT NOT NULL DEFAULT 'match'");
  // An Early Win pick (its own, lower price): paid as won once its team leads by this many goals. Open tickets
  // from before it (Early Win on the plain 1X2 price, the goals kept on the bet) carry it over to their legs.
  if (!legCols.has('early_goals')) {
    db.exec('ALTER TABLE bet_legs ADD COLUMN early_goals INTEGER');
    db.exec(`UPDATE bet_legs SET early_goals = (SELECT b.early_goals FROM bets b WHERE b.id = bet_legs.bet_id)
      WHERE status = 'open' AND market = '1x2' AND code IN ('1', '2')
        AND bet_id IN (SELECT id FROM bets WHERE status = 'open' AND early_goals IS NOT NULL)`);
  }

  // Casino (aggregator Agent API): the player's code there.
  const userCols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
  // Risk management (risk.js): the player's profile (null = normal) and the operator's note.
  if (!userCols.has('risk_profile')) db.exec('ALTER TABLE users ADD COLUMN risk_profile TEXT');
  if (!userCols.has('risk_note')) db.exec('ALTER TABLE users ADD COLUMN risk_note TEXT');
  // Sanctions screening (sanctions.js): 'clear' / 'hit' (a match waiting for the operator) /
  // 'confirmed'; and the player's own declaration of being a politically exposed person.
  if (!userCols.has('sanctions_status')) db.exec('ALTER TABLE users ADD COLUMN sanctions_status TEXT');
  if (!userCols.has('pep_declared')) db.exec('ALTER TABLE users ADD COLUMN pep_declared INTEGER');
  db.exec(`CREATE TABLE IF NOT EXISTS sanctions_list (id INTEGER PRIMARY KEY, source TEXT NOT NULL, ref TEXT NOT NULL, name TEXT NOT NULL, words TEXT NOT NULL, births TEXT)`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_sanctions_list_source ON sanctions_list (source)');
  db.exec(`CREATE TABLE IF NOT EXISTS sanctions_sources (source TEXT PRIMARY KEY, people INTEGER NOT NULL, names INTEGER NOT NULL, updated_at TEXT, error TEXT)`);
  db.exec(`CREATE TABLE IF NOT EXISTS sanctions_hits (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), source TEXT NOT NULL, ref TEXT NOT NULL,
    listed_name TEXT NOT NULL, listed_births TEXT, strength TEXT NOT NULL, status TEXT NOT NULL, decided_by INTEGER, decided_at TEXT, created_at TEXT NOT NULL)`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_sanctions_hits_user ON sanctions_hits (user_id, status)');
  db.exec(`CREATE TABLE IF NOT EXISTS risk_events (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL, detail TEXT NOT NULL,
    event_id INTEGER, admin_id INTEGER, created_at TEXT NOT NULL)`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_risk_events_user ON risk_events (user_id, created_at)');
  // BETBY's full market lists of the games more than 2 days ahead (betbyfeed.js), kept across restarts: those
  // games show only with them (the feed sends them with no price), and BETBY rate-limits asking again.
  db.exec('CREATE TABLE IF NOT EXISTS betby_full (external_id TEXT PRIMARY KEY, at INTEGER NOT NULL, markets TEXT NOT NULL)');
  if (!userCols.has('casino_user_code')) db.exec('ALTER TABLE users ADD COLUMN casino_user_code INTEGER');
  // When the player last answered "receive promotions?" (a "not now" is asked again 30 days later).
  if (!userCols.has('promo_asked_at')) db.exec('ALTER TABLE users ADD COLUMN promo_asked_at TEXT');
  // The player's emblem (profile picture), drawn at random on sign-up: 'robo' or 'hood'.
  if (!userCols.has('avatar')) db.exec('ALTER TABLE users ADD COLUMN avatar TEXT');
  // Administrators' two-step sign-in (totp.js): the authenticator app's secret, and whether it is on.
  if (!userCols.has('totp_secret')) db.exec('ALTER TABLE users ADD COLUMN totp_secret TEXT');
  if (!userCols.has('totp_on')) db.exec('ALTER TABLE users ADD COLUMN totp_on INTEGER NOT NULL DEFAULT 0');
  // An administrator's access: NULL = the whole technical panel (/admin); 'ops' = the operations panel only
  // (/operacao: players, bets, settlement, risk, withdrawals, promotions, campaigns, affiliates, Telegram).
  if (!userCols.has('admin_scope')) db.exec('ALTER TABLE users ADD COLUMN admin_scope TEXT');
  // Email confirmation: new accounts verify their email before depositing. Existing accounts are
  // grandfathered as verified so they are never locked out.
  if (!userCols.has('email_verified')) { db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0'); db.exec('UPDATE users SET email_verified = 1'); }
  if (!userCols.has('email_code')) db.exec('ALTER TABLE users ADD COLUMN email_code TEXT');
  if (!userCols.has('email_code_at')) db.exec('ALTER TABLE users ADD COLUMN email_code_at TEXT');
  // Withdrawals paid through Revolut: where the payout is (processing / paid / failed), its
  // Revolut transaction and why it failed.
  const wdCols = new Set(db.prepare('PRAGMA table_info(withdrawals)').all().map((c) => c.name));
  for (const [c, type] of [['payout_status', 'TEXT'], ['payout_ref', 'TEXT'], ['payout_error', 'TEXT'], ['paid_at', 'TEXT']]) {
    if (!wdCols.has(c)) db.exec(`ALTER TABLE withdrawals ADD COLUMN ${c} ${type}`);
  }
  if (!userCols.has('casino_fs_code')) db.exec('ALTER TABLE users ADD COLUMN casino_fs_code INTEGER');
  // Single wallet: 1 while the player's balance is in the casino (a game is open).
  if (!userCols.has('casino_active')) db.exec('ALTER TABLE users ADD COLUMN casino_active INTEGER NOT NULL DEFAULT 0');
  // Admin panel: free-bet wallet, ban, identity verification (KYC) state.
  if (!userCols.has('freebet_cents')) db.exec('ALTER TABLE users ADD COLUMN freebet_cents INTEGER NOT NULL DEFAULT 0');
  if (!userCols.has('banned_at')) db.exec('ALTER TABLE users ADD COLUMN banned_at TEXT');
  if (!userCols.has('kyc_status')) db.exec("ALTER TABLE users ADD COLUMN kyc_status TEXT NOT NULL DEFAULT 'not_submitted'");
  // Profile: bank details for withdrawals, tax number, account preferences (JSON).
  for (const c of ['nif', 'iban', 'iban_name', 'prefs']) if (!userCols.has(c)) db.exec(`ALTER TABLE users ADD COLUMN ${c} TEXT`);
  // Sign-up identity: nationality, profession, country of residence, full address, postal code and
  // the citizen card / passport number.
  for (const c of ['nationality', 'profession', 'country', 'address', 'postal_code', 'id_number']) if (!userCols.has(c)) db.exec(`ALTER TABLE users ADD COLUMN ${c} TEXT`);
  // Promotions: blocked by the administrator (abuse); responsible-gaming limits (JSON, see limits.js).
  if (!userCols.has('promo_blocked')) db.exec('ALTER TABLE users ADD COLUMN promo_blocked INTEGER NOT NULL DEFAULT 0');
  if (!userCols.has('limits')) db.exec('ALTER TABLE users ADD COLUMN limits TEXT');
  // Players brought from the previous platform (Bet62Novo): their id there (a second import skips
  // them), and whether they had won a bet after their last deposit there (the withdrawal rule).
  if (!userCols.has('novo_id')) db.exec('ALTER TABLE users ADD COLUMN novo_id INTEGER');
  if (!userCols.has('novo_can_withdraw')) db.exec('ALTER TABLE users ADD COLUMN novo_can_withdraw INTEGER NOT NULL DEFAULT 0');
  // The player's customer at Revolut Merchant (their saved cards live there).
  if (!userCols.has('revolut_customer_id')) db.exec('ALTER TABLE users ADD COLUMN revolut_customer_id TEXT');
  // How each bet was paid for (real / bonus / free bet) and what of its payout was real money.
  const betCols = new Set(db.prepare('PRAGMA table_info(bets)').all().map((c) => c.name));
  // The link a player shares a ticket by (#/b/<token>): made the first time it is shared.
  if (!betCols.has('share_token')) db.exec('ALTER TABLE bets ADD COLUMN share_token TEXT');
  // Where a bet was built: 'acca' (Apostas vencedoras) or 'combo' (Construa o seu ganho); null for the player's own picks.
  if (!betCols.has('origin')) db.exec('ALTER TABLE bets ADD COLUMN origin TEXT');
  // The price boost of a "Melhores escolhas" card, in % (already in the bet's odds; shown on the ticket).
  if (!betCols.has('pick_pct')) db.exec('ALTER TABLE bets ADD COLUMN pick_pct INTEGER NOT NULL DEFAULT 0');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_bets_share ON bets(share_token)');
  for (const [c, type] of [['real_stake_cents', 'INTEGER'], ['bonus_stake_cents', 'INTEGER NOT NULL DEFAULT 0'], ['freebet_stake_cents', 'INTEGER NOT NULL DEFAULT 0'],
    ['bonus_id', 'INTEGER'], ['freebet_id', 'INTEGER'], ['protected', 'INTEGER NOT NULL DEFAULT 0'], ['real_payout_cents', 'INTEGER']]) {
    if (!betCols.has(c)) db.exec(`ALTER TABLE bets ADD COLUMN ${c} ${type}`);
  }
  // A deposit made with the player's consent to a deposit bonus (1) or declining it (0).
  if (!pay.has('promo_opt')) db.exec('ALTER TABLE stripe_payments ADD COLUMN promo_opt INTEGER NOT NULL DEFAULT 1');
  // Free-bet balance given by the administrator before free bets were tokens: moved to a token.
  const legacy = db.prepare('SELECT id, freebet_cents FROM users WHERE freebet_cents > 0').all();
  for (const u of legacy) {
    db.prepare(`INSERT OR IGNORE INTO freebets (user_id, amount_cents, source, ref, expires_at, created_at) VALUES (?, ?, 'admin', ?, ?, ?)`)
      .run(u.id, u.freebet_cents, `legacy:${u.id}`, new Date(Date.now() + 30 * 86_400_000).toISOString(), new Date().toISOString());
    db.prepare('UPDATE users SET freebet_cents = 0 WHERE id = ?').run(u.id);
  }
  // Active sessions list: which browser / device opened each one.
  const sessCols = new Set(db.prepare('PRAGMA table_info(sessions)').all().map((c) => c.name));
  if (!sessCols.has('user_agent')) db.exec('ALTER TABLE sessions ADD COLUMN user_agent TEXT');
  // A hash of the address a session was opened from (affiliate fraud signals; never the address itself).
  if (!sessCols.has('ip_hash')) db.exec('ALTER TABLE sessions ADD COLUMN ip_hash TEXT');

  // Ledger types for casino transfers and admin adjustments. SQLite cannot alter a CHECK, so older databases get the
  // table rebuilt with the same rows.
  // Bet builder bets (several legs on one match).
  // Bet builder bets and cashed-out bets ('cashout'): the bets table is rebuilt with every column it has.
  const betsSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'bets'").get()?.sql || '';
  if (betsSql && (!betsSql.includes("'builder'") || !betsSql.includes("'cashout'"))) rebuildKeeping(db, 'bets');
  // Campaigns sent as notifications on the phone (push.js) too.
  const campSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'campaigns'").get()?.sql || '';
  if (campSql && !campSql.includes("'push'")) rebuildKeeping(db, 'campaigns');
  const txSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'transactions'").get()?.sql || '';
  if (!txSql.includes("'affiliate_commission'") || !txSql.includes("'race_prize'")) {
    rebuild(db, 'transactions', `INSERT INTO transactions (id, user_id, type, amount_cents, balance_after_cents, description, ref, created_at)
      SELECT id, user_id, type, amount_cents, balance_after_cents, description, ref, created_at FROM transactions_old`);
  }

  // Upgrade earlier Revenue Share tables to the full approval lifecycle without losing snapshots.
  const revshareSql = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'affiliate_revshare_periods'").get()?.sql || '';
  if (revshareSql && (!revshareSql.includes("'pending_approval'") || !revshareSql.includes("'cancelled'"))) {
    rebuildKeeping(db, 'affiliate_revshare_periods');
  }
  const revshareCols = new Set(db.prepare('PRAGMA table_info(affiliate_revshare_periods)').all().map((c) => c.name));
  for (const [c, type] of [['approved_by', 'INTEGER REFERENCES users(id)'], ['approved_at', 'TEXT'], ['paid_by', 'INTEGER REFERENCES users(id)'], ['paid_at', 'TEXT'], ['payout_tx_id', 'INTEGER REFERENCES transactions(id)']]) {
    if (!revshareCols.has(c)) db.exec(`ALTER TABLE affiliate_revshare_periods ADD COLUMN ${c} ${type}`);
  }

  // Per-affiliate commission model (first-deposit vs Revenue Share): existing profiles keep earning
  // through the model they were already on.
  const affProfileCols = new Set(db.prepare('PRAGMA table_info(affiliate_profiles)').all().map((c) => c.name));
  if (!affProfileCols.has('model')) db.exec("ALTER TABLE affiliate_profiles ADD COLUMN model TEXT NOT NULL DEFAULT 'first_deposit'");
  // Opt-in affiliate enrolment: a profile is only a real affiliate (earns, is listed, recruits) when the
  // operator enrols it. enrolled_at NULL = latent profile (a player who opened the section) but not an
  // affiliate. Existing profiles become NULL on this migration, so the operator re-picks who takes part.
  if (!affProfileCols.has('enrolled_at')) db.exec('ALTER TABLE affiliate_profiles ADD COLUMN enrolled_at TEXT');
  // An affiliate's withdrawals: held until the operator releases them (withdrawrules.js).
  if (!affProfileCols.has('withdraw_ok')) db.exec('ALTER TABLE affiliate_profiles ADD COLUMN withdraw_ok INTEGER NOT NULL DEFAULT 0');
  if (!affProfileCols.has('enrolled_by')) db.exec('ALTER TABLE affiliate_profiles ADD COLUMN enrolled_by INTEGER');

  // Monthly affiliate Revenue Share: immutable financial snapshots by affiliate / month / mode.
  db.exec(`
    CREATE TABLE IF NOT EXISTS affiliate_revshare_periods (
      id INTEGER PRIMARY KEY,
      affiliate_user_id INTEGER NOT NULL REFERENCES users(id),
      period TEXT NOT NULL,
      mode TEXT NOT NULL CHECK (mode IN ('test','live')),
      sports_stake_cents INTEGER NOT NULL DEFAULT 0,
      sports_payout_cents INTEGER NOT NULL DEFAULT 0,
      casino_stake_cents INTEGER NOT NULL DEFAULT 0,
      casino_payout_cents INTEGER NOT NULL DEFAULT 0,
      cost_cents INTEGER NOT NULL DEFAULT 0,
      ggr_cents INTEGER NOT NULL DEFAULT 0,
      ngr_cents INTEGER NOT NULL DEFAULT 0,
      opening_carry_cents INTEGER NOT NULL DEFAULT 0,
      closing_carry_cents INTEGER NOT NULL DEFAULT 0,
      commission_cents INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK (status IN ('simulated','pending_approval','approved','paid','cancelled')),
      approved_by INTEGER REFERENCES users(id), approved_at TEXT, paid_by INTEGER REFERENCES users(id), paid_at TEXT,
      payout_tx_id INTEGER REFERENCES transactions(id),
      snapshot TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (affiliate_user_id, period, mode)
    );
    CREATE INDEX IF NOT EXISTS idx_aff_revshare_period ON affiliate_revshare_periods(mode, period, status);
    CREATE TABLE IF NOT EXISTS affiliate_revshare_costs (
      id INTEGER PRIMARY KEY,
      affiliate_user_id INTEGER NOT NULL REFERENCES users(id),
      period TEXT NOT NULL,
      cost_cents INTEGER NOT NULL CHECK (cost_cents >= 0),
      reason TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL,
      UNIQUE (affiliate_user_id, period)
    );
  `);
  
}

/** rebuild() copying every column the old table and the new definition have in common. */
function rebuildKeeping(db, table) {
  const before = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  // The new definition's columns: read from SCHEMA through a scratch in-memory table.
  const def = SCHEMA.match(new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`))?.[1] || '';
  const after = def.split('\n').map((l) => /^\s{2}([a-z_]+)\s/.exec(l)?.[1]).filter(Boolean);
  const cols = before.filter((c) => after.includes(c)).join(', ');
  rebuild(db, table, `INSERT INTO ${table} (${cols}) SELECT ${cols} FROM ${table}_old`);
}

/** Recreates a table from SCHEMA (to change constraints SQLite cannot ALTER), copying its rows. */
function rebuild(db, table, copySql) {
  db.exec('PRAGMA foreign_keys = OFF');
  // Keep other tables' foreign keys pointing at the name, not at the renamed old table.
  db.exec('PRAGMA legacy_alter_table = ON');
  db.exec('BEGIN');
  try {
    db.exec(`ALTER TABLE ${table} RENAME TO ${table}_old`);
    // Indexes keep their names across a rename; drop them so SCHEMA can recreate them.
    for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = ? AND sql IS NOT NULL").all(`${table}_old`)) {
      db.exec(`DROP INDEX ${name}`);
    }
    db.exec(SCHEMA);
    db.exec(copySql);
    db.exec(`DROP TABLE ${table}_old`);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.exec('PRAGMA legacy_alter_table = OFF');
    db.exec('PRAGMA foreign_keys = ON');
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_events_external ON events(source, external_id) WHERE external_id IS NOT NULL');
}

/** Runs fn inside a write transaction; rolls back if it throws. Must not be nested. */
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export const nowIso = () => new Date().toISOString();

/** A setting saved in the admin, or `fallback` when none is saved. */
export function getSetting(db, key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return fallback; }
}

export function setSetting(db, key, value) {
  db.prepare('INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at')
    .run(key, JSON.stringify(value), new Date().toISOString());
}

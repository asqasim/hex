-- Accounts (guests and Google users), results, reports and analytics.
CREATE TABLE users (
  id           TEXT PRIMARY KEY,
  kind         TEXT NOT NULL,              -- 'guest' | 'google'
  sub          TEXT UNIQUE,                -- Google subject id
  email        TEXT,
  name         TEXT NOT NULL,
  country      TEXT DEFAULT '',
  bio          TEXT DEFAULT '',
  avatar       TEXT DEFAULT 'a0',
  hide_country INTEGER DEFAULT 0,
  rating       INTEGER DEFAULT 1200,
  games        INTEGER DEFAULT 0,
  wins         INTEGER DEFAULT 0,
  streak       INTEGER DEFAULT 0,
  best_streak  INTEGER DEFAULT 0,
  created      INTEGER NOT NULL,
  seen         INTEGER NOT NULL,
  banned_until INTEGER DEFAULT 0,
  ban_reason   TEXT DEFAULT ''
);
CREATE INDEX users_rating ON users(kind, rating DESC);

CREATE TABLE games (
  id      TEXT PRIMARY KEY,
  ts      INTEGER NOT NULL,
  n       INTEGER NOT NULL,
  red     TEXT NOT NULL,
  blue    TEXT NOT NULL,
  winner  INTEGER NOT NULL,                -- 1 red, 2 blue
  ranked  INTEGER NOT NULL,
  moves   TEXT NOT NULL,                   -- comma separated, -1 = swap
  secs    INTEGER NOT NULL
);
CREATE INDEX games_ts ON games(ts);
CREATE INDEX games_red ON games(red, ts);
CREATE INDEX games_blue ON games(blue, ts);

CREATE TABLE reports (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  ts       INTEGER NOT NULL,
  reporter TEXT NOT NULL,
  target   TEXT NOT NULL,
  room     TEXT DEFAULT '',
  reason   TEXT DEFAULT '',
  status   TEXT DEFAULT 'open'
);
CREATE INDEX reports_target ON reports(target, ts);

CREATE TABLE visits (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  ts      INTEGER NOT NULL,
  day     TEXT NOT NULL,
  uid     TEXT,
  ip      TEXT,                            -- raw IP, cleared after 30 days
  ip_hash TEXT,
  country TEXT,
  ua      TEXT,
  ref     TEXT
);
CREATE INDEX visits_day ON visits(day);
CREATE INDEX visits_ts ON visits(ts);

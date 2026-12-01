-- Booth mode: no accounts. Players type first, then leave name/phone/email with their one entry.
-- v1 tables (users, missions, flight_logs) are kept as they are; nothing reads them any more.

CREATE TABLE passages (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  code        VARCHAR(8)  NOT NULL UNIQUE,
  text        TEXT        NOT NULL,
  scene       VARCHAR(8)  NOT NULL,            -- which star-chart plate to draw (SEC-01..SEC-06)
  distance_au INTEGER     NOT NULL CHECK (distance_au > 0)
);

CREATE TABLE entries (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       VARCHAR(40)  NOT NULL,
  phone      VARCHAR(20)  NOT NULL UNIQUE,                 -- one try per person
  email      VARCHAR(254) NOT NULL UNIQUE COLLATE NOCASE,  -- one try per person
  passage_id INTEGER      NOT NULL REFERENCES passages(id),
  score      INTEGER      NOT NULL CHECK (score >= 0),
  wpm        REAL         NOT NULL,
  accuracy   REAL         NOT NULL,
  hull       REAL         NOT NULL CHECK (hull BETWEEN 0 AND 100),
  max_streak INTEGER      NOT NULL,
  status     VARCHAR(12)  NOT NULL CHECK (status IN ('COMPLETED', 'HULL_BREACH')),
  run_token  VARCHAR(120) NOT NULL UNIQUE,                 -- a run ticket can only be cashed once
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX entries_score ON entries (score DESC, created_at ASC);

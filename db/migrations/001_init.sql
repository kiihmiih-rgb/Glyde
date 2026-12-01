-- GLYDE schema v1. SQLite has no ENUM type: CHECK constraints enforce the value sets.

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  callsign      VARCHAR(16)  NOT NULL UNIQUE CHECK (callsign GLOB '[A-Z0-9_]*' AND length(callsign) BETWEEN 3 AND 16),
  email         VARCHAR(254) NOT NULL UNIQUE COLLATE NOCASE,
  password_hash VARCHAR(100) NOT NULL,
  patch_seed    VARCHAR(64)  NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE missions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  sector_code  VARCHAR(8)   NOT NULL UNIQUE,
  title        VARCHAR(80)  NOT NULL,
  difficulty   VARCHAR(10)  NOT NULL CHECK (difficulty IN ('CADET', 'COMMANDER', 'VANGUARD')),
  passage_text TEXT         NOT NULL,
  distance_au  INTEGER      NOT NULL CHECK (distance_au > 0)
);

CREATE TABLE flight_logs (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mission_id      INTEGER NOT NULL REFERENCES missions(id) ON DELETE CASCADE,
  mission_score   INTEGER NOT NULL CHECK (mission_score >= 0),
  thrust_wpm      REAL    NOT NULL,
  hull_integrity  REAL    NOT NULL CHECK (hull_integrity BETWEEN 0 AND 100),
  max_warp_streak INTEGER NOT NULL,
  status          VARCHAR(12) NOT NULL CHECK (status IN ('COMPLETED', 'HULL_BREACH')),
  completed_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX flight_logs_board ON flight_logs (mission_id, mission_score DESC);
CREATE INDEX flight_logs_user  ON flight_logs (user_id);

-- One try per person, enforced at START, not only when a score is saved: otherwise a player could
-- close the tab during a bad run and start over with the same details.
-- phone10 / email_norm are the normalized forms from server/dedupe.ts; UNIQUE makes the database the referee.
-- Staff can free a stuck player (page crashed mid-run) with: npm run allow-retry -- <phone or email>

CREATE TABLE starts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       VARCHAR(40)  NOT NULL,
  phone      VARCHAR(20)  NOT NULL,
  email      VARCHAR(254) NOT NULL,
  phone10    VARCHAR(10)  NOT NULL UNIQUE,
  email_norm VARCHAR(254) NOT NULL UNIQUE,
  passage_id INTEGER      NOT NULL REFERENCES passages(id),
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE entries ADD COLUMN start_id INTEGER REFERENCES starts(id);
CREATE UNIQUE INDEX entries_start ON entries (start_id) WHERE start_id IS NOT NULL;

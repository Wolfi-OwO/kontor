-- What the owner did with a row of the overview. The row itself is not stored: it is rebuilt from reports and GitHub.
CREATE TABLE agent_handled (
    key text PRIMARY KEY,
    state text NOT NULL CHECK (state IN ('checked', 'ignored')),
    handled_at timestamptz NOT NULL DEFAULT now()
);

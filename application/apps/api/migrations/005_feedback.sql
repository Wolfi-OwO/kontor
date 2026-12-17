-- Anonymous product feedback from visitors and testers. No e-mail, no IP, no user id: the table cannot identify anyone.
CREATE TABLE feedback (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at timestamptz NOT NULL DEFAULT now(),
    would_use  boolean NOT NULL,
    reason     text NOT NULL CHECK (length(reason) BETWEEN 5 AND 1000),
    page       text,
    is_demo    boolean NOT NULL DEFAULT false
);

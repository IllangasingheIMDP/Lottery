-- Apply after auth.sql. Draw results are separate from shop inventory records.
BEGIN;

CREATE TABLE IF NOT EXISTS lottery.draw_results (
    board lottery.lottery_category NOT NULL,
    lottery_key text NOT NULL CHECK (lottery_key ~ '^[a-z0-9]+(-[a-z0-9]+)+$'),
    draw_number integer NOT NULL CHECK (draw_number > 0),
    draw_date date NOT NULL,
    details jsonb NOT NULL CHECK (jsonb_typeof(details) = 'object'),
    published_by integer REFERENCES lottery.users (id) ON DELETE SET NULL,
    published_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (board, lottery_key, draw_number)
);

CREATE INDEX IF NOT EXISTS draw_results_date_idx ON lottery.draw_results (draw_date);
CREATE INDEX IF NOT EXISTS draw_results_board_date_idx ON lottery.draw_results (board, draw_date);

COMMIT;

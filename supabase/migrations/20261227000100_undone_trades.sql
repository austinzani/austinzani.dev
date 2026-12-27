-- A trade that was made and then reversed can be marked 'undone'. Every query counts only 'complete' moves,
-- so an undone one disappears everywhere, and the Sleeper sync keeps the mark.
ALTER TABLE public.transaction DROP CONSTRAINT transaction_status_check;
ALTER TABLE public.transaction ADD CONSTRAINT transaction_status_check
  CHECK (status IN ('complete', 'failed', 'undone'));

-- In October 2023 two managers swapped kickers to test trading, and swapped back a day later.
WITH undone AS (
  UPDATE public.transaction SET status = 'undone'
  WHERE year = 2023 AND type = 'trade' AND status = 'complete'
    AND occurred_at IN ('2023-10-18 21:22:57.409+00', '2023-10-19 23:22:26.396+00')
  RETURNING id
), involved AS (
  SELECT side.team_id, count(DISTINCT i.transaction_id) AS trades
  FROM undone u
  JOIN public.transaction_item i ON i.transaction_id = u.id
  CROSS JOIN LATERAL (VALUES (i.from_team_id), (i.to_team_id)) side (team_id)
  WHERE side.team_id IS NOT NULL
  GROUP BY side.team_id
)
UPDATE public.team t SET trades = t.trades - v.trades FROM involved v WHERE t.id = v.team_id;

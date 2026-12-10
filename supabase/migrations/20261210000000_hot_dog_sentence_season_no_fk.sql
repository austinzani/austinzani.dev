-- A Sentence starts the week the regular season ends, but public.season rows
-- are only written when the whole season closes (around Jan 1). Keep
-- hot_dog_sentence.season as a plain year so the Sentence can exist first.
ALTER TABLE public.hot_dog_sentence
  DROP CONSTRAINT IF EXISTS hot_dog_sentence_season_fkey;

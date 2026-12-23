-- Until now anyone holding the site's public key could edit or delete these
-- rows. They become read-only to the public. The server's service role still writes.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['game', 'team', 'season', 'manager', 'high_point',
    'albums_of_the_year', 'top_100_albums', 'music_history'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.%I FROM anon, authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS "Anyone can read" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Anyone can read" ON public.%I FOR SELECT USING (true)', t);
  END LOOP;
END
$$;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.music_history;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.music_history;

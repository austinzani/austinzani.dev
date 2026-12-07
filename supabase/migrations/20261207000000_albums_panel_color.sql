-- Story view panel colour, pulled from each album's cover by
-- scripts/album-panel-colors.mjs. Null falls back to a neutral dark panel.
ALTER TABLE public.albums_of_the_year
  ADD COLUMN IF NOT EXISTS panel_color text
  CHECK (panel_color IS NULL OR panel_color ~ '^#[0-9a-f]{6}$');

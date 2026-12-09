# austinzani.dev

This is the source code for my personal website, [austinzani.dev](https://austinzani.dev). It is built with [Remix](https://remix.run) and [Tailwind CSS](https://tailwindcss.com). I have it deployed to [Vercel](https://vercel.com).  

It is a work in progress and a fun place for me to experiment with new web technologies.

## Environment

Server-side variables (Vercel project settings, or `.env` locally):

- `SUPABASE_URL`, `SUPABASE_ANON_KEY`: the Supabase project. Queries run as the signed-in user so RLS applies.
- `SUPABASE_SERVICE_ROLE_KEY`: server only, never sent to the browser. The Hot Dog Punishment upload page needs it to issue signed upload URLs and confirm uploads; without it that page's uploads fail with a clear error.

The `hot-dogs` bucket allows 500MB videos, so the project's global storage upload limit (Storage settings) must be at least 500MB.

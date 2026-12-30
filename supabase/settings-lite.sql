-- The settings without the call scripts (29 Dec 2026). Safe to run again.
-- Supabase's free plan allows 5 GB of downloads a month. The settings are 111 KB, and 104 KB of that are the call scripts: they were
-- downloaded about 113,000 times in three months, by server functions that never look at a script and by every phone every five minutes.
-- Now everybody reads   settings?select=data:settings_lite,sv:scripts_ver   : the settings without the scripts, and the scripts' version.
-- The website and the phone app keep their own copy of the scripts and fetch them (data->scripts) only when the version has changed.
-- The server functions (supabase/functions) read settings_lite too: run this file before they are deployed.
-- Whoever saves settings must still read the whole "data" first, or the scripts would be lost.
create or replace function public.settings_lite(public.settings) returns jsonb
language sql stable as $$ select $1.data - 'scripts' $$;
create or replace function public.scripts_ver(public.settings) returns text
language sql stable as $$ select md5(($1.data->'scripts')::text) $$;

notify pgrst, 'reload schema';

-- One lead per mobile number (12 Dec 2026, owner's request).
-- The 18 numbers that still had two or more leads were merged by hand on 12 Dec: 21 extra leads were folded
-- into the lead furthest along (Converted > Payment pending > Interested > Follow-up > Contacted > New > Lost,
-- then the one called most, then the most recently updated). Their calls, chats, notes, AI calls, ad clicks,
-- Meta events, team messages and automatic-message enrolments moved to that lead, and a note on it says so.
-- With no duplicates left, the database now refuses a second lead for the same number outright
-- (on top of the checks in no-duplicates.sql):
create unique index if not exists leads_one_per_number on public.leads (phone_key) where length(phone_key) >= 6;

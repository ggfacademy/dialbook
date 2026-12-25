-- Team member photos (already applied to the live project).
-- A small square JPEG (about 160px) stored as a data URL, shown in place of initials.
-- Each person can change their own photo; admins can change anyone's (existing profiles update policy).
alter table public.profiles add column if not exists photo text;
alter table public.profiles drop constraint if exists profiles_photo_ok;
alter table public.profiles add constraint profiles_photo_ok check (
  photo is null or (length(photo) <= 80000 and photo ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')
);
notify pgrst, 'reload schema';

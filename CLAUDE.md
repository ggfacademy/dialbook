# Working on Dialbook Pro

## Shipping changes
- The owner wants code changes shipped without asking: commit to your working branch, open a pull request into `main`, and merge it yourself. Pushing to `main` rebuilds the website and Android app via `.github/workflows/build.yml` (GitHub Pages, custom domain https://dialpro.globalgoldfoundation.com/; the old https://ggfacademy.github.io/dialbook/ forwards there).
- After merging, check that the "Build app and website" run on `main` succeeded.
- Some steps can't be done from GitHub and must be handed to the owner with exact clicks: SQL in the Supabase SQL editor, redeploying Supabase Edge Functions (`supabase/functions/*`, pasted by hand in the dashboard), and anything in Meta, Interakt or Bolna. Say which of these a change needs.

## Live setup
- Supabase project: `yyrovakknsuanlolrlth`. Edge functions: ai, ai-webhook, whatsapp, whatsapp-webhook, leadsources, leads-webhook, kumud-webhook (Kumud Gemstones only, separate Meta app, forwards to the Kumud Order Desk, stores no leads; `/interakt` path forwards Kumud's Interakt webhooks), recordings (plays call recordings from the owner's Dropbox) ("Verify JWT" off for all; each checks auth itself).
- Deployed `whatsapp`, `whatsapp-webhook`, `leads-webhook` and `recordings` are a one-line `import` of the file at a pinned commit on raw.githubusercontent.com (the repo is public), so the live code is exactly the repo's. To update: commit, then deploy the same one-liner with the new commit hash (or paste the whole file in the dashboard).
- Call recordings live in the owner's Dropbox (`/CRM/recordings`, register `recording_archive`), not in Supabase Storage: the free plan allows 1 GB of files. `.github/workflows/recordings.yml` moves new ones every night. Its log is public: print numbers only.
- Posters, pamphlets and payment codes belong to a batch (`training_batches.poster_url` and `designs`), never to a program: MSME makes a new payment page per batch. `supabase/batch-files.sql` replaces functions of older SQL files, so run it again after any file named at its top.
- WhatsApp goes through Interakt, configured as the "Other WhatsApp API" provider. Interakt switches our `whatsapp-webhook` address off after 5 failures in 10 minutes (no 200 within 3 seconds), repeats nothing, and must then be switched on by hand (Interakt → Developer Settings → Webhooks). So that function answers after 1 second at the latest and keeps events while the database is away: never let it answer with an error for a database problem.
- Facebook lead ads: Pages Gold Appraisal Training and Skilldevelopmenttraining.

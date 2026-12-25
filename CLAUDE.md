# Working on Dialbook Pro

## Shipping changes
- The owner wants code changes shipped without asking: commit to your working branch, open a pull request into `main`, and merge it yourself. Pushing to `main` rebuilds the website and Android app via `.github/workflows/build.yml` (GitHub Pages, custom domain https://dialpro.globalgoldfoundation.com/; the old https://ggfacademy.github.io/dialbook/ forwards there).
- After merging, check that the "Build app and website" run on `main` succeeded.
- Some steps can't be done from GitHub and must be handed to the owner with exact clicks: SQL in the Supabase SQL editor, redeploying Supabase Edge Functions (`supabase/functions/*`, pasted by hand in the dashboard), and anything in Meta, Interakt or Bolna. Say which of these a change needs.

## Live setup
- Supabase project: `yyrovakknsuanlolrlth`. Edge functions: ai, ai-webhook, whatsapp, whatsapp-webhook, leadsources, leads-webhook, kumud-webhook (Kumud Gemstones only, separate Meta app, forwards to the Kumud Order Desk, stores no leads; `/interakt` path forwards Kumud's Interakt webhooks) ("Verify JWT" off for all; each checks auth itself).
- Deployed `whatsapp` and `whatsapp-webhook` are a one-line `import` of the file at a pinned commit on raw.githubusercontent.com (the repo is public), so the live code is exactly the repo's. To update: commit, then deploy the same one-liner with the new commit hash (or paste the whole file in the dashboard).
- WhatsApp goes through Interakt, configured as the "Other WhatsApp API" provider.
- Facebook lead ads: Pages Gold Appraisal Training and Skilldevelopmenttraining.

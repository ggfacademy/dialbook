-- 25 Dec 2026: the website moved to https://dialpro.globalgoldfoundation.com/
-- (GitHub Pages custom domain; https://ggfacademy.github.io/dialbook/ forwards there).
-- Applied as migration "custom_domain_dialpro": saved picture/video links and two functions now use the new address.
-- Sent-message history (wa_messages) and the OpenAI conversions log (openai_capi_events) keep the old links as they were.
update public.wa_templates set header_url = replace(header_url, 'https://ggfacademy.github.io/dialbook/', 'https://dialpro.globalgoldfoundation.com/') where header_url like 'https://ggfacademy.github.io/dialbook/%';
update public.batch_announcements set header_url = replace(header_url, 'https://ggfacademy.github.io/dialbook/', 'https://dialpro.globalgoldfoundation.com/') where header_url like 'https://ggfacademy.github.io/dialbook/%';
update public.nurture_sequences set steps = replace(steps::text, 'https://ggfacademy.github.io/dialbook/', 'https://dialpro.globalgoldfoundation.com/')::jsonb where steps::text like '%https://ggfacademy.github.io/dialbook/%';
-- openai_capi_on_lead() and program_sync() were re-created with the same text and the new address.

# Personal page templates

Each signed-in viewer chooses a template separately for `dashboard`, `profile` and `institution`. The choice affects that viewer's presentation, not another athlete's public data or the institute's shared branding. Existing role permissions, institute custom images, result layouts and account data are unchanged.

## Picker and persistence

`PageTemplateProvider` reads Supabase Auth user metadata under `gt_page_templates_v1`. `TemplateSurface` supplies the picker and presentation attributes. Choosing a tile is a draft; only **ใช้แบบนี้** saves the selected page to the signed-in user's metadata. It checks the current user before writing and preserves the other page choices. Failed saves remain open with a retryable error. No browser-wide preference key is shared between accounts.

The native dialog contains a same-origin iframe of the current page. Mobile and desktop previews use separate widths. The preview query is honored only inside a frame and never saves preferences; the embedded document is inert so its buttons cannot submit account or tournament actions. Close/cancel restores focus and changes nothing. The default button selects the default as a draft, requiring Apply.

## Add templates (five or more)

1. Add optimized assets under `public/images/templates/<stable-id>/`.
2. Add a definition to `PAGE_TEMPLATES` in `lib/page-templates.mjs` with a stable ID, Thai name, description, layout and asset URL. The picker is generated from the registry; no fixed count or five-item cap exists.
3. Add styles under the relevant `[data-page-template="..."]` or `[data-template-layout="..."]` selectors. Use explicit presentation hooks; do not override results tables, statistics or institute ownership branding.
4. Validate dashboard, own/public athlete profile and institute scopes at mobile and desktop widths. Verify preview, cancellation, account isolation, save failure and reload. Keep the default template available so old/removed IDs can safely fall back.

Starter templates: `sapphire-gold` (classic) and `sapphire-compact` (compact layout, same approved palette). Both use the generated text-free Go board/stone/gold-ribbon banner at `public/images/templates/sapphire-gold/banner.webp`. The large source image remains available in the design conversation; the optimized web asset is tracked in Git.

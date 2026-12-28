# Athlete portraits — 19 November 2026

70 selected, active public profile photographs from `TGS_MASTER_MEDIA`, sheet
`ATHLETE_PHOTOS`, are linked to existing GO identities by Dan number AND exact
normalized full name. No fuzzy matching, account creation or identity changes.
Only `Selected_Photo_URL` is used; alternate uploads and private sheet notes
are not published. All 70 selected images were readable without authentication.
`data/athlete-portraits.json` records the GO ID, name, local image and source file
ID. Original Drive files and selection settings remain unchanged.

Images are served as local WebP assets, with proportional resizing to at most
800 × 1000 pixels and corrected EXIF orientation. No face synthesis, retouching
or destructive crop is applied. Portrait cards use CSS framing; the zoom modal
shows the complete prepared image. Existing user profile photos take priority
over the imported fallback. Missing photographs use the approved Go avatar.

The shared exact-name fallback serves the athlete directory, public profile,
Dan directory, result reports, history wall tables and existing shared avatar
consumers. Compact avatars retain their existing dimensions; portrait cards use
a separate variant. Directory view/search state and latest history features are
preserved. This change does not alter competition statistics or placings.

Verified: 70 valid image assets, 70 distinct source file IDs, existing photo
fallback tests and production type/build checks. Private preparation inputs are
excluded from publishing.

## Update — 19 December 2026

Refreshed from the same sheet after the TGS SUPER FINAL photo update: 21
portraits replaced and 9 added (dan 880, 936, 748, 882, 931, 690, 259, 809,
348). Index now holds 90 entries. `Selected_Photo_URL` may be a
`drive.google.com/thumbnail?id=` or an `lh3.googleusercontent.com/d/` link; take
the file ID from either form.

Owner's instruction: **do not replace the photo of ชยพล พันธเสน, dan 41
(GO41250826)** from this sheet, even though the sheet has a newer file.

New photos are 4:5 half-body shots, so round avatars are framed at
`object-position: center 12%` to keep the whole head visible.

After importing a history division, also run
`select gt_private.refresh_history_standings_division_v1(event_id, division);`
or its placing will not appear on athlete profiles. (3D, 4D, 5D+ and 5D+ PLAYOFF
had been imported on 17 December without it; run on 19 December.)

## Update — 27 December 2026

The owner asked for โฆษา อารียา (dan 1, GO1250826) to show the same photo in the
directory as on the founders page. The index points to `/honor/khosa.webp`. The
other ten dan holders on the founders page still have no directory photo: some
prefer a low profile, so ask the owner first.

## Update — 28 December 2026

The owner reported that people on the founders page had no photo on their own
profile. `HistoryProfileMobile` now falls back to `honorPhotoByGoId()` for the
people in `HONOR_ROLL`. Their own uploaded photo still wins. Directory and
ranking lists are unchanged and still do not use these photos.

Later the same day the owner sent two photos of อคิรา นุ้ยบุตร (GO732250826,
"โปรล้อม"): the first is his profile photo in this index, both are in his news
article (`public/images/pro-lom-1.webp`, `pro-lom-2.webp`).

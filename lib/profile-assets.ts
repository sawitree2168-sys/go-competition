/**
 * Decorative PNG slots of the Athlete Profile UI V1 and the Athlete Portfolio (owner's Google Doc, 7 Dec 2026).
 * Files live in /public/profile-ui/ under exactly these names. Until a file is delivered (`ready: false`) the page
 * draws the CSS / SVG stand-in, so swapping in the real PNG is: copy the file, set ready to true. No layout change.
 */
export const PROFILE_ASSETS = {
  banner: { file: "01-profile-banner.png", ready: false },
  rankFrame: { file: "02-rank-frame.png", ready: false },
  iconHome: { file: "03-icon-home.png", ready: false },
  iconTrophy: { file: "04-icon-trophy.png", ready: false },
  iconCertificate: { file: "05-icon-certificate.png", ready: false },
  iconMoney: { file: "06-icon-money.png", ready: false },
  iconInstitution: { file: "07-icon-institution.png", ready: false },
  trophyGold: { file: "08-trophy-gold.png", ready: false },
  trophySilver: { file: "09-trophy-silver.png", ready: false },
  trophyBronze: { file: "10-trophy-bronze.png", ready: false },
  laurel: { file: "11-laurel-gold.png", ready: false },
  mascotWhite: { file: "12-mascot-white.png", ready: false },
  mascotBlack: { file: "13-mascot-black.png", ready: false },
  sectionHeader: { file: "14-section-header.png", ready: false },
} as const;

export const PORTFOLIO_ASSETS = {
  cover: { file: "P01-cover.png", ready: false },
  inner: { file: "P02-inner-page.png", ready: false },
  sectionHeader: { file: "P03-section-header.png", ready: false },
  laurel: { file: "P04-laurel.png", ready: false },
  trophyGold: { file: "P05-trophy-gold.png", ready: false },
  trophySilver: { file: "P05-trophy-silver.png", ready: false },
  trophyBronze: { file: "P05-trophy-bronze.png", ready: false },
  stones: { file: "P06-go-stones.png", ready: false },
  footer: { file: "P07-footer.png", ready: false },
  photoFrame: { file: "P08-photo-frame.png", ready: false },
} as const;

export type ProfileAsset = keyof typeof PROFILE_ASSETS;
export const assetUrl = (a: { file: string; ready: boolean }) => (a.ready ? `/profile-ui/${a.file}` : null);

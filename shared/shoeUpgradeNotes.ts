import { pegasusComparisonSlug, pegasusSource } from "./shoeSearchNotes";

export const glycerin23Release = {
  title: "Brooks Glycerin 23: Release Date, Fit & Specs",
  summary: "Brooks scheduled several U.S. Glycerin 23 colorways for February 1, 2026 in its Spring 2026 wholesale catalogue. Other colorways followed. This is the catalogue release schedule, not current inventory. The standard Glycerin 23 is neutral; the separate GTS 23 adds GuideRails support.",
  source: "https://catalogs.asbsports.com/vendors/pdfs/Brooks-Footwear-Spring_26.pdf",
  checkedOn: "November 29, 2026",
} as const;

export const novablastMatchupSlug = "asics-novablast-6-vs-asics-novablast-5";
export const nimbusMatchupSlug = "asics-gel-nimbus-28-vs-asics-gel-nimbus-27";

export const novablastStackExamples = [
  { slug: "asics-novablast-5", name: "ASICS Novablast 5", heel: 41, forefoot: 33, drop: 8, weight: 8.7, source: "https://www.runningwarehouse.com/ASICS_Novablast_5/descpage-A5NM01.html" },
  { slug: "asics-novablast-6", name: "ASICS Novablast 6", heel: 42, forefoot: 34, drop: 8, weight: 8.8, source: "https://www.runningwarehouse.com/ASICS_Novablast_6/descpage-ANB6M1.html" },
] as const;

const notes = {
  [pegasusComparisonSlug]: {
    title: "Nike Pegasus 39 vs 41: ReactX, Fit & Upgrade Guide",
    heading: "Nike Pegasus 39 vs 41",
    verdict: "Keep a well-fitting Pegasus 39 if it still serves your everyday runs. Consider the Pegasus 41 when replacing a worn pair or if you want to try Nike's updated ReactX cushioning and fit.",
    change: "The Pegasus 41 uses Nike's ReactX midsole with Air Zoom cushioning. It is still an everyday trainer. Try both at your easy pace and check heel hold and toe room; an older specification on its own cannot establish a measured weight or stack difference.",
    source: pegasusSource,
    sourceLabel: "Nike's Pegasus 41 construction notes",
    checkedOn: "December 5, 2026",
  },
  [nimbusMatchupSlug]: {
    title: "ASICS Gel-Nimbus 27 vs 28: What Changed?",
    heading: "ASICS Gel-Nimbus 27 vs 28",
    verdict: "Keep the 27 if it fits comfortably and still works for your long or easy runs. Try the 28 if you want to compare its redesigned upper and heel fit. ASICS reports a lighter 28; our historical Nimbus 27 record does not support a like-for-like numerical difference.",
    change: "ASICS kept the Nimbus in its neutral cushioned road line and updated the knit upper and heel on the 28. Try both with familiar socks and pay attention to heel hold and toe room; neither stack height nor model year predicts the better fit.",
    source: "https://corp.asics.com/en/press/article/asics-launches-global-%27move-your-body-move-your-mind%27-campaign-and-unveils-the-new-gel-nimbustm-28-shoe",
    sourceLabel: "ASICS launch notes and construction details",
    checkedOn: "November 29, 2026",
  },
  [novablastMatchupSlug]: {
    title: "ASICS Novablast 5 vs 6: What Changed?",
    heading: "ASICS Novablast 5 vs 6",
    verdict: "Keep a well-fitting Novablast 5 for everyday road miles. Consider the 6 if you need a replacement or want to try its revised forefoot construction. Both list an 8 mm drop, so look first at price in your size and how the updated shoe fits.",
    change: "ASICS adds a different foam insert in the forefoot of the 6 and updates the forefoot outsole rubber. Running Warehouse reports 41/33 mm for the 5 and 42/34 mm for the 6 on its men's US 9 basis. That small stack difference does not establish better grip, comfort or speed.",
    source: "https://corp.asics.com/en/press/article/the-new-novablasttm-6-shoe-is-here-delivering-more-energy-for-body-and-mind",
    sourceLabel: "ASICS launch notes and construction details",
    checkedOn: "November 29, 2026",
  },
} as const;

export function shoeUpgradeNote(first?: string | null, second?: string | null) {
  if (!first || !second) return undefined;
  return Object.entries(notes).find(([key]) =>
    key === `${first}-vs-${second}` || key === `${second}-vs-${first}`
  )?.[1];
}

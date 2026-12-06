import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { YearReviewLandingContent, yearReviewLandingCss, yearReviewLandingMeta, yearReviewSamplePoster } from "../../shared/yearReviewLandingView";

function escape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export function renderYearReviewLanding({ preview = false, signInHref }: { preview?: boolean; signInHref?: string } = {}) {
  const { canonical, description, title } = yearReviewLandingMeta;
  const robots = preview ? "noindex, nofollow" : "index, follow";
  const poster = new URL(yearReviewSamplePoster, canonical).href;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title><meta name="description" content="${escape(description)}"><meta name="robots" content="${robots}"><link rel="canonical" href="${canonical}"><meta property="og:type" content="website"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${poster}"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#ffffff"><link rel="icon" href="/icons/icon-192.png"><link rel="stylesheet" href="${yearReviewLandingCss}"><style>body{margin:0}</style></head><body>${renderToStaticMarkup(<YearReviewLandingContent siteOrigin={preview ? "https://aitracker.run" : undefined} signInHref={signInHref}/>)}</body></html>`;
}

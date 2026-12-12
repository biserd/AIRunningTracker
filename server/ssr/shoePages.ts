import { collections } from "../../shared/shoeCollections";
import React from "react";
import { renderToString } from "react-dom/server";
import { Helmet } from "react-helmet";
import { QueryClient, dehydrate } from "@tanstack/react-query";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Express } from "express";
import {
  PublicToolApp,
  loadPublicToolComponent,
} from "../../client/src/publicToolApp";
import {
  comparisonDirectory,
  comparisonPayload,
  shoePayload,
  type ShoeStore,
} from "../shoeCatalogPresentation";
import { publicShoe, safeJson } from "../../shared/shoeEditorial";
import { canonicalizeShoeCatalog, canonicalizeComparisons } from "../../shared/shoeCanonicalization";

export async function renderShoeDocument(
  path: string,
  store: ShoeStore,
  template: string,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  if (path.startsWith("/tools/shoes/by-use/")) {
    const [shoes,pairs]=await Promise.all([store.getShoes({}),store.getShoeComparisons({})]);
    const group=collections(shoes).find(c=>c.path===path);
    if(!group)return {status:404};
    const names=new Map(group.models.map(m=>[m.id,m.name]));
    const matches=canonicalizeComparisons(pairs,shoes).canonicalComparisons
      .filter(p=>names.has(p.shoe1Id)&&names.has(p.shoe2Id))
      .map(p=>({slug:p.slug,label:names.get(p.shoe1Id)+" vs "+names.get(p.shoe2Id)}));
    client.setQueryData(["shoe-collections",path],{...group,matches});
  } else if (path === "/tools/shoes") {
    const shoes = canonicalizeShoeCatalog(await store.getShoes({})).canonicalShoes.map(publicShoe);
    client.setQueryData(["/api/shoes"], shoes);
    client.setQueryData(
      ["/api/shoes/brands"],
      Array.from(new Set(shoes.map((s) => s.brand))).sort(),
    );
  } else if (path === "/tools/shoes/compare") {
    client.setQueryData(["/api/shoes/comparison-directory"], await comparisonDirectory(store));
  } else if (path.startsWith("/tools/shoes/compare/")) {
    const slug = path.split("/").at(-1)!;
    const [allComparisons, allShoes] = await Promise.all([store.getShoeComparisons({}), store.getShoes({})]);
    const canonical = canonicalizeComparisons(allComparisons, allShoes);
    if (canonical.collapsedToShoe.has(slug)) return { status: 301, location: `/tools/shoes/${canonical.collapsedToShoe.get(slug)}` };
    if (canonical.aliasToCanonical.has(slug)) return { status: 301, location: `/tools/shoes/compare/${canonical.aliasToCanonical.get(slug)}` };
    const data = await comparisonPayload(store, slug);
    if (!data) return { status: 404 };
    client.setQueryData(["/api/shoes/comparisons/by-slug", slug], data);
  } else {
    const slug = path.split("/").at(-1)!;
    const data = await shoePayload(store, slug);
    if (!data) return { status: 404 };
    if (data.canonicalSlug !== slug)
      return { status: 301, location: `/tools/shoes/${data.canonicalSlug}` };
    client.setQueryData([`/api/shoes/by-slug/${slug}`], data);
  }
  const Component = await loadPublicToolComponent(path);
  if (!Component) return { status: 404 };
  // Render and collect Helmet synchronously; do not interleave another request.
  const markup = renderToString(
    React.createElement(PublicToolApp, {
      Component,
      queryClient: client,
      ssrPath: path,
    }),
  );
  const head = Helmet.renderStatic();
  const stylesheet = path === "/tools/shoes/compare"
    ? template.match(/<!--shoe-hub-css:(\/assets\/shoe-hub-[a-f0-9]{12}\.css)-->/)?.[1]
    : path.startsWith("/tools/shoes/compare/")
      ? template.match(/<!--shoe-matchup-css:(\/assets\/shoe-matchup-[a-f0-9]{12}\.css)-->/)?.[1]
      : undefined;
  if (stylesheet) {
    template = template.replace(
      /<link\b(?=[^>]*\brel="stylesheet")(?=[^>]*\bhref="\/assets\/index-[^"]+\.css")[^>]*>/,
      `<link rel="stylesheet" href="${stylesheet}">`,
    );
  }
  const html = template
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "")
    .replace(
      /<meta\b[^>]*(?:name|property)=["'](?:description|robots|og:[^"']+|twitter:[^"']+)["'][^>]*>/gi,
      "",
    )
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi, "")
    .replace(
      "</head>",
      `${head.title.toString()}${head.meta.toString()}${head.link.toString()}</head>`,
    )
    .replace(
      '<div id="root"></div>',
      `<div id="root" data-ssr-tool="true">${markup}</div><script id="public-shoe-state" type="application/json">${safeJson(dehydrate(client))}</script>`,
    );
  client.clear();
  return { status: 200, html };
}
export function registerShoePages(app: Express, store: ShoeStore) {
  app.get(
    [
      "/tools/shoes",
      "/tools/shoes/compare",
      "/tools/shoes/compare/:slug",
      "/tools/shoes/by-use/:group",
      "/tools/shoes/:slug",
    ],
    async (req, res) => {
      const pathname = req.path.replace(/\/$/, "");
      if (pathname === "/tools/shoes/compare" && typeof req.query.shoes === "string") {
        const slugs = req.query.shoes.split(",").filter(s => /^[a-z0-9-]{1,100}$/.test(s)).slice(0, 3);
        if (slugs.length) return res.redirect(301, `/tools/shoe-compare?shoes=${encodeURIComponent(slugs.join(","))}`);
      }
      try {
        const template = await readFile(
          resolve("dist/public/index.html"),
          "utf8",
        );
        const result = await renderShoeDocument(pathname, store, template);
        if (result.status === 301 && result.location)
          return res.redirect(301, result.location);
        if (result.status === 404)
          return res
            .status(404)
            .set({
              "X-Robots-Tag": "noindex, follow",
              "Cache-Control": "no-store",
            })
            .type("html")
            .send(
              '<!doctype html><html lang="en"><head><title>Shoe page not found | RunAnalytics</title><meta name="robots" content="noindex, follow"></head><body><h1>Shoe page not found</h1><a href="/tools/shoes">Browse running shoes</a></body></html>',
            );
        return res
          .status(200)
          .set({
            "X-Robots-Tag": "index, follow",
            "Cache-Control": "public, max-age=0, s-maxage=300",
            "Content-Type": "text/html; charset=utf-8",
          })
          .send(result.html);
      } catch (error) {
        console.error(
          "[shoe-pages] render failed",
          error instanceof Error ? error.message : "unknown",
        );
        return res
          .status(503)
          .set({ "Retry-After": "30", "Cache-Control": "no-store" })
          .send("Shoe data temporarily unavailable. Please retry.");
      }
    },
  );
}

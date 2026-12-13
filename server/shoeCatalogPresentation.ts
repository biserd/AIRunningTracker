import { collections, collectionLinks } from "../shared/shoeCollections";
import type { IStorage } from "./storage";
import { shoeSeriesHistory } from "./shoeSeries";
import type { RunningShoe, ShoeComparison } from "../shared/schema";
import type { ShoePickerModel, ShoeComparisonLink } from "../shared/searchPageCopy";
import {
  publicShoe,
  buildComparisonGuide,
  buildShoeGuide,
} from "../shared/shoeEditorial";
import {
  canonicalizeShoeCatalog,
  canonicalizeComparisons,
  normalizedShoeModelKey,
} from "../shared/shoeCanonicalization";

const reviewedComparisonSource = "Source-checked catalogue editorial; not a wear test.";

export type ShoeStore = Pick<
  IStorage,
  | "getShoes"
  | "getShoeBySlug"
  | "getShoeById"
  | "getShoeComparisons"
  | "getShoeComparisonBySlug"
  | "getShoeComparisonsByShoeId"
>;
export async function comparisonDirectory(store: Pick<ShoeStore, "getShoes" | "getShoeComparisons">) {
  const [comparisons, shoes] = await Promise.all([store.getShoeComparisons({}), store.getShoes({})]);
  const byId = new Map(shoes.map(shoe => [shoe.id, shoe]));
  const models: ShoePickerModel[] = canonicalizeShoeCatalog(shoes).canonicalShoes.flatMap(shoe =>
    shoe.slug ? [{ slug: shoe.slug, label: `${shoe.brand} ${shoe.model}` }] : [],
  );
  const links: ShoeComparisonLink[] = canonicalizeComparisons(comparisons, shoes).canonicalComparisons.flatMap(comparison => {
    const a = byId.get(comparison.shoe1Id), b = byId.get(comparison.shoe2Id);
    if (!comparison.slug || !a || !b) return [];
    return [{ slug: comparison.slug, type: comparison.comparisonType, title: `${a.brand} ${a.model} vs ${b.brand} ${b.model}` }];
  });
  return { models, links, collections: collectionLinks(shoes) };
}
export function publicComparison(
  c: ShoeComparison,
  a: RunningShoe,
  b: RunningShoe,
) {
  const base = buildComparisonGuide(a, b);
  // Opt in only explicitly reviewed copy, not stored legacy/generated winners.
  const guide = (() => {
    if (c.verdictReason !== reviewedComparisonSource || !c.verdict?.trim()) return base;
    try {
      const notes: unknown = JSON.parse(c.keyDifferences ?? "null");
      if (!Array.isArray(notes) || notes.length === 0 || notes.length > 6 ||
        notes.some(note => typeof note !== "string" || !note.trim() || note.length > 400)) return base;
      // A preview may describe confirmed construction differences, but never
      // replace the availability warning with a buying verdict.
      const verdict = [a, b].some(s => s.availability === "upcoming") ? base.verdict : c.verdict;
      return {
        ...base,
        verdict,
        sections: [
          ...notes.map((text, i) => ({ title: `Buying consideration ${i + 1}`, text })),
          ...base.sections,
        ],
        questions: [{ ...base.questions[0], answer: verdict }, ...base.questions.slice(1)],
      };
    } catch { return base; }
  })();
  return {
    ...c,
    title: guide.title,
    metaDescription: guide.description,
    verdict: guide.verdict,
    verdictWinner: null,
    verdictReason: guide.methodology,
    keyDifferences: JSON.stringify(
      guide.differences.map((d) => `${d.title}: ${d.text}`),
    ),
    bestFor: null,
    shoe1: publicShoe(a),
    shoe2: publicShoe(b),
    editorial: guide,
  };
}
export async function comparisonList(
  store: ShoeStore,
  filters?: { type?: string; limit?: number },
) {
  const [comparisons, shoes] = await Promise.all([
    store.getShoeComparisons(filters),
    store.getShoes({}),
  ]);
  const byId = new Map(shoes.map((s) => [s.id, s]));
  return canonicalizeComparisons(comparisons, shoes).canonicalComparisons.flatMap((c) => {
    const a = byId.get(c.shoe1Id),
      b = byId.get(c.shoe2Id);
    if (!a || !b) return [];
    const result = publicComparison(c, a, b);
    const { editorial, ...summary } = result;
    return [summary];
  });
}
export async function shoePayload(store: ShoeStore, slug: string) {
  const shoe = await store.getShoeBySlug(slug);
  if (!shoe) return null;
  const [allShoes, comparisons] = await Promise.all([
    store.getShoes({}),
    store.getShoeComparisonsByShoeId(shoe.id),
  ]);
  const { canonicalShoes } = canonicalizeShoeCatalog(allShoes);
  const canonicalSlug = canonicalShoes.find(s => normalizedShoeModelKey(s) === normalizedShoeModelKey(shoe))?.slug || shoe.slug;
  const seriesShoes = shoeSeriesHistory(shoe, allShoes).map(publicShoe);
  // A stable neighbourhood within each use case gives every model two
  // incoming links, even when price or stack data is not available yet.
  const peers = canonicalShoes.filter(s => s.slug && s.category === shoe.category)
    .sort((a,b) => (a.stability ?? "").localeCompare(b.stability ?? "") ||
      Number(!!a.hasCarbonPlate) - Number(!!b.hasCarbonPlate) ||
      (a.price ?? Infinity) - (b.price ?? Infinity) || a.slug!.localeCompare(b.slug!));
  const index = peers.findIndex(s => s.slug === canonicalSlug);
  const neighbours = index < 0 ? [] : [-1, 1].map(offset => peers[(index + offset + peers.length) % peers.length]);
  const gap = (a: number | null, b: number | null, scale: number) =>
    a == null || b == null ? 1 : Math.min(2, Math.abs(a - b) / scale);
  const difference = (s: RunningShoe) => Number(s.stability !== shoe.stability) * 3 +
    Number(s.hasCarbonPlate !== shoe.hasCarbonPlate) * 2 + gap(s.price, shoe.price, 50) +
    gap(s.weight, shoe.weight, 2) + gap(s.heelToToeDrop, shoe.heelToToeDrop, 4);
  const alternatives = peers.filter(s => s.availability !== "upcoming")
    .sort((a,b) => difference(a) - difference(b));
  const similarShoes = Array.from(new Set([...neighbours, ...alternatives]))
    .filter(s => s.slug !== canonicalSlug).slice(0, 4).map(publicShoe);
  return {
    shoe: publicShoe(shoe),
    collection: collections(allShoes).filter(c=>c.models.some(m=>m.slug===canonicalSlug)).map(({path,label})=>({path,label}))[0],
    canonicalSlug,
    seriesShoes,
    hasSeriesData: seriesShoes.length > 1,
    similarShoes,
    comparisons: comparisons
      .filter((c) => c.slug)
      .map((c) => ({ slug: c.slug, title: c.title })),
    editorial: buildShoeGuide(shoe),
  };
}
export async function comparisonPayload(store: ShoeStore, slug: string) {
  const comparison = await store.getShoeComparisonBySlug(slug);
  if (!comparison) return null;
  const [a, b] = await Promise.all([
    store.getShoeById(comparison.shoe1Id),
    store.getShoeById(comparison.shoe2Id),
  ]);
  if (!a || !b) return null;
  const related = await store.getShoeComparisonsByShoeId(
    b.slug === "nike-pegasus-39" && a.slug === "nike-pegasus-40" ? b.id : a.id,
  );
  const specificallyRelated = [a.slug,b.slug].includes("nike-pegasus-39") && [a.slug,b.slug].includes("nike-pegasus-40")
    ? related.find(c => c.slug === "nike-pegasus-41-vs-nike-pegasus-39") : undefined;
  return {
    ...publicComparison(comparison, a, b),
    relatedComparisons: (specificallyRelated ? [specificallyRelated, ...related.filter(c => c !== specificallyRelated)] : related)
      .filter((c) => c.slug !== slug)
      .slice(0, 6)
      .map((c) => ({ slug: c.slug, title: c.title })),
  };
}

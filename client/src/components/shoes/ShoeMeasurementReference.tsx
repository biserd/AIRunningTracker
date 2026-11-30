import { Link } from "wouter";
import { ShoeStackSchematic } from "./ShoeStackSchematic";
import { novablastStackExamples } from "@shared/shoeUpgradeNotes";

export function ShoeMeasurementReference() {
  return (
    <section className="mt-10 rounded-xl border bg-white p-5 sm:p-6" aria-labelledby="shoe-stack-and-drop">
      <h2 id="shoe-stack-and-drop" className="text-xl font-semibold">Running shoe stack height and heel drop chart</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">Stack height is the distance from the ground to your foot at the heel or forefoot. Heel drop describes how much higher the heel sits. Two shoes can share an 8 mm drop while one sits higher at both ends.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {novablastStackExamples.map(({ slug, name, heel, forefoot, drop, source }, index) => (
          <figure key={slug}>
            <div className="rounded-lg bg-slate-950 p-2">
              <ShoeStackSchematic heel={heel} forefoot={forefoot} scaleMax={60} tone={index ? "sky" : "orange"} compact />
            </div>
            <figcaption className="mt-2 text-sm">
              <Link href={`/tools/shoes/${slug}`} className="font-semibold underline">{name}</Link>
              <p>Heel {heel} mm · Forefoot {forefoot} mm · Listed drop {drop} mm</p>
              <a className="underline text-slate-700" href={source}>Running Warehouse specification</a>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-3 text-sm text-slate-700">Same 0–60 mm scale, men's US 9 measurements checked November 29, 2026. A silhouette is schematic. These heights don’t measure cushioning feel or injury risk. <Link href="/tools/shoes/compare" className="font-semibold underline">Compare two running shoes</Link>.</p>
    </section>
  );
}

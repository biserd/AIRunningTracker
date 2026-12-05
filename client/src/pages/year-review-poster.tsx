import { useEffect, useState, type RefObject } from "react";
import { Download, Share2, X } from "lucide-react";
import type { YearInReview } from "@shared/yearInReview";
import { posterFormats, reviewPosterData, type PosterFormat, type ReviewCityScene } from "@shared/yearReviewNarrative";
import { renderYearReviewPoster } from "@/lib/yearReviewPoster";
import { ReviewScenePicker } from "./year-review-scene-picker";

export function YearReviewPoster({ recap, scene, onSceneChange, onClose, focusRef }: {
  recap: YearInReview; onClose: () => void; focusRef: RefObject<HTMLHeadingElement>;
  scene: ReviewCityScene; onSceneChange: (value: ReviewCityScene) => void;
}) {
  const [format, setFormat] = useState<PosterFormat>("feed");
  const [image, setImage] = useState<{ format: PosterFormat; scene: ReviewCityScene; climb: number | undefined; file: File; url: string } | null>(null);
  const [climbText, setClimbText] = useState("");
  const climbUnits = recap.unitPreference === "miles" ? "ft" : "m";
  const enteredMeters = Number(climbText) * (climbUnits === "ft" ? .3048 : 1);
  const climb = enteredMeters > 0 && enteredMeters <= 5_000_000 ? enteredMeters : undefined;
  const invalidClimb = climbText !== "" && climb === undefined;
  const [error, setError] = useState(false);
  const [shareError, setShareError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [shared, setShared] = useState(false);
  const data = reviewPosterData(recap, climb);
  const chartDescription = data.monthlyChart ? ` Monthly distance for ${data.monthlyChart.runCount} RunAnalytics recordings: ${data.monthlyChart.months
    .filter(item => item.distanceMeters > 0).map(item => `${new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(Date.UTC(2024, item.month - 1, 1))} ${item.distance}`).join(", ")}.` : "";
  useEffect(() => { focusRef.current?.focus(); }, [focusRef]);
  useEffect(() => {
    let alive = true, url: string | undefined;
    setError(false);
    setShareError(false);
    setShared(false);
    setImage(null);
    renderYearReviewPoster(recap, format, scene, climb).then(blob => {
      if (!alive) return;
      const file = new File([blob], `run-analytics-${recap.year}-${format}.png`, { type: "image/png" });
      url = URL.createObjectURL(file);
      setImage({ format, scene, climb, file, url });
    }).catch(() => { if (alive) setError(true); });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [recap, format, scene, climb, retry]);
  const current = !invalidClimb && image?.format === format && image.scene === scene && image.climb === climb ? image : null;
  const canShare = !!current && typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" && navigator.canShare({ files: [current.file] });
  async function share() {
    if (!current) return;
    setShareError(false);
    try { await navigator.share({ files: [current.file] }); setShared(true); }
    catch (error) { if (!(error instanceof DOMException && error.name === "AbortError")) setShareError(true); }
  }
  return <section className="recap-poster-area" aria-labelledby="recap-poster-title">
    <div className="recap-poster-controls">
      <div className="flex items-center justify-between gap-3">
        <h2 ref={focusRef} tabIndex={-1} id="recap-poster-title" className="text-2xl font-black tracking-tight">Your running poster</h2>
        <button type="button" className="recap-action" onClick={onClose} aria-label="Close poster"><X size={19} aria-hidden="true" /></button>
      </div>
      <p className="text-sm text-muted-foreground">The city is artwork you choose, not a record of where you ran. No names, GPS data, or routes.</p>
      <p className="recap-poster-scope">{data.monthlyChart ? "The monthly chart uses only runs recorded in RunAnalytics." :
        "The monthly chart is included when you have RunAnalytics recordings in at least two months."}</p>
      <ReviewScenePicker value={scene} onChange={onSceneChange} />
      <div className="recap-formats" role="group" aria-label="Poster format">
        {(Object.entries(posterFormats) as [PosterFormat, typeof posterFormats[PosterFormat]][]).map(([key, choice]) =>
          <button key={key} type="button" aria-pressed={format === key} className="recap-action" onClick={() => setFormat(key)}>
            <span>{choice.label}</span><small>{choice.width} × {choice.height}</small>
          </button>)}
      </div>
      {!data.climb || climbText ? <details className="recap-climb-input">
        <summary>Add your own climb total</summary>
        <label className="recap-scene-picker">Elevation gained ({climbUnits})
          <input className="recap-action" type="number" min="1" step="any" inputMode="decimal" value={climbText}
            aria-invalid={invalidClimb || undefined} aria-describedby="recap-climb-help" onChange={e => setClimbText(e.target.value)} />
        </label>
        <p id="recap-climb-help" className="text-sm text-muted-foreground">
          {invalidClimb ? "Enter a valid positive climb total." : "Optional. Marked self-reported on your poster and not saved to your account."}
        </p>
      </details> : null}
      <div className="flex flex-wrap gap-2">
        {current && canShare && <button type="button" onClick={share} className="recap-action recap-action-primary">
          <Share2 size={17} aria-hidden="true" /> Share poster
        </button>}
        {current && <a href={current.url} download={current.file.name} className={`recap-action${canShare ? "" : " recap-action-primary"}`}>
          <Download size={17} aria-hidden="true" /> Download PNG
        </a>}
        {error && <button type="button" className="recap-action recap-action-primary" onClick={() => setRetry(retry + 1)}>Try again</button>}
      </div>
      {!current && !error && !invalidClimb && <p role="status" className="text-sm text-muted-foreground">Preparing your poster…</p>}
      {error && <p role="alert" className="text-sm">The poster couldn’t be prepared. Your recap is still available.</p>}
      {shareError && <p role="status" className="text-sm">Sharing isn’t available here. Download your poster instead.</p>}
      {shared && <p role="status" className="text-sm">Poster sent to the selected app.</p>}
    </div>
    <figure className="recap-poster-preview" style={{ aspectRatio: `${posterFormats[format].width}/${posterFormats[format].height}` }}>
      {current && <img src={current.url} alt={`${data.headline} ${data.period}. ${data.primary.value} ${data.primary.label.toLowerCase()}. ${data.stats.map(s => s.value + " " + s.label.toLowerCase()).join(", ")}.${data.climb ? ` ${data.climb.value} ${data.climb.label.toLowerCase()}${data.climb.detail ? `, ${data.climb.detail}` : ""}.` : ""}${chartDescription}`}
        width={posterFormats[format].width} height={posterFormats[format].height} />}
    </figure>
  </section>;
}

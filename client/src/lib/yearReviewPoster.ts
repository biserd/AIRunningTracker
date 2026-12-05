import { posterFormats, reviewCityScenes, reviewPosterData, type PosterFormat, type ReviewCityScene } from "@shared/yearReviewNarrative";
import type { YearInReview } from "@shared/yearInReview";

const artwork = new Map<string, Promise<HTMLImageElement | null>>();
function getArtwork(path: string) {
  const cached = artwork.get(path);
  if (cached) return cached;
  const pending = new Promise<HTMLImageElement | null>(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => { artwork.delete(path); resolve(null); };
    image.src = path;
  });
  artwork.set(path, pending);
  return pending;
}

export async function renderYearReviewPoster(recap: YearInReview, format: PosterFormat, scene: ReviewCityScene, enteredClimbMeters?: number): Promise<Blob> {
  const { width, height } = posterFormats[format], stories = format === "stories";
  const theme = reviewCityScenes[scene];
  const image = await getArtwork(theme.artwork);
  if (!image) throw new Error("Poster artwork unavailable");
  const data = reviewPosterData(recap, enteredClimbMeters);
  const chart = data.monthlyChart;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Poster canvas unavailable");
  ctx.fillStyle = "#1e1414";
  ctx.fillRect(0, 0, width, height);
  if (image) {
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const scaledW = image.naturalWidth * scale, scaledH = image.naturalHeight * scale;
    ctx.drawImage(image, (width - scaledW) * theme.crop, (height - scaledH) * .5, scaledW, scaledH);
  }
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  scrim.addColorStop(0, "rgba(7, 7, 10, .60)");
  scrim.addColorStop(.39, "rgba(7, 7, 10, .29)");
  scrim.addColorStop(.55, "rgba(7, 7, 10, 0)");
  scrim.addColorStop(.72, chart ? "rgba(7, 7, 10, .41)" : "rgba(7, 7, 10, .12)");
  scrim.addColorStop(.93, "rgba(7, 7, 10, .88)");
  scrim.addColorStop(1, "rgba(7, 7, 10, .97)");
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  const margin = 88, widthInside = width - margin * 2;
  const font = (weight: number, size: number) => { ctx.font = `${weight} ${size}px system-ui, sans-serif`; };
  const line = (value: string, x: number, y: number, size: number, weight: number, color: string, max = widthInside) => {
    font(weight, size);
    while (ctx.measureText(value).width > max && size > 16) font(weight, --size);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  const white = "#fff8ef", orange = theme.accent, muted = "#f8e7df";
  const top = stories ? 284 : 140;
  line("RUN ANALYTICS / YEAR IN REVIEW", margin, top, 30, 750, orange);
  line(data.period, margin, top + 52, 28, 650, muted);
  const headline = data.headline.toUpperCase();
  font(900, 100);
  let lines = [headline];
  if (ctx.measureText(headline).width > widthInside) {
    const words = headline.split(" ");
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      const groups = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
      const [a, b] = groups.map(group => ctx.measureText(group).width);
      const score = Math.max(a, b) + Math.abs(a - b) * .1;
      if (score < best) { best = score; lines = groups; }
    }
  }
  lines.forEach((text, i) => line(text, margin, top + 186 + i * 104, 100, 900, white));
  const bottom = chart ? (stories ? 1330 : 870) : (stories ? 1440 : 1000);
  line(data.primary.label, margin, bottom, 29, 780, orange);
  line(data.primary.value, margin, bottom + (chart ? 100 : 123), chart ? 98 : 122, 900, white);
  const stats = data.climb ? [...data.stats, data.climb] : data.stats;
  const statsWidth = widthInside / Math.max(2, stats.length);
  stats.forEach((item, i) => {
    const x = margin + i * statsWidth;
    line(item.value, x, bottom + (chart ? 156 : 208), chart ? 48 : 62, 850, white, statsWidth - 20);
    const isClimb = data.climb === item;
    const caption = isClimb ? item.label === "SELF-REPORTED CLIMB" ? item.label : "RECORDED CLIMB" : item.label;
    line(caption, x, bottom + (chart ? 187 : 247), isClimb ? 23 : 25, 750, muted, statsWidth - 14);
    if (isClimb && data.climb?.detail) line(data.climb.detail, x, bottom + (chart ? 212 : 278), 23, 650, muted, statsWidth - 14);
  });
  if (chart) {
    const top = bottom + 230, padding = 25, innerWidth = widthInside - padding * 2, innerLeft = margin + padding;
    const peak = Math.max(...chart.months.map(month => month.distanceMeters), 1);
    const baseline = top + 132;
    ctx.fillStyle = "rgba(19, 16, 24, .94)";
    ctx.strokeStyle = "rgba(255, 244, 235, .28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(margin, top, widthInside, 174, 16);
    else ctx.rect(margin, top, widthInside, 174);
    ctx.fill();
    ctx.stroke();
    line("DISTANCE BY MONTH", innerLeft, top + 34, 25, 820, white, innerWidth * .40);
    ctx.textAlign = "right";
    line(`RUNANALYTICS RECORDINGS · ${chart.runCount} RUNS`, innerLeft + innerWidth, top + 34, 22, 740, muted, innerWidth * .58);
    ctx.textAlign = "left";
    ctx.strokeStyle = "rgba(255, 242, 235, .19)";
    for (const level of [baseline - 66, baseline - 33, baseline]) {
      ctx.beginPath();
      ctx.moveTo(innerLeft, level);
      ctx.lineTo(innerLeft + innerWidth, level);
      ctx.stroke();
    }
    const column = innerWidth / chart.months.length;
    const months = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
    chart.months.forEach((month, i) => {
      const barHeight = month.distanceMeters / peak * 68;
      const middle = innerLeft + column * (i + .5), barWidth = Math.min(48, column * .61);
      if (barHeight > 0) {
        ctx.fillStyle = month.distanceMeters === peak ? orange : "rgba(239, 198, 180, .72)";
        ctx.fillRect(middle - barWidth / 2, baseline - barHeight, barWidth, barHeight);
      }
      ctx.textAlign = "center";
      line(months[month.month - 1], middle, top + 159, 19, 650, muted, column - 3);
    });
    ctx.textAlign = "left";
  }
  line("AITRACKER.RUN", margin, bottom + (chart ? 438 : 299), 23, 700, orange);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not draw poster")), "image/png");
  });
}

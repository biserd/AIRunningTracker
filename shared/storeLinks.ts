import { APP_STORE_URL } from './iosAppContent';

// Apple issues URLs before approval. An ID alone is NOT a publication signal.
export const productPages = {
  coach: '348383cc-e560-4f25-ad64-5d19cbb959e1',
  marathon: 'cfcfb069-52ad-4981-9a6a-2bd52a9c5274',
  half: '5ca974a1-0781-434c-8ee6-ea0b43151913',
  shortRace: '5f78d9a8-fcd4-4f3f-b1b6-571ade573f36',
  analytics: 'bf3a2952-fdf7-43fe-9a35-e068c66140a7',
  gps: 'ad9eb939-ab8a-4147-b82e-b80c45ee31b9',
  strava: '157aa3a4-dc99-4fe7-8cae-6d46a5ca984d',
  garmin: '8e26fe39-1ab6-4c74-bb5c-ad5a4414735d',
  race: '05bcccf4-888f-4294-b1cf-97c7c2cafea8',
  recovery: 'b30a7ccd-a675-4875-bcde-6153f3de5c10',
  mileage: '1e1ca0a9-b2cb-4f1d-9cb9-a5cabb837ecb',
  voice: 'ad68ac35-f15b-4a47-81a3-9a50b20aedcd',
  recap: '89a18a34-b335-437c-9dea-1ecfdab77f4e',
  ipad: '76b4888a-3dff-4b88-a0b1-e2262a43502e',
} as const;
export type StoreIntent = keyof typeof productPages;

const byPath = new Map<string, StoreIntent>([
  ['/ai-running-coach','coach'], ['/ai-running-coaching-guide','coach'],
  ['/marathon-pace-chart','marathon'], ['/tools/marathon-fueling','marathon'],
  ['/half-marathon-pace-calculator','half'],
  ['/5k-pace-chart','shortRace'], ['/10k-pace-chart','shortRace'],
  ['/sample-run-analysis','analytics'], ['/features','analytics'],
  ['/tools/training-split-analyzer','analytics'], ['/tools/aerobic-decoupling-calculator','analytics'],
  ['/','gps'], ['/pricing','gps'], ['/strava','strava'],
  ['/garmin','garmin'], ['/garmin/setup','garmin'], ['/garmin/recovery','recovery'],
  ['/tools/race-predictor','race'], ['/tools/race-split-calculator','race'],
  ['/tools/heatmap','mileage'], ['/running-pace-calculator','mileage'],
  ['/proactive-running-coach','voice'], ['/running-year-in-review','recap'], ['/year-in-review','recap'],
]);

// Add only after Apple reports APPROVED and the public page shows the intended creative.
const verified: ReadonlySet<StoreIntent> = new Set();

export function storeLink(intent?: StoreIntent, live = verified): string {
  return intent && live.has(intent) && Object.hasOwn(productPages, intent)
    ? APP_STORE_URL + '?ppid=' + productPages[intent] : APP_STORE_URL;
}

export function storeLinkForPage(path: string, live = verified): string {
  return storeLink(byPath.get(path.split(/[?#]/,1)[0].replace(/\/$/, '') || '/'), live);
}

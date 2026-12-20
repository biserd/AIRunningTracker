import { z } from "zod";

export const periods = ["1","7","14","30","90"] as const;
export const audiences = ["new","returning"] as const;
export const devices = ["mobile","desktop","unknown"] as const;
export const providers = ["strava","garmin","both","none","unknown"] as const;
export const sources = ["dashboard","pricing","email","activity","other","unknown"] as const;
export type Channel = typeof sources[number];
export const filtersSchema = z.object({
  days: z.enum(periods).default("30"),
  audience: z.enum(["all",...audiences]).default("all"),
  device: z.enum(["all",...devices]).default("all"),
  provider: z.enum(["all",...providers]).default("all"),
}).strict();
export type Filters = z.infer<typeof filtersSchema>;
export type Context = { device?: typeof devices[number]; provider?: typeof providers[number]; offer?: "trial" | "monthly" };
export type Pair = { count: number; total: number };
export type Counts = {
  visitors: number; newVisitors: number; checkouts: number; trials: number; paid: number;
  billingEmails: number; trialOffers: number;
  trialClicks: number; monthlyClicks: number; unclassifiedClicks: number;
  actions: Record<string, number>;
  engagement: Pair; interest: Pair; intent: Pair; completion: Pair; conversion: Pair; newConversion: Pair; retention: Pair;
  legacyMatches: number;
  garmin: { visitors:number; waiting:number; samples:number; predictor:number; reports:number;
    opened:number; plans:number; checkout:number; trial:number; afterWaiting:number };
  channels: Record<Channel, { checkouts: number; trials: number; paid: number }>;
};
export type Period = { start: string; end: string; counts: Counts };
export type ConversionReport = {
  asOf: string; release: string; trackingStart: string | null;
  current: Period; before: Period; after: Period;
  comparable: boolean;
  segments: { group: "audience"|"device"|"provider"; value: string; visitors: number; trials: number; rate: Pair }[];
};

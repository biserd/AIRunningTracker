import { published } from "./publishedGuides";

export type RunnerGuide = {
  slug: string; title: string; description: string; published: string;
  tool: [string,string]; sections: [string,string][];
  sources?: [string,string][];
};

export function dateLabel(day:string) {
  return new Date(day+"T12:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",month:"long",day:"numeric",year:"numeric"});
}

export const runnersGuides: readonly RunnerGuide[] = [
  ...published,
  {published:"2026-12-12",slug:"how-to-analyze-a-strava-run", title:"How to analyze a Strava run", description:"Read elapsed time, compare like efforts and choose a useful next run without mistaking a pause for progress.", tool:["/sample-run-analysis","See two sample analyses"],
   sections:[
     ["Start with the job of the run","Was this an easy day or a race? Open the activity and note distance, elapsed time, moving time and terrain. Use elapsed time for a race. For an easy loop, compare the same time field on every attempt."],
     ["Account for pauses","A sample 5K takes 31:00 on the clock but only 29:00 in motion. That’s 6:12/km versus 5:48/km, a 24-second gap per kilometer. The two stopped minutes explain the entire difference. It isn’t evidence of better fitness."],
     ["Choose one comparison","Find three similar easy runs on the same terrain. With moving paces of 5:55, 6:00 and 6:05/km, the middle pace is 6:00. Today was 12 seconds quicker per kilometer. Check whether effort rose too."],
     ["Decide what changes","If this was supposed to be easy and felt harder, keep the next outing conversational. If conditions differed, repeat the comparison before revising training paces. Missing splits are not measured splits."]]},
  {published:"2026-12-12",slug:"is-my-running-improving", title:"How to tell if your running is improving",description:"Compare two groups of runs with a repeatable pace test and learn when a faster average is misleading.",tool:["/tools/training-pace-calculator","Set training ranges from a recent effort"],
   sections:[
     ["Choose a repeatable test","Pick a regular loop and a similar perceived effort. Compare three recent runs with three earlier ones. Keep surface, direction and pauses comparable. Don’t mix a recovery jog and a hard progression."],
     ["Compare the middle times","Example: earlier 5K times are 29:50, 30:00 and 31:40. Recent times are 29:10, 29:15 and 30:30. Sorting each group and taking the middle value gives 30:00 and 29:15. The difference is 45 seconds, or 9 seconds per kilometer."],
     ["Check the cost of going faster","If the new runs felt harder, test again before calling it progress. If the time stayed still but the same loop felt easier, record that too. A small sample can’t separate training from a tailwind."],
     ["Set the next check","Repeat on the same route after another training block. Use a recent hard effort, not these easy times, when setting training zones."]]},
  {published:"2026-12-12",slug:"estimate-marathon-finish-from-recent-runs",title:"How to estimate a marathon finish from recent runs",description:"Work from a recent race to a marathon estimate, check the assumptions and translate the result into checkpoints.",tool:["/tools/race-predictor","Model a marathon range"],
   sections:[
     ["Pick your evidence","Start with a recent, uninterrupted hard effort. Prefer a representative half marathon to an old 5K. Use race-clock elapsed time, including water stops. A goal time is not a race result."],
     ["Build a starting estimate","The basic Riegel estimate multiplies elapsed time by (target distance ÷ effort distance) raised to 1.06. For a 1:50:00 half marathon, 6,600 seconds × 2¹·⁰⁶ is about 13,761 seconds, roughly 3:49:21."],
     ["Test a different assumption","With a steeper slowdown exponent of 1.10, the same half gives about 3:55:47. That six-minute spread comes from a single assumption. It is not a confidence interval. The predictor adjusts the model using weekly distance and consistency."],
     ["Make a pacing decision","Look at comparable long runs and whether effort stayed manageable late. If fueling or endurance is untested, choosing the faster number just because it is available is risky. Check a more conservative goal against the marathon chart."]]}
];
export const alternatives=["strava","runna","garmin-connect"] as const;
export const comparisonPaths=["/compare",...alternatives.map(s=>"/compare/"+s+"-vs-runanalytics")];
export const guidePaths=runnersGuides.map(g=>"/blog/"+g.slug);

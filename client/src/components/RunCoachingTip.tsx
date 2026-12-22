export function RunCoachingTip({ tip }: { tip?: string }) {
  if (!tip) return null;
  return (
    <section className="my-4 rounded-xl border border-teal-200 bg-teal-50 p-4 text-teal-950" data-testid="free-run-tip">
      <h2 className="font-semibold">For your next run</h2>
      <p className="mt-1 text-sm leading-6">{tip}</p>
    </section>
  );
}

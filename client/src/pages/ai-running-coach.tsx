import { useEffect } from "react";
import { Link } from "wouter";
import { ArrowRight, MessageCircle, Smartphone } from "lucide-react";
import PublicHeader from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import { SEO } from "@/components/SEO";
import { useAuth } from "@/hooks/useAuth";
import { trackFunnelEvent } from "@/lib/analytics";
import { publicCoachHref } from "@shared/publicCoach";
import { TOOL_OFFER_KEY } from "@/lib/toolJourney";

const source = "ai_running_coach_landing";

export default function AICoachLanding() {
  const { isAuthenticated } = useAuth();
  const coachLink = publicCoachHref(isAuthenticated, source);
  useEffect(() => {
    trackFunnelEvent("tool_viewed", { source, capability: "ai_coach" }, { oncePerSession: true, dedupeParts: [source] });
  }, []);
  const onOpenCoach = () => {
    try { localStorage.setItem(TOOL_OFFER_KEY, JSON.stringify({ source, capability: "ai_coach", at: Date.now() })); } catch { /* Optional attribution. */ }
    trackFunnelEvent("tool_action", { source, capability: "ai_coach", action: "open_coach" }, { dedupeParts: [source, "open"] });
  };

  return (
    <div className="min-h-screen bg-background">
      <SEO
        title="AI Running Coach: Try a Free Chat | RunAnalytics"
        description="See what the RunAnalytics AI running coach can tell you after a run. Read a worked example, then sign in to try a free coaching chat."
        url="https://aitracker.run/ai-running-coach"
        type="website"
      />
      <PublicHeader />
      <main className="mx-auto max-w-4xl space-y-10 px-4 py-10 sm:px-6 sm:py-16">
        <header className="max-w-2xl">
          <p className="mb-2 text-sm font-semibold text-orange-800 dark:text-orange-300">RunAnalytics Coach</p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">AI Running Coach</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">RunAnalytics is an AI running coach for runners who want to turn their Strava runs into a plan for tomorrow. Ask a question for free, no Strava connection or trial required. Sign in to chat.</p>
                  <p className="mt-4 text-sm leading-6">Start with <a className="font-semibold underline" href="/sample-run-analysis">a sample run analysis</a> without signing in. With <a className="underline" href="/strava">Strava</a>, import up to 20 activities once and analyze one eligible run free. Premium adds ongoing sync, deeper coaching and training plans. <a className="underline" href="/pricing">Compare plans and trial terms</a>.</p>
        </header>

        <section className="rounded-2xl border bg-card p-5 sm:p-7" aria-labelledby="coach-example">
          <h2 id="coach-example" className="flex items-center gap-2 text-xl font-semibold"><MessageCircle aria-hidden="true" className="h-5 w-5 text-orange-700" /> What a coach answer looks like</h2>
          <p className="mt-2 text-sm text-muted-foreground">Worked example using sample running data, not a customer transcript.</p>
          <dl className="mt-5 space-y-4">
            <div className="rounded-xl bg-muted p-4">
              <dt className="font-semibold">Runner</dt>
              <dd className="mt-1">My last two easy runs were each 40 minutes. This one felt harder in the heat. Should I make up the pace tomorrow?</dd>
            </div>
            <div className="rounded-xl border border-orange-200 p-4 dark:border-orange-800">
              <dt className="font-semibold">Coach</dt>
              <dd className="mt-1">Don’t make up the pace. If you feel recovered tomorrow, keep the next easy run conversational and pace by effort. Compare your next two easy runs on a similar route and in similar weather before treating one hot day as a change in fitness.</dd>
            </div>
          </dl>
          <a className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-lg bg-orange-700 px-4 py-2 font-semibold text-white hover:bg-orange-800"
             href={coachLink} data-testid="hero-cta-start" onClick={onOpenCoach}>
            {isAuthenticated ? "Open your running coach" : "Sign in to try the free coach"} <ArrowRight aria-hidden="true" size={17} />
          </a>
          <p className="mt-2 text-sm text-muted-foreground">Start with the included free messages. You don’t need to start a trial to ask your first question.</p>
        </section>

        <section className="space-y-3" aria-labelledby="coach-inputs">
          <h2 id="coach-inputs" className="text-2xl font-semibold">Ask a question, with or without a run to share</h2>
          <p>Tell the coach what you’re deciding. If you connect Strava, eligible synced runs can provide training context. Direct Garmin sync brings run summaries and optional recovery information into RunAnalytics, but does not send that data to the AI coach.</p>
          <ul className="ml-5 list-disc space-y-2">
            <li>Work out why an easy run might have felt harder than expected.</li>
            <li>Ask what to do next after missing a workout or finishing a long run.</li>
            <li>Use a <Link href="/tools/race-predictor" className="underline">free race estimate</Link> as a starting point for a training conversation.</li>
          </ul>
        </section>

        <section className="space-y-3 border-t pt-6" aria-labelledby="coach-access">
          <h2 id="coach-access" className="text-2xl font-semibold">What’s free, and what Premium adds</h2>
          <p>Try the free messages before deciding whether you want more. Premium includes expanded coaching and training planning. See <Link href="/pricing" className="underline">current prices and trial terms</Link> before you choose.</p>
          <ul className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
            <li><Link href="/ios-app" className="inline-flex items-center gap-1 underline"><Smartphone aria-hidden="true" size={16} /> Coach on iPhone and iPad</Link></li>
            <li><Link href="/blog/ai-running-coach-complete-guide-2026" className="underline">How AI running coaching works</Link></li>
            <li><Link href="/proactive-running-coach" className="underline">Proactive coaching in messages</Link></li>
            <li><Link href="/privacy" className="underline">How we handle running data</Link></li>
          </ul>
        </section>
      </main>
      <Footer />
    </div>
  );
}

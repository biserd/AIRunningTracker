import { useState, useEffect } from 'react';
import { SEO } from "@/components/SEO";
import { Link, useSearch } from 'wouter';
import { ArrowLeft, Zap, Droplets, Calculator, AlertTriangle, CheckCircle2, TrendingUp, Sparkles } from 'lucide-react';
import AppHeader from '@/components/AppHeader';
import PublicHeader from '@/components/PublicHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/hooks/useAuth';
import {
  GEL_CATALOG,
  GUT_TRAINING_PRESETS,
  SODIUM_PRESETS,
  calculateFeedingEvents,
  fuelingInputErrors,
  calculateFuelingPlan,
  optimizeFuelingPlan,
  formatTimeDisplay,
  type FuelingInputs,
  type FeedingEvent,
  type FuelingPlan,
  type GelProduct
} from '@/lib/fuelingCalculator';
import Footer from '@/components/Footer';
import { FAQSchema } from "@/components/FAQSchema";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ToolEducationPanel } from "@/components/ToolEducationPanel";
import { ToolResultActions } from "@/components/ToolResultActions";
import { trackFunnelEvent } from "@/lib/analytics";
import { SignupResultTrialOffer } from "@/components/SignupResultTrialOffer";
import { DAY_FOURTEEN_FUELING_SOURCE } from "@shared/dayOneCoach";

const MARATHON_FUELING_FAQS = [
  {
    question: "How many grams of carbs should I consume per hour during a marathon?",
    answer: "Current research suggests 60-90g of carbs per hour for most marathoners, with well-trained guts tolerating up to 120g/hour using multiple transportable carbs (glucose + fructose mix). Beginners should start at 60g/hour and gradually increase through training. Faster runners (sub-3 hour) often target 80-100g/hour, while runners over 4 hours may do fine with 60-80g/hour. The key is training your gut to tolerate your race-day fueling plan through practice on long runs."
  },
  {
    question: "When should I take my first gel during a marathon?",
    answer: "Choose an early, repeatable schedule that you have practiced, rather than waiting until you feel depleted. This calculator lets you choose the first-gel time, interval and cutoff. A pre-start gel is listed separately and is not counted in the in-race grams per hour. Follow the product's instructions for water."
  },
  {
    question: "What's the difference between regular gels and isotonic gels?",
    answer: "Regular gels are concentrated carbohydrate solutions that need water to digest properly - always take them with water to avoid GI distress. Isotonic gels are pre-diluted to the same concentration as your blood, so they can be absorbed without additional water. While convenient, isotonic gels deliver less carbs per serving (20-25g vs 20-30g in regular gels), so you may need more of them. They're useful at crowded aid stations where getting water is difficult."
  },
  {
    question: "How much sodium do I need during a marathon?",
    answer: "Sodium needs vary substantially with sweat rate, sweat composition, conditions, fluid intake and health context. The calculator can organize a target you have chosen, but it cannot measure your losses or prevent hyponatremia. Practice conservatively and seek qualified guidance for medical concerns."
  },
  {
    question: "Should I use caffeine gels during my marathon?",
    answer: "Caffeine is optional and tolerance varies. The calculator shows the total caffeine in the selected gels; it does not include coffee, drinks or other supplements. The optimizer uses non-caffeinated products. Choose a caffeinated product manually only if it fits a plan you have already tested."
  },
  {
    question: "How do I avoid GI issues with my fueling plan?",
    answer: "Practice the intended products, concentration and timing during long runs. Begin with intake you already tolerate and adjust gradually. Follow the product instructions for water, avoid introducing new products on race day and reduce the target when gastrointestinal symptoms appear."
  }
];

export default function MarathonFuelingPlanner() {
  const { isAuthenticated } = useAuth();
  const search = useSearch();
  const [clientReady, setClientReady] = useState(false);
  useEffect(() => setClientReady(true), []);
  const fromDayFourteen = clientReady && new URLSearchParams(search).get("source") === DAY_FOURTEEN_FUELING_SOURCE;
  // Input state
  const [finishHours, setFinishHours] = useState('4');
  const [finishMinutes, setFinishMinutes] = useState('00');
  const [feedingInterval, setFeedingInterval] = useState('30');
  const [firstGelTime, setFirstGelTime] = useState('30');
  const [lastGelCutoff, setLastGelCutoff] = useState('15');
  const [preStartGel, setPreStartGel] = useState(true);
  
  const [carbTarget, setCarbTarget] = useState('80');
  const [carbPreset, setCarbPreset] = useState('80');
  const [useCustomCarb, setUseCustomCarb] = useState(false);
  
  const [sodiumTarget, setSodiumTarget] = useState('500');
  const [sodiumPreset, setSodiumPreset] = useState('500');
  const [useCustomSodium, setUseCustomSodium] = useState(false);
  
  const [drinkVolume, setDrinkVolume] = useState('500');
  const [drinkSodium, setDrinkSodium] = useState('1000');
  const [drinkCarbs, setDrinkCarbs] = useState('0');

  // Plan state
  const [feedingEvents, setFeedingEvents] = useState<FeedingEvent[]>([]);
  const [plan, setPlan] = useState<FuelingPlan | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const currentInputs: FuelingInputs = {
    finishTimeMinutes: Number(finishHours) * 60 + Number(finishMinutes), feedingIntervalMinutes: Number(feedingInterval),
    firstGelMinutes: Number(firstGelTime), lastGelCutoffMinutes: Number(lastGelCutoff), preStartGel,
    carbTargetPerHour: Number(useCustomCarb ? carbTarget : carbPreset), sodiumTargetPerHour: Number(useCustomSodium ? sodiumTarget : sodiumPreset),
    drinkVolumePerHour: Number(drinkVolume), drinkSodiumPerLiter: Number(drinkSodium), drinkCarbsPerLiter: Number(drinkCarbs),
  };
  const inputErrors = fuelingInputErrors(currentInputs);
  if (Number(finishMinutes) < 0 || Number(finishMinutes) > 59 || finishHours === "" || finishMinutes === "") inputErrors.push("Enter hours and minutes, with minutes between 0 and 59.");
  const scheduleText = plan ? [
    `Marathon practice schedule: ${finishHours}h ${finishMinutes}m`,
    `In-race carbohydrate: ${Math.round(plan.carbsPerHour)} g/h (${Math.round(plan.totalCarbs)} g total); chosen target ${currentInputs.carbTargetPerHour} g/h.`,
    `In-race sodium: ${Math.round(plan.sodiumPerHour)} mg/h; drink ${drinkVolume} ml/h.`,
    `Pre-start carbohydrate: ${plan.preStartCarbs} g (separate). Caffeine in all gels: ${plan.totalCaffeine} mg.`,
    ...feedingEvents.map(event => `${event.isPreStart ? "Pre-start " : ""}${event.timeDisplay}: ${GEL_CATALOG.find(g => g.id === event.gelId)?.brand} ${GEL_CATALOG.find(g => g.id === event.gelId)?.name}`),
    "Practice during a long run. Confirm product labels, water instructions, aid stations and tolerance before race day.",
  ].join("\n") : "";

  // Regenerate feeding schedule when schedule parameters change
  useEffect(() => {
    const inputs: FuelingInputs = {
      finishTimeMinutes: parseInt(finishHours) * 60 + parseInt(finishMinutes),
      feedingIntervalMinutes: parseInt(feedingInterval),
      firstGelMinutes: parseInt(firstGelTime),
      lastGelCutoffMinutes: parseInt(lastGelCutoff),
      preStartGel,
      carbTargetPerHour: parseInt(useCustomCarb ? carbTarget : carbPreset),
      sodiumTargetPerHour: parseInt(useCustomSodium ? sodiumTarget : sodiumPreset),
      drinkVolumePerHour: parseInt(drinkVolume),
      drinkSodiumPerLiter: parseInt(drinkSodium),
      drinkCarbsPerLiter: parseInt(drinkCarbs)
    };

    const events = calculateFeedingEvents(inputs);
    setFeedingEvents(events);
  }, [finishHours, finishMinutes, feedingInterval, firstGelTime, lastGelCutoff, preStartGel]);

  // Recalculate plan whenever feedingEvents or nutrition targets change
  useEffect(() => {
    const inputs: FuelingInputs = {
      finishTimeMinutes: parseInt(finishHours) * 60 + parseInt(finishMinutes),
      feedingIntervalMinutes: parseInt(feedingInterval),
      firstGelMinutes: parseInt(firstGelTime),
      lastGelCutoffMinutes: parseInt(lastGelCutoff),
      preStartGel,
      carbTargetPerHour: parseInt(useCustomCarb ? carbTarget : carbPreset),
      sodiumTargetPerHour: parseInt(useCustomSodium ? sodiumTarget : sodiumPreset),
      drinkVolumePerHour: parseInt(drinkVolume),
      drinkSodiumPerLiter: parseInt(drinkSodium),
      drinkCarbsPerLiter: parseInt(drinkCarbs)
    };

    if (fuelingInputErrors(inputs).length || Number(finishMinutes) > 59 || finishHours === "" || finishMinutes === "") { setPlan(null); return; }
    const calculatedPlan = calculateFuelingPlan(inputs, feedingEvents);
    setPlan(calculatedPlan);
  }, [feedingEvents, carbTarget, carbPreset, useCustomCarb, sodiumTarget, sodiumPreset, useCustomSodium,
      drinkVolume, drinkSodium, drinkCarbs, finishHours, finishMinutes, feedingInterval, 
      firstGelTime, lastGelCutoff, preStartGel]);

  const handleOptimize = () => {
    if (inputErrors.length) return;
    const inputs: FuelingInputs = {
      finishTimeMinutes: parseInt(finishHours) * 60 + parseInt(finishMinutes),
      feedingIntervalMinutes: parseInt(feedingInterval),
      firstGelMinutes: parseInt(firstGelTime),
      lastGelCutoffMinutes: parseInt(lastGelCutoff),
      preStartGel,
      carbTargetPerHour: parseInt(useCustomCarb ? carbTarget : carbPreset),
      sodiumTargetPerHour: parseInt(useCustomSodium ? sodiumTarget : sodiumPreset),
      drinkVolumePerHour: parseInt(drinkVolume),
      drinkSodiumPerLiter: parseInt(drinkSodium),
      drinkCarbsPerLiter: parseInt(drinkCarbs)
    };

    const optimized = optimizeFuelingPlan(inputs, feedingEvents);
    setFeedingEvents(optimized);
    trackFunnelEvent("tool_action", { source: "marathon_fueling", capability: "fueling_plan", action: "optimize_schedule" }, { dedupeParts: ["fueling", "optimize"] });
  };

  const updateGelAtEvent = (index: number, gelId: string) => {
    const updated = [...feedingEvents];
    updated[index] = { ...updated[index], gelId };
    setFeedingEvents(updated);
  };

  const getGaugeColor = (actual: number, target: number, type: 'carbs' | 'sodium') => {
    const percentage = (actual / target) * 100;
    if (type === 'carbs') {
      if (percentage < 85) return 'bg-red-500';
      if (percentage > 110) return 'bg-yellow-500';
      return 'bg-green-500';
    } else {
      if (percentage < 70) return 'bg-red-500';
      if (percentage < 90) return 'bg-yellow-500';
      return 'bg-green-500';
    }
  };

  return (
    <>
      <SEO
        title="Marathon Fueling Calculator: Carbs, Gels & Race Schedule"
        description="Build a marathon fueling schedule from finish time, practiced carb targets, gels and drink mix. See in-race grams per hour and copy a plan to test on a long run."
        keywords="marathon fueling, gel timing calculator, marathon nutrition plan, race nutrition, running gel schedule"
        url="https://aitracker.run/tools/marathon-fueling"
        structuredData={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "Marathon Fueling Calculator",
          "applicationCategory": "HealthApplication",
          "operatingSystem": "Web",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "description": "Turn a practiced carbohydrate target and product choice into a marathon fueling schedule with transparent limitations."
        }}
      />
      <FAQSchema faqs={MARATHON_FUELING_FAQS} />

      <div className="min-h-screen bg-gradient-to-b from-background to-muted/20">
        <PublicHeader />
        
        <div className="container mx-auto px-4 py-8 max-w-7xl">
          <div className="mb-8">
            <h1 className="text-4xl font-bold mb-3" data-testid="text-page-title">Marathon Fueling Calculator</h1>
            <p className="text-xl text-muted-foreground" data-testid="text-page-description">
              Turn a practiced intake target into a simple race schedule, then rehearse it in training.
              Check your <Link href="/tools/race-predictor" className="text-blue-600 hover:text-blue-800 underline">race time estimate</Link> to plan for realistic time on course.
            </p>
          </div>

          <p className="mb-5 text-slate-700">Free to use without an account. Enter a realistic finish time, the intake you have practiced and the nutrition on your product labels. Defaults illustrate the arithmetic; they are not recommended intake targets. Results update as you edit; pre-start fuel is counted separately.</p>
          {inputErrors.length > 0 && <div role="alert" className="mb-5 rounded-xl border border-red-300 bg-red-50 p-4"><h2 className="font-semibold">Check your inputs</h2><ul className="list-disc pl-5">{inputErrors.map(e => <li key={e}>{e}</li>)}</ul></div>}

          <div className="grid lg:grid-cols-3 gap-6">
            {/* Left Column - Inputs */}
            <div className="lg:col-span-1 space-y-6">
              {/* Race Time */}
              <Card data-testid="card-race-time">
                <CardHeader>
                  <CardTitle className="text-lg">Race Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="finish-hours">Projected Finish Time</Label>
                    <div className="flex gap-2 mt-2">
                      <div className="flex-1">
                        <Input
                          id="finish-hours"
                          type="number"
                          min="2"
                          max="8"
                          value={finishHours}
                          onChange={(e) => setFinishHours(e.target.value)}
                          placeholder="Hours"
                          data-testid="input-finish-hours"
                        />
                        <span className="text-xs text-muted-foreground">Hours</span>
                      </div>
                      <div className="flex-1">
                        <Input
                          id="finish-minutes"
                          aria-label="Finish time minutes"
                          type="number"
                          min="0"
                          max="59"
                          value={finishMinutes}
                          onChange={(e) => setFinishMinutes(e.target.value)}
                          placeholder="Minutes"
                          data-testid="input-finish-minutes"
                        />
                        <span className="text-xs text-muted-foreground">Minutes</span>
                      </div>
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="feeding-interval">Feeding Interval (minutes)</Label>
                    <Input
                      id="feeding-interval"
                      type="number"
                      min="20"
                      max="45"
                      value={feedingInterval}
                      onChange={(e) => setFeedingInterval(e.target.value)}
                      className="mt-2"
                      data-testid="input-feeding-interval"
                    />
                    <p className="text-xs text-muted-foreground mt-1">Typical: 25-35 minutes</p>
                  </div>

                  <div>
                    <Label htmlFor="first-gel">First Gel At (minutes)</Label>
                    <Input
                      id="first-gel"
                      type="number"
                      min="15"
                      max="60"
                      value={firstGelTime}
                      onChange={(e) => setFirstGelTime(e.target.value)}
                      className="mt-2"
                      data-testid="input-first-gel"
                    />
                  </div>

                  <div>
                    <Label htmlFor="cutoff">Last Gel Cutoff (minutes before finish)</Label>
                    <Input
                      id="cutoff"
                      type="number"
                      min="0"
                      max="30"
                      value={lastGelCutoff}
                      onChange={(e) => setLastGelCutoff(e.target.value)}
                      className="mt-2"
                      data-testid="input-cutoff"
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    <Label htmlFor="pre-start">Pre-Start Gel (10 min before)</Label>
                    <Switch
                      id="pre-start"
                      checked={preStartGel}
                      onCheckedChange={setPreStartGel}
                      data-testid="switch-pre-start"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* Nutrition Targets */}
              <Card data-testid="card-nutrition-targets">
                <CardHeader>
                  <CardTitle className="text-lg">Nutrition Targets</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <Label>Carb Target (g/h)</Label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">Custom</span>
                        <Switch
                          checked={useCustomCarb}
                          onCheckedChange={setUseCustomCarb}
                          data-testid="switch-custom-carb"
                        />
                      </div>
                    </div>
                    {!useCustomCarb ? (
                      <Select value={carbPreset} onValueChange={setCarbPreset}>
                        <SelectTrigger data-testid="select-carb-preset">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {GUT_TRAINING_PRESETS.map(preset => (
                            <SelectItem key={preset.value} value={preset.value.toString()}>
                              {preset.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        type="number"
                        min="40"
                        max="140"
                        value={carbTarget}
                        onChange={(e) => setCarbTarget(e.target.value)}
                        data-testid="input-carb-custom"
                      />
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <Label>Sodium Target (mg/h)</Label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">Custom</span>
                        <Switch
                          checked={useCustomSodium}
                          onCheckedChange={setUseCustomSodium}
                          data-testid="switch-custom-sodium"
                        />
                      </div>
                    </div>
                    {!useCustomSodium ? (
                      <Select value={sodiumPreset} onValueChange={setSodiumPreset}>
                        <SelectTrigger data-testid="select-sodium-preset">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {SODIUM_PRESETS.map(preset => (
                            <SelectItem key={preset.value} value={preset.value.toString()}>
                              {preset.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        type="number"
                        min="200"
                        max="1200"
                        value={sodiumTarget}
                        onChange={(e) => setSodiumTarget(e.target.value)}
                        data-testid="input-sodium-custom"
                      />
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Drink Strategy */}
              <Card data-testid="card-drink-strategy">
                <CardHeader>
                  <CardTitle className="text-lg">Drink Strategy</CardTitle>
                  <CardDescription>Hydration and electrolytes from drinks</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Label htmlFor="drink-volume">Volume Per Hour (ml)</Label>
                    <Input
                      id="drink-volume"
                      type="number"
                      min="0"
                      max="1000"
                      value={drinkVolume}
                      onChange={(e) => setDrinkVolume(e.target.value)}
                      className="mt-2"
                      data-testid="input-drink-volume"
                    />
                  </div>

                  <div>
                    <Label htmlFor="drink-sodium">Sodium Concentration (mg/L)</Label>
                    <Input
                      id="drink-sodium"
                      type="number"
                      min="0"
                      max="2000"
                      value={drinkSodium}
                      onChange={(e) => setDrinkSodium(e.target.value)}
                      className="mt-2"
                      data-testid="input-drink-sodium"
                    />
                  </div>

                  <div>
                    <Label htmlFor="drink-carbs">Carbs in Drink (g/L)</Label>
                    <Input
                      id="drink-carbs"
                      type="number"
                      min="0"
                      max="100"
                      value={drinkCarbs}
                      onChange={(e) => setDrinkCarbs(e.target.value)}
                      className="mt-2"
                      data-testid="input-drink-carbs"
                    />
                    <p className="text-xs text-muted-foreground mt-1">Optional: 0-60 g/L typical</p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Right Column - Results */}
            <div className="lg:col-span-2 space-y-6">
              {/* Gauges */}
              {plan && (
                <div className="grid md:grid-cols-2 gap-4">
                  <Card data-testid="card-carb-gauge">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-lg flex items-center gap-2">
                          <Zap className="w-5 h-5" />
                          Carbohydrates
                        </CardTitle>
                        <span className="text-2xl font-bold" data-testid="text-carb-rate">
                          {Math.round(plan.carbsPerHour)} g/h
                        </span>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span>Target: {useCustomCarb ? carbTarget : carbPreset} g/h</span>
                          <span data-testid="text-carb-percentage">
                            {Math.round((plan.carbsPerHour / parseInt(useCustomCarb ? carbTarget : carbPreset)) * 100)}%
                          </span>
                        </div>
                        <div className="h-3 bg-muted rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${getGaugeColor(plan.carbsPerHour, parseInt(useCustomCarb ? carbTarget : carbPreset), 'carbs')}`}
                            style={{ width: `${Math.min(100, (plan.carbsPerHour / parseInt(useCustomCarb ? carbTarget : carbPreset)) * 100)}%` }}
                            data-testid="gauge-carb-bar"
                          />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Total: {Math.round(plan.totalCarbs)}g over race
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  <Card data-testid="card-sodium-gauge">
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-lg flex items-center gap-2">
                          <Droplets className="w-5 h-5" />
                          Sodium
                        </CardTitle>
                        <span className="text-2xl font-bold" data-testid="text-sodium-rate">
                          {Math.round(plan.sodiumPerHour)} mg/h
                        </span>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span>Target: {useCustomSodium ? sodiumTarget : sodiumPreset} mg/h</span>
                          <span data-testid="text-sodium-percentage">
                            {Math.round((plan.sodiumPerHour / parseInt(useCustomSodium ? sodiumTarget : sodiumPreset)) * 100)}%
                          </span>
                        </div>
                        <div className="h-3 bg-muted rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${getGaugeColor(plan.sodiumPerHour, parseInt(useCustomSodium ? sodiumTarget : sodiumPreset), 'sodium')}`}
                            style={{ width: `${Math.min(100, (plan.sodiumPerHour / parseInt(useCustomSodium ? sodiumTarget : sodiumPreset)) * 100)}%` }}
                            data-testid="gauge-sodium-bar"
                          />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Total: {Math.round(plan.totalSodium)}mg over race
                        </p>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* Warnings */}
              {plan && plan.warnings.length > 0 && (
                <Card className="border-yellow-500/50 bg-yellow-50/50 dark:bg-yellow-950/20" data-testid="card-warnings">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2 text-yellow-700 dark:text-yellow-400">
                      <AlertTriangle className="w-5 h-5" />
                      Recommendations
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2">
                      {plan.warnings.map((warning, index) => (
                        <li key={index} className="text-sm" data-testid={`text-warning-${index}`}>
                          • {warning}
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}

              {/* Feeding Timeline */}
              <Card data-testid="card-timeline">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg">Feeding Schedule</CardTitle>
                      <CardDescription>
                        {feedingEvents.length} total gels • Tap to change gel brand
                      </CardDescription>
                    </div>
                    <Button onClick={handleOptimize} className="bg-strava-orange text-white hover:bg-strava-orange/90" size="sm" data-testid="button-optimize">
                      <TrendingUp className="w-4 h-4 mr-2" />
                      Suggest non-caffeinated gels
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  {feedingEvents.length === 0 ? (
                    <p className="text-muted-foreground text-center py-8">
                      No feeding events. Adjust your race time or settings.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {feedingEvents.map((event, index) => {
                        const gel = GEL_CATALOG.find(g => g.id === event.gelId);
                        return (
                          <div key={index} className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg" data-testid={`event-${index}`}>
                            <div className="flex-shrink-0 w-16 font-mono font-semibold">
                              {event.timeDisplay}
                            </div>
                            <div className="flex-1">
                              <Select value={event.gelId} onValueChange={(value) => updateGelAtEvent(index, value)}>
                                <SelectTrigger className="h-auto py-2" data-testid={`select-gel-${index}`}>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {GEL_CATALOG.filter(g => !g.unverified).map(g => (
                                    <SelectItem key={g.id} value={g.id}>
                                      <div className="flex flex-col">
                                        <span className="font-medium">{g.brand} {g.name}</span>
                                        <span className="text-xs text-muted-foreground">
                                          {g.carbsPerGel}g carbs • {g.sodiumPerGel}mg sodium
                                          {g.caffeinePerGel > 0 && ` • ${g.caffeinePerGel}mg caffeine`}
                                        </span>
                                      </div>
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            {event.isPreStart && (
                              <span className="text-xs bg-blue-500/20 text-blue-700 dark:text-blue-400 px-2 py-1 rounded">
                                Pre-Start
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Shopping List */}
              {plan && plan.gelBreakdown.length > 0 && (
                <Card data-testid="card-shopping-list">
                  <CardHeader>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5" />
                      Shopping List
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {plan.gelBreakdown.map((item, index) => (
                        <div key={index} className="flex justify-between items-center" data-testid={`shopping-item-${index}`}>
                          <div>
                            <p className="font-medium">{item.gel.brand} {item.gel.name}</p>
                            <p className="text-sm text-muted-foreground">
                              {item.gel.carbsPerGel}g carbs • {item.gel.sodiumPerGel}mg sodium per gel
                            </p>
                          </div>
                          <span className="text-xl font-bold">{item.count}×</span>
                        </div>
                      ))}
                      <Separator />
                      <div className="pt-2">
                        <p className="font-medium">Drink Requirements</p>
                        <p className="text-sm text-muted-foreground">
                          {Math.round((parseInt(drinkVolume) * (parseInt(finishHours) * 60 + parseInt(finishMinutes))) / 60)} ml total
                          ({drinkVolume} ml/h @ {drinkSodium} mg/L sodium)
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
              {plan && inputErrors.length === 0 && <section className="rounded-xl border bg-white p-5" aria-label="Practice this fueling schedule">
                <h2 className="font-bold text-xl">Rehearse this schedule on a long run</h2>
                <p className="my-3 text-sm">In-race plan: <strong>{Math.round(plan.totalCarbs)} g total ({Math.round(plan.carbsPerHour)} g/h)</strong> from gels and your drink. {plan.inRaceGels} in-race gels. Pre-start: {plan.preStartCarbs} g, excluded from the hourly result. All gels together contain {plan.totalCaffeine} mg caffeine; other sources are not included.</p>
                <Button disabled={!scheduleText} onClick={async () => { try { await navigator.clipboard.writeText(scheduleText); setReviewed(true); setCopyStatus("Practice schedule copied."); trackFunnelEvent("tool_action", { source: "marathon_fueling", capability: "fueling_plan", action: "copy_schedule" }, { dedupeParts: ["fueling", "copy"] }); } catch { setCopyStatus("Copy is unavailable. Use Print to keep the schedule."); } }}>Copy practice schedule</Button>
                <Button variant="outline" className="ml-3" onClick={() => { setReviewed(true); trackFunnelEvent("tool_action", { source: "marathon_fueling", capability: "fueling_plan", action: "print_schedule" }, { dedupeParts: ["fueling", "print"] }); window.print(); }}>Print</Button>
                <p role="status" className="text-sm mt-3">{copyStatus}</p>
                {fromDayFourteen ? (
                  <>
                    {!reviewed && <Button variant="outline" data-testid="button-review-fueling" disabled={!scheduleText} onClick={() => setReviewed(true)}>Use this schedule</Button>}
                    {reviewed && scheduleText && <SignupResultTrialOffer after="fueling" source={DAY_FOURTEEN_FUELING_SOURCE} />}
                  </>
                ) : reviewed && <ToolResultActions source="marathon_fueling_result" capability="fueling_plan" title="My marathon fueling schedule" summary={scheduleText} />}
              </section>}
            </div>
          </div>

          {/* Educational Content */}
          <Card className="mt-8" data-testid="card-education">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="w-5 h-5" />
                How to Use This Calculator
              </CardTitle>
            </CardHeader>
            <CardContent className="prose prose-sm max-w-none dark:prose-invert">
              <h3>Getting Started</h3>
              <ol>
                <li><strong>Enter your projected finish time</strong> - Be realistic based on training</li>
                <li><strong>Set your nutrition targets</strong> - Use presets or customize based on your gut training</li>
                <li><strong>Configure drink strategy</strong> - Plan your hydration and electrolyte intake</li>
                <li><strong>Review the timeline</strong> - Create simple prompts you can rehearse and adjust</li>
                <li><strong>Suggest non-caffeinated gels</strong> - Review the proposed products against your practiced targets</li>
              </ol>

              <h3>Understanding the Gauges</h3>
              <ul>
                <li><strong className="text-green-600">Green</strong>: Close to the target you entered</li>
                <li><strong className="text-yellow-600">Yellow</strong>: Review the difference from your chosen target</li>
                <li><strong className="text-red-600">Red</strong>: A larger gap from your chosen target</li>
              </ul>

              <h3>Key Principles</h3>
              <ul>
                <li><strong>Feeding interval matters</strong>: 30 min = ~2 gels/hour. Shorter intervals = more gels = higher carb intake</li>
                <li><strong>Gut training is essential</strong>: Don't try 100g/h in a race if you haven't trained for it</li>
                <li><strong>Balance gels + drinks</strong>: Gels for carbs, drinks for hydration and sodium</li>
                <li><strong>Test in training</strong>: Never try a new fueling strategy on race day</li>
              </ul>

              <h3>Common Strategies</h3>
              <p><strong>Worked example: 4 hours, 60 g/h chosen target.</strong> Enter 4:00, start at 30 minutes, use a 30-minute interval and a 15-minute finish cutoff. Set drink carbs to 15 g/L at 500 mL/h. Choose a 30 g gel for each of the seven in-race events.</p>
              <p><strong>Check the result:</strong> 210 g from gels + 30 g from drink = 240 g during the race, or 60 g/h. Any pre-start gel is counted separately. Copy the practice schedule to rehearse it in training.</p>
              <p>This is arithmetic, not a prescribed intake. Use familiar products, check the current labels and rehearse timing, water access and tolerance. <Link href="/blog/marathon-fueling-calculator-guide" className="underline text-orange-800">Read the full fueling guide</Link>.</p>
            </CardContent>
          </Card>

          {/* FAQ Section */}
          <Card className="mt-8">
            <CardHeader>
              <CardTitle className="text-2xl">Frequently Asked Questions</CardTitle>
              <CardDescription>
                Expert guidance on marathon fueling, gel timing, and race nutrition strategy
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Accordion type="single" collapsible className="w-full">
                {MARATHON_FUELING_FAQS.map((faq, index) => (
                  <AccordionItem key={index} value={`item-${index}`}>
                    <AccordionTrigger className="text-left">
                      {faq.question}
                    </AccordionTrigger>
                    <AccordionContent className="text-gray-700">
                      {faq.answer}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6"><ToolEducationPanel variant="marathon-fueling" /></div>
        <Footer />
      </div>
    </>
  );
}

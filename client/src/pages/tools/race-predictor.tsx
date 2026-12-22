import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Link, useLocation, useSearch } from "wouter";
import { ArrowRight, Trophy, Info, Calculator, Activity as ActivityIcon, Target, TrendingUp, Zap } from "lucide-react";
import Footer from "@/components/Footer";
import { useAuth } from "@/hooks/useAuth";
import { SEO } from "@/components/SEO";
import AppHeader from "@/components/AppHeader";
import PublicHeader from "@/components/PublicHeader";
import { lazy, Suspense, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

// Recharts is heavy (~150KB+ gzipped) and the chart only renders AFTER
// the user clicks Calculate. Defer the import so it doesn't bloat the
// initial bundle / hurt mobile LCP.
const RacePredictorChart = lazy(() => import("./race-predictor-chart"));
import { 
  RacePredictionInput, 
  RacePredictionResult, 
  formatTime, 
  formatPace, 
  paceKmToMile 
} from "@shared/racePrediction";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { FAQSchema } from "@/components/FAQSchema";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { ToolEducationPanel } from "@/components/ToolEducationPanel";
import { ToolResultActions } from "@/components/ToolResultActions";
import { trackFunnelEvent } from "@/lib/analytics";
import { racePredictorCopy } from "@shared/searchPageCopy";
import { DAY_ONE_COACH_DASHBOARD, DAY_ONE_COACH_SIGN_IN, DAY_ONE_COACH_SOURCE, DAY_SEVEN_RACE_SOURCE } from "@shared/dayOneCoach";
import { SignupResultTrialOffer } from "@/components/SignupResultTrialOffer";
import { STARTER_SOURCE } from "@shared/starterJourney";
import { trackStarterAction } from "@/lib/starterJourney";
import { afterSignupEmailClick } from "@/lib/signupEmailAttribution";
import { DAY_SEVEN_RACE_REVIEW, LATEST_RACE_ESTIMATE, RACE_GOALS, raceEstimate, raceWeekTip, type RaceEstimate } from "@shared/daySevenRace";

const manualInputSchema = z.object({
  baseDistance: z.coerce.number().min(0.5, "Minimum 0.5").max(50, "Maximum 50"),
  baseDistanceUnit: z.enum(["km", "miles"]),
  baseTimeHours: z.coerce.number().min(0, "Invalid hours").max(10, "Maximum 10 hours"),
  baseTimeMinutes: z.coerce.number().min(0, "Invalid minutes").max(59, "Maximum 59 minutes"),
  baseTimeSeconds: z.coerce.number().min(0, "Invalid seconds").max(59, "Maximum 59 seconds"),
  targetDistance: z.coerce.number().min(5000, "Invalid target distance"),
  weeklyMileage: z.coerce.number().min(10, "Minimum 10 km/week").max(200, "Maximum 200 km/week"),
  trainingConsistency: z.coerce.number().min(0, "Minimum 0").max(1, "Maximum 1"),
  courseAdjustment: z.coerce.number().min(-600, "Too negative").max(600, "Too positive"),
  weatherAdjustment: z.coerce.number().min(-600, "Too negative").max(600, "Too positive"),
});

type ManualInputFormData = z.infer<typeof manualInputSchema>;

const RACE_DISTANCES = [
  { label: "5K", value: 5000 },
  { label: "10K", value: 10000 },
  { label: "Half Marathon", value: 21097 },
  { label: "Marathon", value: 42195 },
];

const RACE_PREDICTOR_FAQS = [
  {
    question: "How accurate is the race time predictor?",
    answer: "The predictor uses the Riegel model with adjustments for training volume and consistency. It is an estimate, not a calibrated probability forecast. A recent all-out effort at a similar distance generally provides a more useful input than an old or easy run."
  },
  {
    question: "What is the Riegel formula and how does it work?",
    answer: "The Riegel relationship is T2 = T1 × (D2/D1)^k, where T is time, D is distance and k describes slowdown across distances. A common baseline is 1.06. This calculator adjusts k using the training volume and consistency you enter. Those adjustments are planning assumptions; they have not been calibrated as an individual accuracy guarantee."
  },
  {
    question: "What base race distance should I use for prediction?",
    answer: "Use a recent race or sustained hard effort that represents current fitness and is reasonably close to your target distance. A half-marathon result offers more relevant marathon context than a short sprint, but distance-specific endurance still matters. An easy run, interval session or stopped activity is not equivalent to a continuous race result."
  },
  {
    question: "How do training volume and consistency affect predictions?",
    answer: "The model changes the fatigue exponent according to the weekly kilometres and consistency input. This changes the assumed slowdown over longer distances. It does not inspect your complete training history in manual mode or prove that a particular mileage makes you ready for a marathon."
  },
  {
    question: "When should I adjust for course difficulty and weather?",
    answer: "Course and weather adjustments are seconds you choose to add or subtract from the modeled finish time. The calculator does not fetch a course profile or forecast and does not estimate those penalties for you. Leave them at zero for a baseline, then use a conservative scenario when you have relevant experience of the conditions."
  },
  {
    question: "Can I use this tool with Strava activities?",
    answer: "Yes. Sign in, connect Strava from your dashboard and sync your runs, then choose From Strava. The picker lists up to 100 saved activities from the last 90 days, filtered to runs of at least 3 km and 10 minutes. You choose a race or hard effort yourself; we do not detect race effort automatically. Elapsed time is used when available, otherwise moving time. Manual entry is free and needs no account."
  }
];

export default function RacePredictor() {
  const { isAuthenticated, user } = useAuth();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const search = new URLSearchParams(useSearch());
  // The public tool is server-rendered without query-specific markup.
  const [clientReady, setClientReady] = useState(false);
  useEffect(() => {
    setClientReady(true);
    trackFunnelEvent("tool_viewed",{source:"race_predictor_result",capability:"race_prediction"},{oncePerSession:true,dedupeParts:["race_predictor_result"]});
  }, []);
  const fromDayOne = clientReady && search.get("source") === DAY_ONE_COACH_SOURCE;
  const fromDaySeven = clientReady && search.get("source") === DAY_SEVEN_RACE_SOURCE;
  const reviewDaySeven = fromDaySeven && search.get("mode") === "review";
  const stayOnTool = search.get("mode") === "tool";
  useEffect(() => {
    let alive = true;
    if (fromDayOne && !stayOnTool && isAuthenticated) afterSignupEmailClick(() => { if (alive) navigate(DAY_ONE_COACH_DASHBOARD, { replace: true }); });
    return () => { alive = false; };
  }, [fromDayOne, isAuthenticated, navigate, stayOnTool]);
  const { toast } = useToast();
  const [result, setResult] = useState<RacePredictionResult | null>(null);
  const [resultDistance, setResultDistance] = useState<number>(42195);
  const [activeTab, setActiveTab] = useState<string>("manual");
  const [selectedActivityId, setSelectedActivityId] = useState<number | null>(null);
  const [selectedPaceTier, setSelectedPaceTier] = useState<number>(2);
  const estimateKey = [LATEST_RACE_ESTIMATE, user?.id];
  const savedEstimate = useQuery<{ estimate: RaceEstimate | null }>({
    queryKey: estimateKey, queryFn: () => apiRequest(LATEST_RACE_ESTIMATE),
    enabled: reviewDaySeven && Boolean(isAuthenticated && user), retry: false,
  });
  const currentEstimate = result && raceEstimate(resultDistance, result);
  const priorEstimate = savedEstimate.data?.estimate;

  const { data: activitiesData, isLoading: isLoadingActivities, isError: activitiesError, refetch: retryActivities } = useQuery({
    queryKey: ['/api/race-predictor/suitable-activities'],
    enabled: isAuthenticated && activeTab === "strava",
  });

  const form = useForm<ManualInputFormData>({
    resolver: zodResolver(manualInputSchema),
    defaultValues: {
      baseDistance: 10,
      baseDistanceUnit: "km",
      baseTimeHours: 0,
      baseTimeMinutes: 45,
      baseTimeSeconds: 0,
      targetDistance: 42195,
      weeklyMileage: 50,
      trainingConsistency: 0.7,
      courseAdjustment: 0,
      weatherAdjustment: 0,
    }
  });

  const calculateMutation = useMutation({
    mutationFn: async (input: RacePredictionInput) => {
      return apiRequest('/api/race-predictor/calculate', 'POST', input);
    },
    onSuccess: (data, input) => {
      setResult(data as RacePredictionResult);
      setResultDistance(input.targetDistance);
      const estimate = raceEstimate(input.targetDistance, data as RacePredictionResult);
      if (estimate && isAuthenticated && user) {
        void apiRequest(LATEST_RACE_ESTIMATE, "PUT", estimate).then(() => {
          queryClient.setQueryData(estimateKey, { estimate });
        }).catch(() => { /* The free prediction remains usable without a saved copy. */ });
      }
      if (search.get("source") === STARTER_SOURCE && Number.isFinite(data?.predictedTime)) trackStarterAction(user?.id, "prediction_completed");
    },
    onError: (error: any) => {
      toast({
        title: "Calculation Error",
        description: error.message || "Failed to calculate race prediction",
        variant: "destructive"
      });
    }
  });

  const onSubmit = (data: ManualInputFormData) => {
    trackFunnelEvent("tool_action",{source:"race_predictor_result",capability:"race_prediction",action:"estimate_requested"},{oncePerSession:true,dedupeParts:["race_predictor_result","estimate"]});
    const totalSeconds = (data.baseTimeHours * 3600) + (data.baseTimeMinutes * 60) + data.baseTimeSeconds;
    if (totalSeconds < 180) {
      toast({
        title: "Invalid Time",
        description: "Finish time must be at least 3 minutes",
        variant: "destructive"
      });
      return;
    }
    const distanceInMeters = data.baseDistanceUnit === "km" 
      ? data.baseDistance * 1000 
      : data.baseDistance * 1609.344;
    if (distanceInMeters < 1000) {
      toast({
        title: "Invalid Distance",
        description: "Distance must be at least 1km or 0.6 miles",
        variant: "destructive"
      });
      return;
    }
    const input: RacePredictionInput = {
      baseEffort: {
        distance: distanceInMeters,
        time: totalSeconds,
      },
      targetDistance: data.targetDistance,
      weeklyMileage: data.weeklyMileage,
      trainingConsistency: data.trainingConsistency,
      courseAdjustment: data.courseAdjustment,
      weatherAdjustment: data.weatherAdjustment,
    };
    calculateMutation.mutate(input);
  };

  const handleActivitySelect = async (activityId: number) => {
    try {
      if (!(await form.trigger())) return;
      setSelectedActivityId(activityId);
      const activity = (activitiesData as any).activities.find((a: any) => a.id === activityId);
      
      if (!activity) return;

      const input: RacePredictionInput = {
        baseEffort: {
          distance: activity.distance,
          time: activity.raceTime || activity.movingTime,
          activityName: activity.name,
          date: activity.startDate,
        },
        targetDistance: form.getValues("targetDistance"),
        weeklyMileage: form.getValues("weeklyMileage"),
        trainingConsistency: form.getValues("trainingConsistency"),
        courseAdjustment: form.getValues("courseAdjustment"),
        weatherAdjustment: form.getValues("weatherAdjustment"),
      };

      calculateMutation.mutate(input);
    } catch (error) {
      console.error("Error selecting activity:", error);
    }
  };

  const getConfidenceChartData = () => {
    if (!result) return [];
    
    const targetDistanceKm = resultDistance / 1000;
    const splits = Math.ceil(targetDistanceKm);
    const data = [];
    
    for (let i = 0; i <= splits; i++) {
      const distanceKm = (targetDistanceKm / splits) * i;
      const timePredicted = result.predictedPace * distanceKm;
      const timeLower = (result.confidenceLower / targetDistanceKm) * distanceKm;
      const timeUpper = (result.confidenceUpper / targetDistanceKm) * distanceKm;
      
      data.push({
        distance: distanceKm.toFixed(1),
        predicted: timePredicted / 60,
        lower: timeLower / 60,
        upper: timeUpper / 60,
      });
    }
    
    return data;
  };

  const getDistanceLabel = (meters: number): string => {
    const distance = RACE_DISTANCES.find(d => d.value === meters);
    return distance ? distance.label : `${(meters / 1000).toFixed(1)}km`;
  };

  return (
    <>
      <SEO
        title={racePredictorCopy.title}
        description="Predict 5K, 10K, half marathon and marathon times. Enter a recent result free, or sign in to select a synced Strava run. Review pacing and scenario ranges."
        keywords="race predictor, ai race predictor, marathon time predictor, half marathon predictor, 10k race predictor, 5k race predictor, strava race predictor, vdot calculator"
        url="https://aitracker.run/tools/race-predictor"
        structuredData={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "AI Race Predictor",
          "applicationCategory": "HealthApplication",
          "operatingSystem": "Web",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
          "description": "Free race time predictor using a recent race or hard effort you enter manually. Signed-in runners can choose an eligible run already synced from Strava. Estimates use the Riegel formula and optional training and course adjustments."
        }}
      />
      <FAQSchema faqs={RACE_PREDICTOR_FAQS} />

      <div className="min-h-screen bg-light-grey">
        <PublicHeader />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
          <div className="mb-8"><h1 className="text-3xl font-bold text-charcoal sm:text-5xl">{racePredictorCopy.heading}</h1><p className="mt-3 max-w-3xl text-lg text-gray-600">Estimate your 5K, 10K, half marathon or marathon time from one recent race or hard effort. Enter the result free without signing in, or choose a run you already synced from Strava.</p><p className="mt-3 text-sm text-slate-700">For Strava: sign in, connect and sync from Dashboard, then return here and choose From Strava. The predictor uses the saved effort you select, not an automatic prediction from your entire history.</p></div>
          {form.watch("targetDistance")===42195 && <p className="mb-5 text-sm"><strong>Marathon estimate:</strong> Prefer a recent half marathon to a short sprint. Enter elapsed time and typical weekly kilometers, not peak mileage. <button className="py-2 font-medium underline" type="button" onClick={()=>{form.setValue("baseDistance",21.0975);form.setValue("baseDistanceUnit","km");}}>Use half marathon distance</button> · <a className="underline" href="/marathon-pace-chart">Plan a goal instead</a></p>}
          {reviewDaySeven && !result && (
            <section className="mb-6 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-950" data-testid="day-seven-race-review">
              <h2 className="text-lg font-semibold">Your next training step</h2>
              {priorEstimate && <p className="mt-2"><strong>Last {RACE_GOALS[priorEstimate.goal].label} estimate: {formatTime(priorEstimate.seconds)}</strong> ({formatTime(priorEstimate.lower)} to {formatTime(priorEstimate.upper)}). Use the range for planning, not as a finish-time guarantee.</p>}
              <p className="mt-2">{raceWeekTip(priorEstimate?.goal)}</p>
              {priorEstimate ? <SignupResultTrialOffer after="prediction" source={DAY_SEVEN_RACE_SOURCE} raceGoal={priorEstimate.goal} recordResult={false} />
                : isAuthenticated ? <p className="mt-2">{savedEstimate.isPending && user ? "Checking for a saved estimate…" : "You can run a fresh estimate below."}</p>
                  : <p className="mt-2"><Link className="font-semibold underline" href={"/auth?redirect=" + encodeURIComponent(DAY_SEVEN_RACE_REVIEW)}>Sign in to see a saved estimate</Link> or run a fresh one below without an account.</p>}
            </section>
          )}
          {fromDayOne && <p className="mb-6 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm text-teal-950" data-testid="day-one-tool-entry">
            Try the calculator below without an account, or <Link className="font-semibold underline" href={isAuthenticated ? DAY_ONE_COACH_DASHBOARD : DAY_ONE_COACH_SIGN_IN}>{isAuthenticated ? "open your free running coach" : "sign in to ask your free running coach"}</Link>.
          </p>}
          <Alert className="mb-8 bg-blue-50 border-blue-200">
            <Info className="h-4 w-4 text-blue-600" />
            <AlertDescription className="text-sm text-gray-700 ml-2">
              Start with one recent race or hard effort. The calculator uses the Riegel formula. The range represents modeled scenarios, not a guarantee or a statistical confidence interval.
            </AlertDescription>
          </Alert>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Calculator className="h-5 w-5 text-strava-orange" />
                <span>Predict Your Race Time</span>
              </CardTitle>
              <CardDescription>
                {isAuthenticated 
                  ? "Select a synced run from Strava or enter your recent race time manually"
                  : "Enter your base performance and target race distance to get predictions"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-2 mb-6">
                  <TabsTrigger value="manual" data-testid="tab-manual">
                    <Calculator className="h-4 w-4 mr-2" />
                    Manual Input
                  </TabsTrigger>
                    <TabsTrigger value="strava" data-testid="tab-strava">
                      <ActivityIcon className="h-4 w-4 mr-2" />
                      From Strava
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="manual">
                  <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                      <div className="border-b pb-6">
                        <h3 className="text-sm font-semibold text-charcoal mb-4">Base Race Effort</h3>
                        <div className="grid sm:grid-cols-2 gap-6">
                          <FormItem>
                            <FormLabel>Distance</FormLabel>
                            <div className="flex gap-2">
                              <FormField
                                control={form.control}
                                name="baseDistance"
                                render={({ field }) => (
                                  <FormControl>
                                    <Input 
                                      type="number"
                                      step="any"
                                      className="flex-1"
                                      {...field}
                                      data-testid="input-base-distance"
                                    />
                                  </FormControl>
                                )}
                              />
                              <FormField
                                control={form.control}
                                name="baseDistanceUnit"
                                render={({ field }) => (
                                  <Select onValueChange={field.onChange} value={field.value}>
                                    <FormControl>
                                      <SelectTrigger className="w-24" data-testid="select-distance-unit">
                                        <SelectValue />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="km">km</SelectItem>
                                      <SelectItem value="miles">miles</SelectItem>
                                    </SelectContent>
                                  </Select>
                                )}
                              />
                            </div>
                            <FormDescription>Your recent race distance</FormDescription>
                            <FormMessage />
                          </FormItem>

                          <FormItem>
                            <FormLabel>Finish Time</FormLabel>
                            <div className="flex items-center gap-2">
                              <FormField
                                control={form.control}
                                name="baseTimeHours"
                                render={({ field, fieldState }) => (
                                  <div className="flex flex-col items-center">
                                    <FormControl>
                                      <Input 
                                        type="number"
                                        min={0}
                                        max={10}
                                        className={`w-16 text-center ${fieldState.error ? 'border-red-500' : ''}`}
                                        {...field}
                                        data-testid="input-base-time-hours"
                                      />
                                    </FormControl>
                                    <span className="text-xs text-gray-500 mt-1">hours</span>
                                  </div>
                                )}
                              />
                              <span className="text-xl font-bold text-gray-400">:</span>
                              <FormField
                                control={form.control}
                                name="baseTimeMinutes"
                                render={({ field, fieldState }) => (
                                  <div className="flex flex-col items-center">
                                    <FormControl>
                                      <Input 
                                        type="number"
                                        min={0}
                                        max={59}
                                        className={`w-16 text-center ${fieldState.error ? 'border-red-500' : ''}`}
                                        {...field}
                                        data-testid="input-base-time-minutes"
                                      />
                                    </FormControl>
                                    <span className="text-xs text-gray-500 mt-1">min</span>
                                  </div>
                                )}
                              />
                              <span className="text-xl font-bold text-gray-400">:</span>
                              <FormField
                                control={form.control}
                                name="baseTimeSeconds"
                                render={({ field, fieldState }) => (
                                  <div className="flex flex-col items-center">
                                    <FormControl>
                                      <Input 
                                        type="number"
                                        min={0}
                                        max={59}
                                        className={`w-16 text-center ${fieldState.error ? 'border-red-500' : ''}`}
                                        {...field}
                                        data-testid="input-base-time-seconds"
                                      />
                                    </FormControl>
                                    <span className="text-xs text-gray-500 mt-1">sec</span>
                                  </div>
                                )}
                              />
                            </div>
                            <FormDescription>Your race finish time (e.g., 0:45:00 for a 10K)</FormDescription>
                            {(form.formState.errors.baseTimeHours || form.formState.errors.baseTimeMinutes || form.formState.errors.baseTimeSeconds) && (
                              <p className="text-sm font-medium text-destructive">
                                {form.formState.errors.baseTimeHours?.message || 
                                 form.formState.errors.baseTimeMinutes?.message || 
                                 form.formState.errors.baseTimeSeconds?.message}
                              </p>
                            )}
                          </FormItem>
                        </div>
                      </div>

                      <div className="border-b pb-6">
                        <h3 className="text-sm font-semibold text-charcoal mb-4">Target Race</h3>
                        <FormField
                          control={form.control}
                          name="targetDistance"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Target Distance</FormLabel>
                              <Select 
                                onValueChange={(value) => field.onChange(parseInt(value))}
                                value={field.value.toString()}
                              >
                                <FormControl>
                                  <SelectTrigger data-testid="select-target-distance">
                                    <SelectValue placeholder="Select race distance" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {RACE_DISTANCES.map((dist) => (
                                    <SelectItem key={dist.value} value={dist.value.toString()}>
                                      {dist.label} ({(dist.value / 1000).toFixed(1)}km)
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>

                      <div className="border-b pb-6">
                        <h3 className="text-sm font-semibold text-charcoal mb-4">Training Context</h3>
                        <div className="grid sm:grid-cols-2 gap-6">
                          <FormField
                            control={form.control}
                            name="weeklyMileage"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Weekly Mileage (km)</FormLabel>
                                <FormControl>
                                  <Input 
                                    type="number"
                                    {...field}
                                    data-testid="input-weekly-mileage"
                                  />
                                </FormControl>
                                <FormDescription>Average km per week</FormDescription>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="trainingConsistency"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Training Consistency: {field.value.toFixed(2)}</FormLabel>
                                <FormControl>
                                  <div className="pt-2">
                                    <Slider
                                      min={0}
                                      max={1}
                                      step={0.05}
                                      value={[field.value]}
                                      onValueChange={(vals) => field.onChange(vals[0])}
                                      data-testid="slider-consistency"
                                    />
                                  </div>
                                </FormControl>
                                <FormDescription>0 = inconsistent, 1 = very consistent</FormDescription>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      </div>

                      <div className="border-b pb-6">
                        <h3 className="text-sm font-semibold text-charcoal mb-4">Race Day Adjustments</h3>
                        <div className="grid sm:grid-cols-2 gap-6">
                          <FormField
                            control={form.control}
                            name="courseAdjustment"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Course Adjustment (seconds)</FormLabel>
                                <FormControl>
                                  <Input 
                                    type="number"
                                    {...field}
                                    data-testid="input-course-adjustment"
                                  />
                                </FormControl>
                                <FormDescription>Add time for hills/elevation</FormDescription>
                                <FormMessage />
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={form.control}
                            name="weatherAdjustment"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Weather Adjustment (seconds)</FormLabel>
                                <FormControl>
                                  <Input 
                                    type="number"
                                    {...field}
                                    data-testid="input-weather-adjustment"
                                  />
                                </FormControl>
                                <FormDescription>Add time for heat/wind</FormDescription>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      </div>

                      <Button 
                        type="submit" 
                        className="w-full bg-strava-orange text-white hover:bg-strava-orange/90"
                        disabled={calculateMutation.isPending}
                        data-testid="button-calculate"
                      >
                        {calculateMutation.isPending ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Calculating...
                          </>
                        ) : (
                          'Calculate Race Prediction'
                        )}
                      </Button>
                    </form>
                  </Form>
                </TabsContent>

                  <TabsContent value="strava">
                    {!isAuthenticated ? <div className="rounded-xl bg-orange-50 p-5 space-y-3"><h2 className="font-semibold">Use a synced Strava run</h2><p>Sign in to select an imported race or hard effort. Connect Strava in settings first if needed. One initial import is free; ongoing sync requires Premium or an eligible trial. You can keep using Manual Input without signing in.</p><a href="/auth?redirect=%2Ftools%2Frace-predictor" className="inline-block underline text-orange-800">Sign in to connect Strava →</a></div> : isLoadingActivities ? (
                      <div className="text-center py-12">
                        <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-strava-orange" />
                        <p className="text-gray-600">Loading your saved running activities…</p>
                      </div>
                    ) : activitiesError ? <p role="alert">Your runs could not load. <button className="underline" onClick={() => retryActivities()}>Try again</button> or use Manual Input.</p> : activitiesData && (activitiesData as any).activities && (activitiesData as any).activities.length > 0 ? (
                      <div className="space-y-4">
                        <p className="text-sm text-gray-600">
                          Choose a race or hard effort yourself. These are saved runs, not detected race efforts. Time uses elapsed time when available, including stops; check it against your official race result.
                        </p>
                        <div className="max-h-96 overflow-y-auto space-y-2">
                          {(activitiesData as any).activities.map((activity: any) => (
                            <button
                              key={activity.id}
                              disabled={calculateMutation.isPending}
                              onClick={() => handleActivitySelect(activity.id)}
                              className={`w-full text-left p-4 rounded-lg border transition-all ${
                                selectedActivityId === activity.id
                                  ? 'border-strava-orange bg-orange-50'
                                  : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                              }`}
                              data-testid={`button-activity-${activity.id}`}
                            >
                              <div className="flex items-center justify-between mb-2">
                                <h4 className="font-semibold text-charcoal">{activity.name}</h4>
                                <Badge variant="outline" className="text-xs">
                                  {new Date(activity.startDate).toLocaleDateString()}
                                </Badge>
                              </div>
                              <div className="grid grid-cols-3 gap-4 text-sm text-gray-600">
                                <div>
                                  <span className="text-gray-500">Distance:</span>{' '}
                                  <span className="font-medium">{(activity.distance / 1000).toFixed(1)} km</span>
                                </div>
                                <div>
                                  <span className="text-gray-500">Time:</span>{' '}
                                  <span className="font-medium">{formatTime(activity.raceTime || activity.movingTime)} ({activity.timeBasis || "moving"})</span>
                                </div>
                                <div>
                                  <span className="text-gray-500">Pace:</span>{' '}
                                  <span className="font-medium">{formatPace((activity.raceTime || activity.movingTime) / (activity.distance / 1000))}/km</span>
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>

                        <div className="border-t pt-6">
                          <h3 className="text-sm font-semibold text-charcoal mb-4">Adjust Settings</h3>
                          <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                              <Label>Target Distance</Label>
                              <Select 
                                onValueChange={(value) => form.setValue("targetDistance", parseInt(value))}
                                value={form.getValues("targetDistance").toString()}
                              >
                                <SelectTrigger data-testid="select-strava-target-distance">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {RACE_DISTANCES.map((dist) => (
                                    <SelectItem key={dist.value} value={dist.value.toString()}>
                                      {dist.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div>
                              <Label>Weekly Mileage (km)</Label>
                              <Input 
                                type="number"
                                value={form.watch("weeklyMileage")}
                                onChange={(e) => form.setValue("weeklyMileage", parseInt(e.target.value) || 50)}
                                data-testid="input-strava-weekly-mileage"
                              />
                            </div>
                          </div>
                          <Button className="mt-4 bg-orange-700 text-white" disabled={!selectedActivityId || calculateMutation.isPending} onClick={() => selectedActivityId && handleActivitySelect(selectedActivityId)}>Recalculate selected run with these settings</Button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-12 text-gray-500">
                        <ActivityIcon className="h-12 w-12 mx-auto mb-4 text-gray-400" />
                        <p className="text-lg font-medium mb-2">No Suitable Activities Found</p>
                        <p className="text-sm">
                          The picker uses up to 100 saved activities from the last 90 days and shows runs of at least 3 km and 10 minutes. Connect and sync Strava on your dashboard, or enter a race time manually.
                        </p>
                      </div>
                    )}
                  </TabsContent>
              </Tabs>

              {result && (
                <div className="mt-8 border-t pt-8">
                  <h3 className="text-lg font-semibold text-charcoal mb-6">Your Race Prediction</h3>
                  {resultDistance===42195&&<p role="status" className="mb-4">Marathon scenarios: {formatTime(result.confidenceLower)} to {formatTime(result.confidenceUpper)}. The model estimates slowdown from volume and consistency. It cannot verify long-run durability or fueling. Use the slower end as a planning check, not a guaranteed finish.</p>}
                  
                  <div className="grid sm:grid-cols-3 gap-4 mb-6">
                    <Card className="bg-gradient-to-br from-blue-50 to-indigo-50">
                      <CardContent className="pt-6">
                        <div className="text-sm text-gray-600 mb-1">Predicted Time</div>
                        <div className="text-3xl font-bold text-charcoal" data-testid="text-predicted-time">
                          {formatTime(result.predictedTime)}
                        </div>
                        <div className="text-sm text-gray-600 mt-2">
                          {formatPace(result.predictedPace)}/km pace
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="bg-gradient-to-br from-green-50 to-emerald-50">
                      <CardContent className="pt-6">
                        <div className="text-sm text-gray-600 mb-1">Estimated performance range</div>
                        <div className="text-lg font-bold text-charcoal" data-testid="text-confidence-range">
                          {formatTime(result.confidenceLower)} - {formatTime(result.confidenceUpper)}
                        </div>
                        <div className="text-sm text-gray-600 mt-2">
                          Modeled scenarios, not probability bounds
                        </div>
                      </CardContent>
                    </Card>

                    <Card className="bg-gradient-to-br from-orange-50 to-amber-50">
                      <CardContent className="pt-6">
                        <div className="flex items-center justify-between mb-2">
                          <Badge className="bg-strava-orange text-white">
                            Riegel k = {result.riegelExponent.toFixed(3)}
                          </Badge>
                          <Badge variant="outline">
                            TCI = {result.trainingConsistencyIndex.toFixed(2)}
                          </Badge>
                        </div>
                        <div className="text-sm text-gray-600">
                          Adjustments: {result.adjustments.total >= 0 ? '+' : ''}{result.adjustments.total}s
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          Course: {result.adjustments.course}s, Weather: {result.adjustments.weather}s
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                  {fromDaySeven && (
                    <section className="mb-6 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-950" data-testid="day-seven-result-next-step">
                      <h4 className="font-semibold">One step for this week</h4>
                      <p className="mt-1">{raceWeekTip(currentEstimate?.goal)}</p>
                      <SignupResultTrialOffer after="prediction" source={DAY_SEVEN_RACE_SOURCE} raceGoal={currentEstimate?.goal} />
                    </section>
                  )}

                  <Card className="mb-6">
                    <CardHeader>
                      <CardTitle className="text-base">Estimate Range Visualization</CardTitle>
                      <CardDescription>Predicted time range throughout the race</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Suspense fallback={<div style={{ height: 300 }} className="flex items-center justify-center text-sm text-gray-400">Loading chart…</div>}>
                        <RacePredictorChart data={getConfidenceChartData()} />
                      </Suspense>
                    </CardContent>
                  </Card>

                  <Card className="mb-6">
                    <CardHeader>
                      <CardTitle className="text-base flex items-center space-x-2">
                        <Target className="h-4 w-4" />
                        <span>Pace Strategy Ladder</span>
                      </CardTitle>
                      <CardDescription>Different pacing scenarios for your target race</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm" data-testid="table-pace-ladder">
                          <thead>
                            <tr className="border-b">
                              <th className="text-left py-2 px-4">Strategy</th>
                              <th className="text-left py-2 px-4">Pace/km</th>
                              <th className="text-left py-2 px-4">Pace/mi</th>
                              <th className="text-left py-2 px-4">Finish Time</th>
                              <th className="text-center py-2 px-4">Details</th>
                            </tr>
                          </thead>
                          <tbody>
                            {result.paceTable.map((tier, idx) => (
                              <tr 
                                key={idx} 
                                className={`border-b hover:bg-gray-50 ${idx === 2 ? 'bg-blue-50 font-semibold' : ''}`}
                                data-testid={`row-pace-tier-${idx}`}
                              >
                                <td className="py-3 px-4">
                                  {tier.label}
                                  {idx === 2 && <Badge className="ml-2 bg-blue-500">Goal</Badge>}
                                </td>
                                <td className="py-3 px-4">{formatPace(tier.pace)}/km</td>
                                <td className="py-3 px-4">{formatPace(paceKmToMile(tier.pace))}/mi</td>
                                <td className="py-3 px-4">{formatTime(tier.finishTime)}</td>
                                <td className="py-3 px-4 text-center">
                                  <Button 
                                    variant="ghost" 
                                    size="sm"
                                    onClick={() => setSelectedPaceTier(idx)}
                                    data-testid={`button-view-splits-${idx}`}
                                  >
                                    View Splits
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>

                  {result.paceTable[selectedPaceTier] && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-base flex items-center space-x-2">
                          <Zap className="h-4 w-4" />
                          <span>Split Times - {result.paceTable[selectedPaceTier].label}</span>
                        </CardTitle>
                        <CardDescription>
                          Projected split times at {formatPace(result.paceTable[selectedPaceTier].pace)}/km pace
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4" data-testid="grid-split-times">
                          {result.paceTable[selectedPaceTier].splitTimes.map((split, idx) => (
                            <div 
                              key={idx} 
                              className="border rounded-lg p-3 hover:bg-gray-50"
                              data-testid={`split-${idx}`}
                            >
                              <div className="text-xs text-gray-500 mb-1">
                                {split.distance >= 1000 
                                  ? `${(split.distance / 1000).toFixed(1)}K`
                                  : `${split.distance}m`}
                              </div>
                              <div className="text-lg font-semibold text-charcoal">
                                {formatTime(split.time)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}
                  {fromDayOne ? <SignupResultTrialOffer after="prediction" source={DAY_ONE_COACH_SOURCE} /> : !fromDaySeven && <ToolResultActions source="race_predictor_result" capability="race_prediction" nextStep="ai_coach" title="My race prediction" summary={`${getDistanceLabel(resultDistance)}: ${formatTime(result.predictedTime)} at ${formatPace(result.predictedPace)}/km. Scenario range ${formatTime(result.confidenceLower)}–${formatTime(result.confidenceUpper)}. Modeled estimate, not a guaranteed finish time.`} />}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8" aria-label="Race prediction example and next steps">
          <h2 className="text-2xl font-bold mb-3">From a recent result to a practical race target</h2>
          <p className="mb-3"><strong>Worked example:</strong> a recent 10K in 50:00 projects to about 1:50 for a half marathon or 3:50 for a marathon at the baseline Riegel exponent of 1.06. Use the displayed range for planning, and use the corresponding pace only if your training supports it. Your inputs can change the result.</p>
          <p className="mb-3">Use a recent hard effort on a comparable course. A short race alone cannot establish marathon readiness; your long runs, endurance, weather and fueling still matter.</p>
          <p>Next, turn the target into a <Link href="/tools/marathon-fueling" className="underline text-blue-700">marathon fueling schedule</Link>, check <Link href="/tools/aerobic-decoupling-calculator" className="underline text-blue-700">heart-rate drift on a steady run</Link>, and <Link href="/tools/rotation-planner" className="underline text-blue-700">plan shoes for training and race day</Link>.</p>
        </section>
        {/* FAQ Section */}
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">Frequently Asked Questions</CardTitle>
              <CardDescription>
                Everything you need to know about using the race time predictor
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Accordion type="single" collapsible className="w-full">
                {RACE_PREDICTOR_FAQS.map((faq, index) => (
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

        <div className="max-w-6xl mx-auto px-4 sm:px-6"><ToolEducationPanel variant="race-predictor" /></div>
        <Footer />
      </div>
    </>
  );
}

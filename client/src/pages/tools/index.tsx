import { paceGuides } from "@shared/acquisition";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "wouter";
import { Activity, TrendingDown, Calculator, BarChart3, ArrowRight, Zap, MapPin, ShoppingBag, Target, RefreshCw, GitCompare, ExternalLink, Video } from "lucide-react";
import Footer from "@/components/Footer";
import { useAuth } from "@/hooks/useAuth";
import { SEO } from "@/components/SEO";
import { recipes } from "@shared/seoTools";
import PublicHeader from "@/components/PublicHeader";
import { strideReplay, strideReplayLink } from "@shared/strideReplay";

type DirectoryTool = {
  id:string; title:string; description:string; icon:typeof Calculator; url:string;
  status:string; authRequired?:boolean; ctaLabel?:string; features:string[]; external?:boolean;
};
const tools: DirectoryTool[] = [
  {id:"running-pace-calculator",title:"Running Pace Calculator",description:"Find pace per mile and kilometer, speed, finish time or distance.",icon:Calculator,url:"/running-pace-calculator",status:"available",authRequired:false,ctaLabel:"Calculate pace",features:["Race checkpoints","No account needed"]},
  {
    id: "running-heatmap",
    title: "Running Heatmap",
    description: "Visualize where you run most frequently with an interactive map showing your last 30 activities overlaid to reveal your favorite routes and training patterns.",
    icon: MapPin,
    url: "/tools/heatmap",
    status: "available",
    authRequired: true,
    ctaLabel: "View Heatmap",
    features: [
      "Interactive route visualization",
      "Last 30 activities",
      "Training pattern analysis",
      "Favorite routes discovery"
    ]
  },
  {
    id: "aerobic-decoupling-calculator",
    title: "Aerobic Decoupling Calculator",
    description: "Quantify late-run aerobic fade on your long runs. Analyze the relationship between pace and heart rate to measure endurance efficiency.",
    icon: TrendingDown,
    url: "/tools/aerobic-decoupling-calculator",
    status: "available",
    ctaLabel: "Open Calculator",
    features: [
      "Split-halves analysis",
      "Drift visualization",
      "Durability scoring",
      "Auto-import from Strava"
    ]
  },
  {
    id: "training-split-analyzer",
    title: "Polarized vs Pyramidal Training Split Analyzer",
    description: "Analyze your training intensity distribution and discover if you're following a polarized, pyramidal, or threshold-heavy approach.",
    icon: Activity,
    url: "/tools/training-split-analyzer",
    status: "available",
    ctaLabel: "Analyze Training",
    features: [
      "Zone distribution analysis",
      "Weekly trends",
      "Training prescription",
      "Auto-import from Strava"
    ]
  },
  {
    id: "marathon-fueling",
    title: "Marathon Fueling Planner",
    description: "Turn a practiced carbohydrate target and product choice into a marathon fueling schedule you can rehearse before race day.",
    icon: Zap,
    url: "/tools/marathon-fueling",
    status: "available",
    ctaLabel: "Plan Fueling",
    features: [
      "Feeding schedule",
      "Carb & sodium tracking",
      "Gel optimization",
      "Shopping list"
    ]
  },
  {
    id: "race-predictor",
    title: "Race Time Predictor",
    description: "Predict your race times for 10K, Half Marathon, and Marathon distances based on recent performances and training consistency.",
    icon: BarChart3,
    url: "/tools/race-predictor",
    status: "available",
    ctaLabel: "Predict Times",
    features: [
      "Modeled performance range",
      "Pace tables",
      "Weather adjustments",
      "Course profiles"
    ]
  },
  {
    id: "cadence-analyzer",
    title: "Cadence & Form Stability",
    description: "Detect form fade and variability with a comprehensive Form Stability Score based on cadence, stride length, and drift patterns.",
    icon: Calculator,
    url: "/tools/cadence-analyzer",
    authRequired:true,
    status: "available",
    ctaLabel: "Analyze Form",
    features: [
      "Form stability score",
      "Cadence drift tracking",
      "Stride analysis",
      "Weekly trends"
    ]
  },
  {
    ...strideReplay,
    id: "stridereplay",
    icon: Video,
    status: "available",
    external: true,
    ctaLabel: "Visit StrideReplay",
    features: [],
  },
  {
    id: "training-pace-calculator",
    title: "Training Pace Calculator",
    description: "Turn a recent race into broad easy, long-run, steady, threshold, and interval pace ranges with a transparent usefulness rating.",
    icon: Calculator,
    url: "/tools/training-pace-calculator",
    status: "available",
    authRequired: false,
    ctaLabel: "Calculate Paces",
    features: ["Five practical pace ranges", "Race-recency rating", "Miles or kilometers", "No account required"]
  },
  {
    id: "race-split-calculator",
    title: "Race Split Calculator",
    description: "Create exact mile or kilometer splits for even, conservative-start, or negative-split race strategies.",
    icon: Target,
    url: "/tools/race-split-calculator",
    status: "available",
    authRequired: false,
    ctaLabel: "Build Split Chart",
    features: ["Exact cumulative times", "Three pacing strategies", "Partial final splits", "Copy and print"]
  },
  {
    id: "shoe-database",
    title: "Running Shoe Database",
    description: "Browse currently available sourced running-shoe records with specifications, verification details, and clearly labeled editorial guidance.",
    icon: ShoppingBag,
    url: "/tools/shoes",
    status: "available",
    ctaLabel: "Browse Shoes",
    features: [
      "Sourced shoe specifications",
      "Verified specifications",
      "Filter by category",
      "Compare side-by-side"
    ]
  },
  {
    id: "shoe-finder",
    title: "Running Shoe Finder",
    description: "Build a shortlist from your running goal, weight and support preference. Review catalogue matches, then compare two options and check fit.",
    icon: Target,
    url: "/tools/shoe-finder",
    status: "available",
    ctaLabel: "Find Your Shoe",
    features: [
      "Weight-based matching",
      "Goal-specific suggestions",
      "Stability recommendations",
      "Match scoring"
    ]
  },
  {
    id: "rotation-planner",
    title: "Shoe Rotation Planner",
    description: "Draft a practical shoe rotation for daily training, speed work, long runs, and racing based on the records currently available.",
    icon: RefreshCw,
    url: "/tools/rotation-planner",
    status: "available",
    ctaLabel: "Build Rotation",
    features: [
      "Complete rotation setup",
      "Role-based recommendations",
      "Runner-weight optimized",
      "Usage guidelines"
    ]
  },
  {
    id: "shoe-comparisons",
    title: "Shoe Comparisons",
    description: "Browse current side-by-side comparisons with sourced specifications and clearly labeled editorial verdicts.",
    icon: GitCompare,
    url: "/tools/shoes/compare",
    status: "available",
    ctaLabel: "Browse Comparisons",
    features: [
      "Current indexed comparisons",
      "Side-by-side specs",
      "Expert verdicts",
      "Evolution & rivals"
    ]
  }
];

export default function ToolsPage() {
  const { isAuthenticated } = useAuth();

  return (
    <>
      <SEO
        title="Free Running Tools & Calculators | RunAnalytics"
        description="Running calculators for race pacing, fueling and training analysis. Manual tools work without an account; Strava-powered analysis requires sign-in."
        keywords="running tools, running calculators, free running apps, marathon calculator, running analysis"
        url="https://aitracker.run/tools"
        structuredData={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          "name": "Free Running Tools & Calculators",
          "description": "Running calculators and analyzers. Manual tools work without an account; connected analysis needs an account and eligible Strava data.",
          "numberOfItems": tools.length,
          "itemListElement": tools.map((tool,index)=>({
            "@type":"ListItem", position:index+1, name:tool.title,
            url:tool.external?strideReplay.url:"https://aitracker.run"+tool.url
          }))
        }}
      />

      <div className="min-h-screen bg-light-grey">
        {/* Header */}
        <PublicHeader />

        {/* Hero Section */}
        <div className="bg-gradient-to-br from-blue-50 via-white to-indigo-50 border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-20">
            <div className="text-center max-w-3xl mx-auto">
              <div className="inline-flex items-center space-x-2 bg-strava-orange/10 text-strava-orange px-4 py-2 rounded-full mb-6">
                <Calculator size={20} />
                <span className="font-semibold text-sm">Free Running Tools</span>
              </div>
              
              <h1 className="text-3xl sm:text-5xl font-bold text-charcoal mb-6">
                Free running tools and calculators
              </h1>
              
              <p className="text-lg sm:text-xl text-gray-600 mb-8 leading-relaxed">
                Use focused calculators and analyzers with clearly labeled inputs and limitations.
                {isAuthenticated ? (
                  <> Auto-import your Strava data or enter values manually.</>
                ) : (
                  <> Manual tools need no account; connected analyzers clearly show when Strava sign-in is required.</>
                )}
              </p>

              {!isAuthenticated && (
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                  <a className="inline-flex min-h-12 items-center rounded-lg bg-orange-700 px-5 text-white" href="/sample-run-analysis" data-testid="button-get-started">See a sample analysis</a>
                  <p className="text-sm text-gray-500">or scroll down to use tools without signing in</p>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="max-w-6xl px-4 mx-auto"><h2 className="font-bold text-xl">Free pace charts and calculators</h2>
          <p>Manual calculations need no account. To use saved efforts, sign in and connect Strava. Direct Garmin data is not used in the race predictor.</p>
          <nav className="my-5 flex flex-wrap gap-x-5" aria-label="Pace references">{recipes.map(r=><a className="inline-flex min-h-11 items-center font-medium text-teal-800 dark:text-teal-300 underline" key={r.path} href={r.path}>{r.title}</a>)}{paceGuides.map(g=><a className="inline-block py-3 font-medium text-teal-800 underline" key={g.path} href={g.path}>{g.title}</a>)}<a href="/training-recap" className="py-3 text-teal-800 underline">Weekly and monthly recap</a></nav>
        </div>
        {/* Tools Grid */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
            {tools.map((tool) => {
              const Icon = tool.icon;
              const isAvailable = tool.status === "available";
              const requiresAuth = tool.authRequired;
              
              return (
                <Card 
                  key={tool.id} 
                  className={`relative overflow-hidden transition-all duration-200 ${
                    tool.external
                      ? 'border-teal-200 bg-teal-50 hover:border-teal-500 hover:shadow-lg'
                      : isAvailable
                      ? 'hover:shadow-lg hover:border-strava-orange cursor-pointer' 
                      : 'opacity-75'
                  }`}
                  data-testid={`card-tool-${tool.id}`}
                >
                  {!isAvailable && (
                    <div className="absolute top-4 right-4 z-10">
                      <Badge className="bg-gray-500 text-white">Coming Soon</Badge>
                    </div>
                  )}

                  
                  <CardHeader>
                    <div className="flex items-start space-x-4">
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        tool.external
                          ? 'bg-teal-700 text-white'
                          : isAvailable
                          ? 'bg-strava-orange text-white' 
                          : 'bg-gray-200 text-gray-400'
                      }`}>
                        <Icon size={24} aria-hidden="true" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <CardTitle className="text-xl">{tool.title}</CardTitle>
                          {requiresAuth&&<Badge className="bg-teal-800 text-white">Account + synced Strava runs</Badge>}
                          {tool.external && <Badge variant="outline" className="border-teal-300 bg-white text-teal-900">External</Badge>}
                        </div>
                        <CardDescription className="text-sm leading-relaxed">
                          {tool.description}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  
                  <CardContent>
                    <div className="space-y-4">
                      {tool.features.length > 0 && <div className="grid grid-cols-2 gap-2">
                        {tool.features.map((feature, idx) => (
                          <div key={idx} className="flex items-center space-x-2 text-sm text-gray-600">
                            <div className="w-1.5 h-1.5 rounded-full bg-strava-orange flex-shrink-0" />
                            <span>{feature}</span>
                          </div>
                        ))}
                      </div>}
                      
                      {isAvailable && tool.external ? (
                        <Button
                          asChild
                          className="w-full bg-teal-700 text-white hover:bg-teal-800 mt-2"
                          data-testid={`button-open-${tool.id}`}
                        >
                          <a {...strideReplayLink}>
                            {tool.ctaLabel}
                            <ExternalLink aria-hidden="true" className="ml-2 h-4 w-4" />
                            <span className="sr-only"> (opens in a new tab)</span>
                          </a>
                        </Button>
                      ) : isAvailable ? (
                        <Button asChild className="w-full bg-orange-700 text-white hover:bg-orange-800 mt-2" data-testid={`button-open-${tool.id}`}>
                          <Link href={tool.url}>{tool.ctaLabel || "Open Tool"}<ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" /></Link>
                        </Button>
                      ) : (
                        <Button
                          variant="outline" 
                          className="w-full mt-2" 
                          disabled
                        >
                          Available Soon
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Educational Section */}
          <div className="mt-16 bg-white rounded-xl shadow-sm border border-gray-200 p-6 sm:p-8">
            <h2 className="text-2xl font-bold text-charcoal mb-4">Why Use Running Analysis Tools?</h2>
            <div className="grid sm:grid-cols-2 gap-6 text-gray-700">
              <div>
                <h3 className="font-semibold text-charcoal mb-2">📊 Data-Driven Training</h3>
                <p className="text-sm leading-relaxed">
                  Make informed decisions about your training based on objective metrics, not guesswork. 
                  Understand your strengths and weaknesses to train smarter.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-charcoal mb-2">🎯 Avoid Overtraining</h3>
                <p className="text-sm leading-relaxed">
                  Monitor fatigue indicators like aerobic decoupling and form drift to catch early 
                  warning signs before they become injuries.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-charcoal mb-2">🏃 Optimize Race Day</h3>
                <p className="text-sm leading-relaxed">
                  Get realistic race estimates with a modeled scenario range. Plan your pacing strategy
                  and adjust for course terrain and weather conditions.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-charcoal mb-2">📈 Track Long-Term Progress</h3>
                <p className="text-sm leading-relaxed">
                  See how your efficiency, form stability, and training distribution evolve over time. 
                  Celebrate improvements and identify plateaus.
                </p>
              </div>
            </div>
          </div>
        </div>

        <Footer />
      </div>
    </>
  );
}

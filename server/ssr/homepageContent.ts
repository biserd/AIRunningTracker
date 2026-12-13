import { strideReplay } from "../../shared/strideReplay";

export interface HomepageContent {
  hero: {
    title: string;
    subtitle: string;
    description: string;
    cta: { text: string; href: string };
    trustIndicators: string[];
  };
  aiCoach: {
    title: string;
    subtitle: string;
    description: string;
    features: { title: string; description: string }[];
    cta: { text: string; href: string };
  };
  runnerScore: {
    title: string;
    subtitle: string;
    description: string;
    features: { title: string; description: string }[];
    cta: { text: string; href: string };
  };
  coreFeatures: {
    title: string;
    icon: string;
    description: string;
    sample?: string;
  }[];
  freeTools: {
    title: string;
    description: string;
    href: string;
    badge?: string;
    external?: boolean;
  }[];
  pricing: {
    title: string;
    subtitle: string;
    plans: {
      name: string;
      price: string;
      description: string;
      features: string[];
      cta: { text: string; href: string };
      highlighted?: boolean;
    }[];
  };
  testimonials: {
    quote: string;
    author: string;
    role: string;
  }[];
  finalCta: {
    title: string;
    description: string;
    buttonText: string;
    href: string;
  };
}

export const homepageContent: HomepageContent = {
  hero: {
    title: "Your running, connected with Garmin and Strava",
    subtitle: "Your familiar recording routine. A clearer view of what comes next.",
    description: "Connect Strava for training analytics and eligible AI coaching, or connect Garmin directly for new running summaries and optional health and sleep trends with separate consent. Each source has a clear role.",
    cta: { text: "See trial options", href: "/auth?redirect=%2Fpricing" },
    trustIndicators: [
      "7-day free trial",
      "Garmin and Strava connections"
    ],
  },
  aiCoach: {
    title: "Your 24/7 Running Strategist",
    subtitle: "Strava gives you charts. We give you answers.",
    description: "Stop staring at graphs wondering if you're improving. Just ask. From \"Am I overtraining?\" to \"What's my marathon pace?\", get instant advice based on your actual history.",
    features: [
      { title: "Turn complex data into plain English", description: "" },
      { title: "Personal Training Context", description: "Your available synced Strava runs and saved goals give the conversation a starting point." },
      { title: "Instant Race-Readiness Checks", description: "Ask \"Am I ready?\" and get an honest prediction based on your recent long runs." },
      { title: "Spot Injury Risks Early", description: "Identify volume spikes and fatigue trends before they sideline you." }
    ],
    cta: { text: "Ask My Coach a Question", href: "/auth?redirect=%2Fdashboard%3FopenChat%3Dnew" }
  },
  runnerScore: {
    title: "Get Your Personal \"Runner Grade\"",
    subtitle: "Are you an A+ Athlete or a C-Student?",
    description: "Our algorithm ranks you against thousands of other runners to show exactly where you stand. Finally, a metric that rewards consistency, not just speed.",
    features: [
      { title: "Track 4 Key Metrics at Once", description: "" },
      { title: "Instant Strengths & Weaknesses", description: "See instantly if you need more speed or more volume." },
      { title: "The Ultimate \"Humble Brag\"", description: "Export beautiful, pro-level visuals to share your score on Instagram or Strava." }
    ],
    cta: { text: "Calculate My Score Now", href: "/auth?redirect=%2Fdashboard%23score" }
  },
  coreFeatures: [
    {
      title: "Smart Performance Insights",
      icon: "brain",
      description: "Get personalized insights about your performance patterns, recovery needs, and training recommendations.",
      sample: "\"Your pace has improved 12% over the last month. Consider adding interval training to break through your current plateau.\""
    },
    {
      title: "Race Time Predictions",
      icon: "target",
      description: "AI-powered predictions for 5K, 10K, half marathon, and marathon distances based on your training data."
    },
    {
      title: "Training-Risk Awareness",
      icon: "shield",
      description: "Smart analysis highlights abrupt load changes and recovery patterns worth reviewing; it does not diagnose or prevent injury."
    }
  ],
  freeTools: [
    { title: "Training Pace Calculator", description: "Turn a recent race into broad training pace ranges", href: "/tools/training-pace-calculator", badge: "New" },
    { title: "Race Split Calculator", description: "Create exact mile or kilometer goal-time splits", href: "/tools/race-split-calculator", badge: "New" },
    { title: strideReplay.title, description: strideReplay.description, href: strideReplay.url, badge: "External", external: true },
    { title: "Race Time Predictor", description: "Predict your 5K to marathon times using the Riegel formula", href: "/tools/race-predictor" },
    { title: "Marathon Fueling Calculator", description: "Turn practiced intake targets into a race schedule", href: "/tools/marathon-fueling" },
    { title: "Aerobic Decoupling", description: "Measure your endurance efficiency", href: "/tools/aerobic-decoupling-calculator" },
    { title: "Training Split Analyzer", description: "Discover your training intensity distribution", href: "/tools/training-split-analyzer" },
    { title: "Cadence Analyzer", description: "Review cadence stability and late-run change", href: "/tools/cadence-analyzer" },
    { title: "Running Heatmap", description: "Visualize your most-run routes", href: "/tools/heatmap" },
    { title: "Shoe Database", description: "Browse and compare 100+ running shoes", href: "/tools/shoes", badge: "New" },
    { title: "Shoe Finder", description: "Build a shortlist for your running goal and support preference", href: "/tools/shoe-finder" },
    { title: "Rotation Planner", description: "Plan your ideal shoe rotation", href: "/tools/rotation-planner" }
  ],
  pricing: {
    title: "Simple, Transparent Pricing",
    subtitle: "One plan. Everything included. Try it free for 7 days.",
    plans: [
      {
        name: "Premium",
        price: "$7.99/month",
        description: "Full access to every feature. 7-day free trial, then $7.99/month or $79.99/year.",
        features: [
          "Full activity history & analytics",
          "AI training plans & race predictions",
          "AI Coach Chat & Agent Coach",
          "Compare runs & form stability",
          "Runner Score & performance metrics",
          "Proactive coaching alerts"
        ],
        cta: { text: "See trial options", href: "/auth?redirect=%2Fpricing" },
        highlighted: true
      }
    ]
  },
  testimonials: [
    {
      quote: "Finally, an app that actually tells me what my Strava data means. The AI coach is like having a personal trainer in my pocket.",
      author: "Sarah M.",
      role: "Marathon Runner"
    },
    {
      quote: "The Runner Score gave me a clear picture of where I stand. Now I know exactly what to focus on.",
      author: "James K.",
      role: "Ultra Runner"
    },
    {
      quote: "The race predictions were spot-on for my half marathon. Finished within 30 seconds of the predicted time!",
      author: "Emily R.",
      role: "Half Marathon Enthusiast"
    }
  ],
  finalCta: {
    title: "Ready to Run Smarter?",
    description: "Join thousands of runners who've discovered the insights hiding in their Strava data.",
    buttonText: "See trial options",
    href: "/auth?redirect=%2Fpricing"
  }
};

import {runnersGuides,dateLabel} from "@shared/runnerGuides";
import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar, Clock, ArrowRight, Brain, TrendingUp, BarChart, Target, Bot, Mountain } from "lucide-react";
import PublicHeader from "@/components/PublicHeader";
import Footer from "@/components/Footer";
import { SEO } from "@/components/SEO";
import { Input } from "@/components/ui/input";
import {EditorialContext} from "@/lib/editorialContext";
import { useContext, useMemo, useState } from "react";
import { editorialPosts } from "@shared/editorialPosts";
import { blogIndexTitle } from "@shared/searchPageCopy";

interface BlogPost {
  slug: string;
  title: string;
  description: string;
  date: string;
  readTime: string;
  category: string;
  icon: any;
  gradient: string;
}

const blogPosts: BlogPost[] = [
  ...runnersGuides.map(({title,description,slug,published})=>({title,description,slug,date:dateLabel(published),readTime:"2 min read",category:"Training",icon:TrendingUp,gradient:"from-teal-700 to-cyan-900"})),
  {
    slug: "ai-agent-coach-proactive-coaching",
    title: "AI Agent Coach: How Proactive AI Coaching Transforms Your Running",
    description: "Discover how AI Agent Coach analyzes every run and delivers personalized coaching recaps, next-step recommendations, and training insights without you asking.",
    date: "January 18, 2026",
    readTime: "10 min read",
    category: "Premium Features",
    icon: Bot,
    gradient: "from-purple-600 to-blue-600"
  },
  {
    slug: "how-to-pick-a-training-plan",
    title: "How to Pick a Training Plan: Complete Guide",
    description: "Choose a plan that fits your current consistency, goal date, available days, and need for adaptation.",
    date: "January 12, 2026",
    readTime: "15 min read",
    category: "Training Plans",
    icon: Target,
    gradient: "from-green-500 to-emerald-600"
  },
  {
    slug: "ai-running-coach-complete-guide-2026",
    title: "AI Running Coach: Complete Guide 2026",
    description: "Everything you need to know about AI-powered running coaches, how they work, and how to use them to improve your training.",
    date: "January 15, 2026",
    readTime: "8 min read",
    category: "AI & Technology",
    icon: Brain,
    gradient: "from-purple-500 to-indigo-600"
  },
  {
    slug: "best-strava-analytics-tools-2026",
    title: "Best Strava Analytics Tools 2026",
    description: "Comprehensive comparison of the top Strava analytics platforms to help you choose the right tool for your training needs.",
    date: "December 12, 2026",
    readTime: "3 min read",
    category: "Tools & Reviews",
    icon: BarChart,
    gradient: "from-blue-500 to-cyan-600"
  },
  {
    slug: "how-to-improve-running-pace",
    title: "How to Improve Running Pace: Complete Guide",
    description: "Practical pace training with intervals, tempo running, strength work, recovery and safety context.",
    date: "January 15, 2026",
    readTime: "12 min read",
    category: "Training Tips",
    icon: TrendingUp,
    gradient: "from-orange-500 to-red-600"
  }
];

blogPosts.unshift(...editorialPosts.map((post) => ({
  slug: post.slug,
  title: post.title,
  description: post.description,
  date: post.updatedLabel ?? post.dateLabel,
  readTime: post.readTime,
  category: post.category,
  icon: post.topic === "ultra" ? Mountain : post.topic === "ai" ? Brain : post.slug.includes("fueling") ? Target : TrendingUp,
  gradient: post.topic === "ai" ? "from-purple-600 to-indigo-700" : post.slug.includes("fueling") ? "from-amber-500 to-orange-600" : "from-blue-600 to-cyan-700",
})));

export default function BlogIndex() {
  const { links } = useContext(EditorialContext);
  const articles = useMemo(() => [
    ...(links ?? []).map(post => ({ ...post, date: dateLabel(post.published), category: "Training",
      readTime: "Runner guide", icon: TrendingUp, gradient: "from-teal-700 to-cyan-900" })),
    ...blogPosts
  ], [links]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const categories = ["All", ...Array.from(new Set(articles.map((post) => post.category)))];
  const filteredPosts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return articles.filter((post) =>
      (category === "All" || post.category === category)
      && (!normalizedQuery || `${post.title} ${post.description} ${post.category}`.toLowerCase().includes(normalizedQuery))
    );
  }, [category, query, articles]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900">
      <SEO
        title={blogIndexTitle}
        description="Expert running advice, AI coaching insights, training strategies, and comprehensive analytics guides. Learn how to improve your running performance with data-driven insights."
        keywords="running blog, training tips, AI running coach, running analytics, marathon training, race preparation, running performance"
        url="https://aitracker.run/blog"
        type="website"
      />
      <PublicHeader />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        {/* Header */}
        <div className="text-center mb-12 sm:mb-16">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-charcoal dark:text-white mb-4">
            Running Blog
          </h1>
          <p className="text-lg sm:text-xl text-gray-600 dark:text-gray-300 max-w-3xl mx-auto">
            Expert insights on AI-powered training, performance analytics, and proven strategies to help you run faster and smarter.
          </p>
        </div>

        <section className="mb-10 rounded-xl border border-gray-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 p-4" aria-label="Find running articles">
          <label htmlFor="blog-search" className="block text-sm font-semibold text-charcoal dark:text-white mb-2">Find an article by goal or topic</label>
          <Input id="blog-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try: marathon, pace, Strava, AI coach" className="mb-4" />
          <div className="flex flex-wrap gap-2">
            {categories.map((item) => (
              <button key={item} type="button" onClick={() => setCategory(item)} className={`rounded-full px-3 py-1.5 text-sm border ${category === item ? "bg-strava-orange text-white border-strava-orange" : "bg-white dark:bg-slate-900 border-gray-300 dark:border-slate-600"}`} aria-pressed={category === item}>
                {item}
              </button>
            ))}
          </div>
        </section>

        {/* Blog Posts Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8 mb-16">
          {filteredPosts.map((post) => (
            <Link key={post.slug} href={`/blog/${post.slug}`}>
              <Card className="h-full hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 cursor-pointer bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700">
                <CardHeader>
                  <div className={`w-12 h-12 bg-gradient-to-r ${post.gradient} rounded-xl flex items-center justify-center mb-4`}>
                    <post.icon className="h-6 w-6 text-white" />
                  </div>
                  <div className="flex items-center gap-2 mb-3">
                    <Badge variant="secondary" className="text-xs">{post.category}</Badge>
                  </div>
                  <CardTitle className="text-xl font-bold text-charcoal dark:text-white mb-2 line-clamp-2">
                    {post.title}
                  </CardTitle>
                  <CardDescription className="text-gray-600 dark:text-gray-300 line-clamp-3">
                    {post.description}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between text-sm text-gray-500 dark:text-gray-400">
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-4 w-4" />
                        <span>{post.date}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="h-4 w-4" />
                        <span>{post.readTime}</span>
                      </div>
                    </div>
                    <ArrowRight className="h-5 w-5 text-strava-orange" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        {filteredPosts.length === 0 && (
          <p className="text-center text-gray-600 dark:text-gray-300 -mt-8 mb-16">No article matches that search. Try a broader topic.</p>
        )}

        {/* CTA Section */}
        <Card className="bg-gradient-to-r from-purple-500 to-indigo-600 border-0 text-white">
          <CardHeader className="text-center py-12">
            <CardTitle className="text-2xl sm:text-3xl font-bold mb-4">
              Ready to Transform Your Running?
            </CardTitle>
            <CardDescription className="text-white/90 text-lg mb-6 max-w-2xl mx-auto">
              Explore a sample run analysis, or calculate a race goal without signing in.
            </CardDescription>
            <a href="/sample-run-analysis" className="inline-block p-3 rounded-lg bg-white text-purple-900">See a sample analysis</a> <a className="underline" href="/compare">Compare running apps</a>
          </CardHeader>
        </Card>
      </main>

      <Footer />
    </div>
  );
}

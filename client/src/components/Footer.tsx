import { Activity, ExternalLink } from "lucide-react";
import { Link, useLocation } from "wouter";
import { VERSION } from "@shared/version";
import { footerRunningResources } from "@shared/footerRunningResources";
import { APP_STORE_CTA, APP_STORE_LINK_REL } from "@shared/iosAppContent";
import { storeLinkForPage } from "@shared/storeLinks";
import { StravaPoweredBy } from "@/components/StravaConnect";

export default function Footer() {
  const [path] = useLocation();
  return (
    <footer className="bg-charcoal text-white py-12 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="grid md:grid-cols-5 gap-8">
          <div className="md:col-span-2">
            <div className="flex items-center space-x-3 mb-4">
              <div className="w-8 h-8 bg-strava-orange rounded-lg flex items-center justify-center">
                <Activity className="text-white" size={16} />
              </div>
              <h3 className="text-xl font-bold">RunAnalytics</h3>
            </div>
            <p className="text-gray-400 mb-4">
              Turning your raw running data into your next Personal Record. Stop guessing how to train and start running with confidence.
            </p>
          </div>
          
          <div>
            <h4 className="font-semibold mb-4">Product</h4>
            <ul className="space-y-2 text-gray-400">
              <li><Link href="/integrations" className="hover:text-white transition-colors">Garmin &amp; Strava connections</Link></li>
              <li><Link href="/garmin" className="hover:text-white transition-colors">Garmin Connect sync</Link></li>
              <li><Link href="/garmin/recovery" className="hover:text-white transition-colors">Garmin sleep &amp; HRV dashboard</Link></li>
              <li><Link href="/garmin/setup" className="hover:text-white transition-colors">Garmin setup &amp; sync guide</Link></li>
              <li><Link href="/strava" className="hover:text-white transition-colors">Strava analytics</Link></li>
              <li><Link href="/ios-app" className="hover:text-white transition-colors" data-testid="link-ios-app">iPhone &amp; iPad App</Link></li>
              <li><a href={storeLinkForPage(path)} rel={APP_STORE_LINK_REL} className="hover:text-white transition-colors">{APP_STORE_CTA}</a></li>
              <li><Link href="/features" className="hover:text-white transition-colors" data-testid="link-features">Features</Link></li>
              <li><Link href="/pricing" className="hover:text-white transition-colors" data-testid="link-pricing">Pricing</Link></li>
              <li><Link href="/tools" className="hover:text-white transition-colors" data-testid="link-tools">Tools</Link></li>
              <li><Link href="/ai-running-coach" className="hover:text-white transition-colors" data-testid="link-ai-coach">AI Running Coach</Link></li>
              <li><Link href="/ai-running-coaching-guide" className="hover:text-white transition-colors" data-testid="link-ai-coaching-guide">Free AI Coaching Guide</Link></li>
              <li><Link href="/ai-agent-coach" className="hover:text-white transition-colors" data-testid="link-ai-agent-coach">AI Agent Coach</Link></li>
              <li><Link href="/proactive-running-coach" className="hover:text-white transition-colors" data-testid="link-proactive-running-coach">WhatsApp AI Coach</Link></li>
              <li><Link href="/mcp-server" className="hover:text-white transition-colors" data-testid="link-mcp-server">Read-Only MCP Server</Link></li>
              <li><Link href="/developers/mcp" className="hover:text-white transition-colors" data-testid="link-mcp-docs">MCP Documentation</Link></li>
              <li><Link href="/chrome-extension" className="hover:text-white transition-colors" data-testid="link-chrome-extension">Chrome Extension</Link></li>
              <li><Link href="/blog" className="hover:text-white transition-colors" data-testid="link-blog">Blog</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold mb-4">Tools</h4>
            <ul className="space-y-2 text-gray-400">
              <li><Link href="/tools/race-predictor" className="hover:text-white transition-colors" data-testid="link-tool-race-predictor">Race Predictor</Link></li>
              <li><Link href="/tools/aerobic-decoupling-calculator" className="hover:text-white transition-colors" data-testid="link-tool-aerobic">Aerobic Decoupling</Link></li>
              <li><Link href="/tools/training-split-analyzer" className="hover:text-white transition-colors" data-testid="link-tool-training-split">Training Split Analyzer</Link></li>
              <li><Link href="/tools/marathon-fueling" className="hover:text-white transition-colors" data-testid="link-tool-fueling">Marathon Fueling</Link></li>
              <li><Link href="/tools/cadence-analyzer" className="hover:text-white transition-colors" data-testid="link-tool-cadence">Form Stability</Link></li>
              {footerRunningResources.map(({ label, testId, ...link }) => (
                <li key={link.href}>
                  <a {...link} className="inline-flex items-center gap-1 text-teal-300 hover:text-white focus-visible:underline transition-colors" data-testid={testId}>
                    <span>{label}</span>
                    <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
              ))}
              <li><Link href="/tools/training-pace-calculator" className="hover:text-white transition-colors">Training Paces</Link></li>
              <li><Link href="/tools/race-split-calculator" className="hover:text-white transition-colors">Race Splits</Link></li>
              <li><Link href="/tools/shoes" className="hover:text-white transition-colors" data-testid="link-tool-shoes">Running Shoe Hub</Link></li>
              <li><Link href="/tools/shoe-finder" className="hover:text-white transition-colors" data-testid="link-tool-shoe-finder">Shoe Finder</Link></li>
              <li><Link href="/tools/shoes/compare" className="hover:text-white transition-colors" data-testid="link-tool-shoe-comparisons">Shoe Comparisons</Link></li>
              <li><Link href="/tools/rotation-planner" className="hover:text-white transition-colors" data-testid="link-tool-rotation">Rotation Planner</Link></li>
              <li><Link href="/tools/heatmap" className="hover:text-white transition-colors" data-testid="link-tool-heatmap">Running Heatmap</Link></li>
            </ul>
          </div>
          
          <div>
            <h4 className="font-semibold mb-4">Company</h4>
            <ul className="space-y-2 text-gray-400">
              <li><Link href="/about" className="hover:text-white transition-colors" data-testid="link-about">About</Link></li>
              <li><Link href="/faq" className="hover:text-white transition-colors" data-testid="link-faq">FAQ</Link></li>
              <li><Link href="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/ios-app/privacy" className="hover:text-white transition-colors">iOS App Privacy</Link></li>
              <li><Link href="/terms" className="hover:text-white transition-colors" data-testid="link-terms">Terms of Service</Link></li>
              <li><Link href="/contact" className="hover:text-white transition-colors">Contact</Link></li>
            </ul>
          </div>
        </div>

        <div className="grid md:grid-cols-5 gap-8 mt-8">
          <div className="md:col-span-5">
            <h4 className="font-semibold mb-4">Blog</h4>
            <ul className="grid md:grid-cols-3 gap-2 text-gray-400">
              <li><Link href="/blog/ai-agent-coach-proactive-coaching" className="hover:text-white transition-colors">AI Agent Coach: Proactive Coaching</Link></li>
              <li><Link href="/blog/how-to-pick-a-training-plan" className="hover:text-white transition-colors">How to Pick a Training Plan</Link></li>
              <li><Link href="/blog/ai-running-coach-complete-guide-2026" className="hover:text-white transition-colors">AI Running Coach Guide 2026</Link></li>
              <li><Link href="/blog/best-strava-analytics-tools-2026" className="hover:text-white transition-colors">Best Strava Analytics Tools 2026</Link></li>
              <li><Link href="/blog/how-to-improve-running-pace" className="hover:text-white transition-colors">How to Improve Running Pace</Link></li>
              <li><Link href="/blog/heart-rate-drift-aerobic-decoupling" className="hover:text-white transition-colors">Heart Rate Drift Explained</Link></li>
              <li><Link href="/blog/running-cadence-by-pace" className="hover:text-white transition-colors">Running Cadence by Pace</Link></li>
              <li><Link href="/blog/80-20-running-training-split" className="hover:text-white transition-colors">80/20 Training Split</Link></li>
              <li><Link href="/blog/marathon-fueling-calculator-guide" className="hover:text-white transition-colors">Marathon Fueling Guide</Link></li>
              <li><Link href="/blog/ai-running-coach-vs-training-plan" className="hover:text-white transition-colors">AI Coach vs Training Plan</Link></li>
            </ul>
          </div>
        </div>
        
        <div className="border-t border-gray-700 mt-8 pt-8 text-center text-gray-400">
          <div className="flex flex-col sm:flex-row justify-between items-center space-y-3 sm:space-y-0">
            <div className="flex flex-col items-center sm:items-start space-y-2">
              <p>&copy; 2026 RunAnalytics. All rights reserved.</p>
              <StravaPoweredBy variant="white" size="sm" />
            </div>
            <div className="flex items-center space-x-4">
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

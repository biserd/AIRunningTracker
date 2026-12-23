import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Activity, AlertTriangle, Bot, CheckCircle, ChevronLeft, ChevronRight, Clock,
  Database, ExternalLink, Gauge, Layers, Power, RefreshCw, Search, Server,
  Settings2, Shield, ShoppingBag, Target, TestTube2, TrendingUp, UserCheck, Users,
  XCircle,
} from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import AppHeader from "@/components/AppHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { StarterJourneyReport } from "@/components/StarterJourneyReport";
import { SearchConversions } from "@/components/SearchConversions";
import { SeoGrowth } from "@/components/SeoGrowth";
import { DashboardConversion } from "@/components/DashboardConversion";
import { PostRunEngagement } from "@/components/PostRunEngagement";

type SectionKey = "seo" | "overview" | "conversion" | "growth" | "campaigns" | "users" | "coach" | "system" | "catalog";

interface AdminStats { totalUsers: number; connectedUsers: number; totalActivities: number; }
interface GrowthData {
  periodDays: number; generatedAt: string;
  cohort: { signups: number; connected: number; previewReady: number; currentlyTrialing: number; currentlyPaid: number };
  current: { activePaid: number; activeTrials: number; activeRunners: number };
  cancellations: number;
  stages: Array<{ key: string; label: string; count: number; conversionFromPrevious: number | null }>;
}
interface CampaignStatus {
  workerActive: boolean; campaignsEnabled: boolean; dryRun: boolean; hourlyLimit: number; sendsThisHour: number;
  rolloutPercent: number; holdoutPercent: number; lastRunAt: string | null; jobsProcessed: number; jobsFailed: number;
  operationalState: "blocked" | "disabled" | "dry_run" | "canary" | "live"; nextAction: string;
  readiness: { ready: boolean; checks: Record<string, boolean> };
  signupReminderSchedule?: { daysAfterSignup: number[]; includeUnknownConsent?: boolean; daytimeWindow?: { startHour: number; endHour: number; defaultUtcFallback: string } } | null;
}
interface SegmentStats {
  segments: Record<string, number>; eligible: number; suppressed: number; paid: number; total: number; marketingAudience: number;
  suppressionReasons: Record<string, number>;
}
interface LifecycleAnalytics { rows: Array<{ campaign: string; variant: string; sent: number; delivered: number; clicked: number; trials: number; bounced: number; complained: number }> }
interface SignupEmailFunnel { rows: Array<{ step: "DAY1" | "DAY7" | "DAY14"; sent: number; trackable: number; clicked: number; results: number; trials: number }> }
const SIGNUP_EMAIL_LABELS = {
  DAY1: ["Day 1", "Free coach or race predictor"],
  DAY7: ["Day 7", "Race predictor"],
  DAY14: ["Day 14", "Marathon fueling planner"],
} as const;
interface AgentStats {
  totalRuns: number; last24Hours: number; successRate: number;
  byStatus: Array<{ status: string; count: number }>;
  recentRuns: Array<{ id: number; userId: number; runType: string; triggeredBy: string; status: string; createdAt: string; errorMessage?: string }>;
}
interface SystemPerformance {
  telemetryWindowMinutes: number; telemetryAvailable: boolean;
  apiMetrics: { totalRequests: number; avgResponseTime: number; errorRate: number; requestsPerHour: number };
  databaseMetrics: { connectionStatus: "healthy" | "warning" | "error"; avgQueryTime: number };
  systemHealth: { uptime: number; memoryUsage: number; status: "operational" | "degraded" | "down" };
  recentErrors: Array<{ timestamp: string; statusCode: number; endpoint: string; method: string; userId?: number; errorMessage?: string; elapsedTime?: number; severity: "critical" | "warning" | "info"; expected: boolean; category: string }>;
  performanceTrend: Array<{ timestamp: string; responseTime: number; requestCount: number; errorCount: number }>;
  slowRequests: Array<{ timestamp: string; endpoint: string; method: string; userId?: number; elapsedTime: number; statusCode: number }>;
}
interface AdminUser {
  id: number; email?: string; firstName?: string; lastName?: string; stravaConnected: boolean; unitPreference?: string; isAdmin: boolean;
  createdAt?: string; lastSyncAt?: string; lastSeenAt?: string; subscriptionPlan?: string; subscriptionStatus?: string; trialEndsAt?: string;
  marketingConsentStatus?: string; marketingOptOut: boolean; premiumPreviewCreatedAt?: string; coachEnabled: boolean;
}

const SECTIONS: Array<{ key: SectionKey; label: string; icon: typeof Users }> = [
  { key: "overview", label: "Overview", icon: Gauge }, { key:"seo", label:"SEO & AI Growth", icon:TrendingUp }, { key: "growth", label: "Growth", icon: TrendingUp },
  { key: "conversion", label: "Dashboard Conversion", icon: TrendingUp },
  { key: "campaigns", label: "Campaigns", icon: Target }, { key: "users", label: "Users", icon: Users },
  { key: "coach", label: "Coach operations", icon: Bot }, { key: "system", label: "System", icon: Server },
  { key: "catalog", label: "Catalog", icon: ShoppingBag },
];
const SEGMENT_LABELS: Record<string, string> = {
  signup_unpaid: "Signup reminders · days 1, 7, 14",
  signup_no_strava: "No Strava", preview_ready_unseen: "Preview unseen", preview_engaged_no_trial: "Preview engaged",
  checkout_abandoned: "Checkout left", trial_needs_activation: "Trial activation", trial_engaged: "Trial engaged",
  trial_ending: "Trial ending", trial_expired_winback: "Trial win-back", inactive_free: "Inactive free",
};
const SUPPRESSION_LABELS: Record<string, string> = {
  sequence_expired: "Outside signup reminder window", existing_subscription: "Existing trial or subscription", internal_account: "Internal account", unknown_subscription: "Unknown billing state", invalid_signup_date: "Missing signup date",
  missing_email: "Missing email", consent_missing: "Consent not collected", unsubscribed: "Unsubscribed",
  delivery_suppressed: "Bounce or complaint", paid: "Paid and excluded", not_currently_eligible: "No current lifecycle trigger",
};

function pct(numerator: number, denominator: number) { return denominator > 0 ? `${Math.round((numerator / denominator) * 1000) / 10}%` : "Not enough data"; }
function dateLabel(value?: string | null) { return value ? new Date(value).toLocaleString() : "Never"; }
function statusTone(status: string) {
  if (["operational", "healthy", "live", "completed", "sent"].includes(status)) return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (["blocked", "down", "critical", "failed"].includes(status)) return "bg-red-100 text-red-800 border-red-200";
  if (["degraded", "warning", "canary", "dry_run", "pending"].includes(status)) return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function StatCard({ label, value, note, icon: Icon }: { label: string; value: string | number; note: string; icon: typeof Users }) {
  return <Card><CardContent className="p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-medium text-slate-600">{label}</p><p className="mt-2 text-3xl font-bold text-slate-950">{value}</p><p className="mt-1 text-xs text-slate-500">{note}</p></div><Icon className="h-5 w-5 text-orange-500" /></div></CardContent></Card>;
}

function BulkConfirm({ open, title, description, phrase, pending, onClose, onConfirm }: { open: boolean; title: string; description: string; phrase: string; pending: boolean; onClose: () => void; onConfirm: () => void }) {
  const [value, setValue] = useState("");
  useEffect(() => { if (!open) setValue(""); }, [open]);
  return <Dialog open={open} onOpenChange={(next) => { if (!next && !pending) onClose(); }}><DialogContent><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader><div><p className="mb-2 text-sm text-slate-600">Type <strong>{phrase}</strong> to continue.</p><Input value={value} onChange={(event) => setValue(event.target.value)} autoComplete="off" /></div><DialogFooter><Button variant="outline" onClick={onClose} disabled={pending}>Cancel</Button><Button variant="destructive" onClick={onConfirm} disabled={pending || value !== phrase}>{pending ? "Working..." : "Confirm"}</Button></DialogFooter></DialogContent></Dialog>;
}

export default function AdminPage() {
  const { user, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [section, setSection] = useState<SectionKey>(() => new URLSearchParams(window.location.search).get("section")==="seo"?"seo":new URLSearchParams(window.location.search).get("section") === "conversion" ? "conversion" : "overview");
  const [days, setDays] = useState(30);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState("");
  const [planFilter, setPlanFilter] = useState("all");
  const [stravaFilter, setStravaFilter] = useState("all");
  const [consentFilter, setConsentFilter] = useState("all");
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [bulkAction, setBulkAction] = useState<null | "welcome" | "product" | "launch" | "live" | "enable_live">(null);
  const [safety, setSafety] = useState({ dryRun: true, hourlyLimit: 50, rolloutPercent: 5, holdoutPercent: 10 });
  const adminEnabled = Boolean(user?.isAdmin);

  useEffect(() => { if (!authLoading && user && !user.isAdmin) setLocation("/dashboard"); }, [authLoading, user, setLocation]);

  // Fetch only the active section's dependencies. Keep overview health checks,
  // but do not poll hidden campaign/catalog panels or refetch on every tab switch.
  const needs = (...sections: SectionKey[]) => adminEnabled && sections.includes(section);
  const stats = useQuery<AdminStats>({ queryKey: ["/api/admin/stats"], enabled: needs("overview"), staleTime: 30000 });
  const growth = useQuery<GrowthData>({ queryKey: [`/api/admin/growth?days=${days}`], enabled: needs("overview", "growth"), staleTime: 30000 });
  const campaign = useQuery<CampaignStatus>({ queryKey: ["/api/admin/campaigns/worker-status"], enabled: needs("overview", "campaigns"), staleTime: 15000, refetchInterval: 30000 });
  const segments = useQuery<SegmentStats>({ queryKey: ["/api/admin/campaigns/segment-stats"], enabled: needs("overview", "campaigns"), staleTime: 30000, refetchInterval: 60000 });
  const lifecycle = useQuery<LifecycleAnalytics>({ queryKey: ["/api/admin/campaigns/analytics"], enabled: needs("campaigns"), staleTime: 30000, refetchInterval: 60000 });
  const signupFunnel = useQuery<SignupEmailFunnel>({ queryKey: ["/api/admin/campaigns/signup-funnel"], enabled: needs("campaigns"), staleTime: 30000, refetchInterval: 60000 });
  const agent = useQuery<AgentStats>({ queryKey: ["/api/admin/agent-stats"], enabled: needs("overview", "coach"), staleTime: 30000, refetchInterval: 30000 });
  const performance = useQuery<SystemPerformance>({ queryKey: ["/api/admin/performance"], enabled: needs("overview", "system"), staleTime: 30000, refetchInterval: 30000 });
  const welcome = useQuery<{ total: number; sent: number; pending: number }>({ queryKey: ["/api/admin/welcome-campaign/stats"], enabled: needs("campaigns"), staleTime: 30000 });
  const launch = useQuery<{ count: number }>({ queryKey: ["/api/admin/launch-emails/pending"], enabled: needs("campaigns"), staleTime: 30000 });
  const userUrl = `/api/admin/users?page=${page}&pageSize=${pageSize}&search=${encodeURIComponent(search)}&plan=${planFilter}&strava=${stravaFilter}&consent=${consentFilter}`;
  const users = useQuery<{ users: AdminUser[]; total: number; page: number; pageSize: number }>({ queryKey: [userUrl], enabled: adminEnabled && section === "users" });

  useEffect(() => { if (campaign.data) setSafety({ dryRun: campaign.data.dryRun, hourlyLimit: campaign.data.hourlyLimit, rolloutPercent: campaign.data.rolloutPercent, holdoutPercent: campaign.data.holdoutPercent }); }, [campaign.data]);

  const refreshAdmin = () => queryClient.invalidateQueries({ predicate: (query) => String(query.queryKey[0] || "").startsWith("/api/admin/") });
  const notifySuccess = (title: string, description: string) => { toast({ title, description }); refreshAdmin(); };
  const notifyError = (error: any) => toast({ title: "Action failed", description: error?.message || "Please try again", variant: "destructive" });
  const toggleCampaign = useMutation({ mutationFn: ({ enabled, confirmation }: { enabled: boolean; confirmation?: string }) => apiRequest("/api/admin/campaigns/toggle", "POST", { enabled, confirmation }), onSuccess: (data) => notifySuccess(data.campaignsEnabled ? "Lifecycle enabled" : "Lifecycle paused", data.message), onError: notifyError });
  const saveSafety = useMutation({ mutationFn: (confirmation?: string) => apiRequest("/api/admin/campaigns/safety-config", "POST", { ...safety, confirmation }), onSuccess: () => { setBulkAction(null); notifySuccess("Safety settings saved", "The worker will use the updated rollout controls."); }, onError: notifyError });
  const enroll = useMutation({ mutationFn: () => apiRequest("/api/admin/campaigns/enroll-missing", "POST"), onSuccess: (data) => notifySuccess("Eligibility reconciled", data.message), onError: notifyError });
  const processNow = useMutation({ mutationFn: () => apiRequest("/api/admin/campaigns/process", "POST"), onSuccess: () => notifySuccess("Worker checked", "Due jobs were processed using the current safety settings."), onError: notifyError });
  const testLifecycle = useMutation({ mutationFn: () => apiRequest("/api/admin/campaigns/test", "POST", campaign.data?.signupReminderSchedule ? { segment: "signup_unpaid", step: "DAY1" } : { segment: "checkout_abandoned" }), onSuccess: (data) => notifySuccess("Test email sent", `Sent to ${data.recipient}. No campaign state was changed.`), onError: notifyError });
  const sendWelcomeTest = useMutation({ mutationFn: () => apiRequest("/api/admin/welcome-campaign/test", "POST"), onSuccess: (data) => notifySuccess("Test email sent", data.message), onError: notifyError });
  const sendProductTest = useMutation({ mutationFn: () => apiRequest("/api/admin/send-product-update?test=true", "POST"), onSuccess: (data) => notifySuccess("Test email sent", data.message), onError: notifyError });
  const bulkMutation = useMutation({ mutationFn: (action: "welcome" | "product" | "launch") => apiRequest(action === "welcome" ? "/api/admin/welcome-campaign/send-all" : action === "product" ? "/api/admin/send-product-update" : "/api/admin/send-launch-emails", "POST", { confirmation: action === "welcome" ? "SEND WELCOME" : action === "product" ? "SEND UPDATE" : "SEND LAUNCH" }), onSuccess: (data) => { setBulkAction(null); notifySuccess("Campaign completed", data.message || `Sent ${data.sent || 0} emails.`); }, onError: notifyError });

  const criticalErrors = performance.data?.recentErrors.filter((item) => item.severity === "critical" && !item.expected) || [];
  const pendingAgent = agent.data?.byStatus.find((row) => row.status === "pending")?.count || 0;
  const attention = useMemo(() => {
    const items: Array<{ title: string; detail: string; target: SectionKey; tone: string }> = [];
    if (campaign.data?.operationalState === "blocked") items.push({ title: "Lifecycle delivery is blocked", detail: campaign.data.nextAction, target: "campaigns", tone: "red" });
    else if (campaign.data?.operationalState === "disabled") items.push({ title: "Lifecycle delivery is paused", detail: campaign.data.nextAction, target: "campaigns", tone: "amber" });
    if ((segments.data?.suppressionReasons.consent_missing || 0) > 0) items.push({ title: "Marketing consent is missing", detail: `${segments.data?.suppressionReasons.consent_missing} accounts cannot receive marketing messages.`, target: "campaigns", tone: "amber" });
    if (pendingAgent > 0) items.push({ title: "Coach jobs need review", detail: `${pendingAgent} agent runs are pending.`, target: "coach", tone: "amber" });
    if (criticalErrors.length > 0) items.push({ title: "Server errors detected", detail: `${criticalErrors.length} recent server errors need investigation.`, target: "system", tone: "red" });
    return items;
  }, [campaign.data, segments.data, pendingAgent, criticalErrors.length]);

  if (authLoading || !user || !user.isAdmin) return <div className="flex min-h-screen items-center justify-center bg-slate-50"><p className="text-slate-600">Checking admin access...</p></div>;

  const renderOverview = () => <div className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="New runners" value={growth.data?.cohort.signups ?? "-"} note={`Last ${days} days`} icon={Users} /><StatCard label="Strava activation" value={growth.data ? pct(growth.data.cohort.connected, growth.data.cohort.signups) : "-"} note={`${growth.data?.cohort.connected || 0} new runners connected`} icon={UserCheck} /><StatCard label="Trials started" value={growth.data?.stages.find((stage) => stage.key === "trial_started")?.count ?? "-"} note={`Last ${days} days`} icon={TestTube2} /><StatCard label="Active paid runners" value={growth.data?.current.activePaid ?? "-"} note={`${growth.data?.current.activeTrials || 0} active trials`} icon={Target} /></div>
    <Card><CardHeader><CardTitle>Needs attention</CardTitle></CardHeader><CardContent className="space-y-3">{attention.length === 0 ? <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4"><CheckCircle className="h-5 w-5 text-emerald-600" /><div><p className="font-medium text-emerald-900">No urgent operator actions</p><p className="text-sm text-emerald-700">Campaign, coach and system checks are clear.</p></div></div> : attention.map((item) => <button key={item.title} onClick={() => setSection(item.target)} className={`flex w-full items-center justify-between rounded-lg border p-4 text-left ${item.tone === "red" ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50"}`}><div><p className="font-semibold text-slate-950">{item.title}</p><p className="mt-1 text-sm text-slate-600">{item.detail}</p></div><ExternalLink className="h-4 w-4 text-slate-500" /></button>)}</CardContent></Card>
    <div className="grid gap-6 xl:grid-cols-2"><FunnelCard growth={growth.data} /><Card><CardHeader><CardTitle>Platform context</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-3"><div><p className="text-sm text-slate-500">Total runners</p><p className="text-2xl font-bold">{stats.data?.totalUsers ?? "-"}</p></div><div><p className="text-sm text-slate-500">Strava connected</p><p className="text-2xl font-bold">{stats.data?.connectedUsers ?? "-"}</p></div><div><p className="text-sm text-slate-500">Activities stored</p><p className="text-2xl font-bold">{stats.data?.totalActivities ?? "-"}</p></div><p className="col-span-full text-sm text-slate-500">Lifetime totals provide context. Growth and conversion decisions should use the dated funnel.</p></CardContent></Card></div>
  </div>;

  const renderGrowth = () => <div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-bold">Growth and conversion</h2><p className="text-sm text-slate-600">Server-authoritative trial and paid events, plus product activation signals.</p></div><Select value={String(days)} onValueChange={(value) => setDays(Number(value))}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="7">Last 7 days</SelectItem><SelectItem value="30">Last 30 days</SelectItem><SelectItem value="90">Last 90 days</SelectItem></SelectContent></Select></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5"><StatCard label="Signups" value={growth.data?.cohort.signups ?? "-"} note="New-account cohort" icon={Users} /><StatCard label="Connected" value={growth.data?.cohort.connected ?? "-"} note={growth.data ? pct(growth.data.cohort.connected, growth.data.cohort.signups) : "-"} icon={Activity} /><StatCard label="Preview ready" value={growth.data?.cohort.previewReady ?? "-"} note={growth.data ? pct(growth.data.cohort.previewReady, growth.data.cohort.signups) : "-"} icon={Target} /><StatCard label="Current trials" value={growth.data?.current.activeTrials ?? "-"} note="All active trials" icon={TestTube2} /><StatCard label="Cancellations" value={growth.data?.cancellations ?? "-"} note={`Events in ${days} days`} icon={XCircle} /></div><StarterJourneyReport /><FunnelCard growth={growth.data} detailed /></div>;

  const renderSignupFunnel = () => <Card data-testid="signup-email-funnel">
    <CardHeader>
      <CardTitle>Signup reminder funnel</CardTitle>
      <p className="text-sm text-slate-600">Counts are per sent email. Repeated clicks or results from the same email count once. Trials are confirmed by Stripe.</p>
    </CardHeader>
    <CardContent className="space-y-3">
      {signupFunnel.isError ? <p role="status" className="text-sm text-slate-600">Couldn’t load reminder performance. Use Refresh data to try again.</p>
        : !signupFunnel.data ? <p role="status" className="text-sm text-slate-600">Loading reminder performance…</p>
        : <>
          <Table aria-label="Signup reminder funnel">
            <TableHeader><TableRow><TableHead>Email</TableHead><TableHead className="text-right">Sent</TableHead><TableHead className="text-right">Unique clicks</TableHead><TableHead className="text-right">Answer or result</TableHead><TableHead className="text-right">Trial starts</TableHead></TableRow></TableHeader>
            <TableBody>{signupFunnel.data.rows.map(row => <TableRow key={row.step} data-testid={`signup-funnel-${row.step.toLowerCase()}`}>
              <TableCell><span className="whitespace-nowrap font-semibold">{SIGNUP_EMAIL_LABELS[row.step][0]}</span><span className="block text-xs text-slate-600">{SIGNUP_EMAIL_LABELS[row.step][1]}</span></TableCell>
              <TableCell className="text-right tabular-nums">{row.sent}{row.trackable < row.sent && <span className="block text-xs text-slate-600">{row.trackable} tracked</span>}</TableCell>
              <TableCell className="text-right tabular-nums">{row.clicked}</TableCell>
              <TableCell className="text-right tabular-nums">{row.results}</TableCell>
              <TableCell className="text-right tabular-nums">{row.trials}</TableCell>
            </TableRow>)}</TableBody>
          </Table>
          <p className="text-xs text-slate-600">Older untracked sends appear in Sent only. Clicks count when the destination opens in a browser; results include coach replies, race predictions, and fueling schedules runners choose to use, copy or print.</p>
        </>}
    </CardContent>
  </Card>;

  const renderCampaigns = () => <div className="space-y-6"><div><h2 className="text-2xl font-bold">Campaign center</h2><p className="text-sm text-slate-600">Audience safety, testing, lifecycle delivery and one-time announcements in one workflow.</p></div>{renderSignupFunnel()}<Card><CardHeader><div className="flex flex-wrap items-start justify-between gap-4"><div><CardTitle>Lifecycle delivery</CardTitle><p className="mt-1 text-sm text-slate-600">{campaign.data?.nextAction}</p></div><Badge className={statusTone(campaign.data?.operationalState || "disabled")}>{(campaign.data?.operationalState || "loading").replace(/_/g, " ")}</Badge></div></CardHeader><CardContent className="space-y-5">
    {campaign.data?.signupReminderSchedule?.includeUnknownConsent && <p className="rounded-lg border border-orange-100 bg-orange-50 p-3 text-sm text-orange-950">Signup reminders include accounts with unknown consent. Premium subscribers, active trials, unsubscribed or opted-out accounts and delivery-suppressed addresses are excluded. Sending requires the worker enabled and dry-run off.</p>}
    {campaign.data?.signupReminderSchedule?.daytimeWindow && <p className="rounded-lg border p-3 text-sm text-slate-600">Daytime delivery: 9 a.m.–6 p.m. in the saved local timezone. Default UTC or missing timezone uses America/New_York for this campaign only. Quiet hours are respected; reserved final reminders stay held until you enable sending.</p>}
    {!campaign.data?.readiness.ready && <div className="rounded-lg border border-red-200 bg-red-50 p-4"><p className="font-semibold text-red-900">Delivery configuration is incomplete</p><p className="mt-1 text-sm text-red-700">Missing: {Object.entries(campaign.data?.readiness.checks || {}).filter(([, ok]) => !ok).map(([key]) => key).join(", ")}</p></div>}
    <div className="grid gap-4 md:grid-cols-4"><label className="space-y-2 rounded-lg border p-4"><span className="text-sm font-medium">Dry-run</span><div className="flex items-center justify-between"><span className="text-xs text-slate-500">No delivery</span><Switch checked={safety.dryRun} onCheckedChange={(checked) => setSafety((current) => ({ ...current, dryRun: checked }))} /></div></label><label className="space-y-2 rounded-lg border p-4"><span className="text-sm font-medium">Rollout percent</span><Input type="number" min={0} max={100} value={safety.rolloutPercent} onChange={(event) => setSafety((current) => ({ ...current, rolloutPercent: Number(event.target.value) }))} /></label><label className="space-y-2 rounded-lg border p-4"><span className="text-sm font-medium">Holdout percent</span><Input type="number" min={0} max={50} value={safety.holdoutPercent} onChange={(event) => setSafety((current) => ({ ...current, holdoutPercent: Number(event.target.value) }))} /></label><label className="space-y-2 rounded-lg border p-4"><span className="text-sm font-medium">Hourly limit</span><Input type="number" min={1} max={500} value={safety.hourlyLimit} onChange={(event) => setSafety((current) => ({ ...current, hourlyLimit: Number(event.target.value) }))} /></label></div>
    <div className="flex flex-wrap gap-2"><Button onClick={() => safety.dryRun ? saveSafety.mutate(undefined) : setBulkAction("live")} disabled={saveSafety.isPending}><Settings2 className="mr-2 h-4 w-4" />Save safety settings</Button><Button variant="outline" onClick={() => testLifecycle.mutate()} disabled={testLifecycle.isPending}><TestTube2 className="mr-2 h-4 w-4" />Send lifecycle test to me</Button><Button variant="outline" onClick={() => enroll.mutate()} disabled={enroll.isPending}><Users className="mr-2 h-4 w-4" />Reconcile audience</Button><Button variant="outline" onClick={() => processNow.mutate()} disabled={processNow.isPending}><RefreshCw className="mr-2 h-4 w-4" />Check due jobs</Button><Button variant={campaign.data?.campaignsEnabled ? "destructive" : "outline"} onClick={() => { if (!campaign.data?.campaignsEnabled && !campaign.data?.dryRun) setBulkAction("enable_live"); else toggleCampaign.mutate({ enabled: !campaign.data?.campaignsEnabled }); }} disabled={toggleCampaign.isPending}><Power className="mr-2 h-4 w-4" />{campaign.data?.campaignsEnabled ? "Pause delivery" : "Enable worker"}</Button></div>
    <div className="grid gap-3 sm:grid-cols-4"><MiniStatus label="Worker timer" value={campaign.data?.workerActive ? "Active" : "Inactive"} /><MiniStatus label="Last check" value={dateLabel(campaign.data?.lastRunAt)} /><MiniStatus label="Processed" value={String(campaign.data?.jobsProcessed || 0)} /><MiniStatus label="Failed" value={String(campaign.data?.jobsFailed || 0)} /></div>
  </CardContent></Card><div className="grid gap-6 xl:grid-cols-2"><Card><CardHeader><CardTitle>Eligible lifecycle audiences</CardTitle></CardHeader><CardContent className="grid gap-3 sm:grid-cols-2">{Object.entries(segments.data?.segments || {}).map(([key, count]) => <div key={key} className="flex items-center justify-between rounded-lg border p-3"><span className="text-sm">{SEGMENT_LABELS[key] || key}</span><strong>{count}</strong></div>)}</CardContent></Card><Card><CardHeader><CardTitle>Why runners are excluded</CardTitle></CardHeader><CardContent className="space-y-3">{Object.entries(segments.data?.suppressionReasons || {}).map(([key, count]) => <div key={key} className="flex items-center justify-between"><span className="text-sm text-slate-600">{SUPPRESSION_LABELS[key] || key}</span><Badge variant="outline">{count}</Badge></div>)}</CardContent></Card></div>
  <Card><CardHeader><CardTitle>Campaigns and announcements</CardTitle></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>Campaign</TableHead><TableHead>Audience</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody><CampaignRow name="Signup follow-ups" note="Days 1, 7 and 14 after signup; stops on payment or opt-out" audience={`${segments.data?.eligible || 0} currently eligible`} status={campaign.data?.operationalState?.replace(/_/g, " ") || "loading"} action={<Button size="sm" variant="outline" onClick={() => testLifecycle.mutate()}>Test</Button>} /><CampaignRow name="Founder's welcome" note="One-time opted-in audience" audience={`${welcome.data?.pending || 0} pending`} status="manual" action={<><Button size="sm" variant="outline" onClick={() => sendWelcomeTest.mutate()}>Test</Button><Button size="sm" onClick={() => setBulkAction("welcome")} disabled={!welcome.data?.pending}>Review send</Button></>} /><CampaignRow name="Product update" note="Consented marketing audience" audience={`${segments.data?.marketingAudience || 0} eligible`} status="manual" action={<><Button size="sm" variant="outline" onClick={() => sendProductTest.mutate()}>Test</Button><Button size="sm" onClick={() => setBulkAction("product")} disabled={!segments.data?.marketingAudience}>Review send</Button></>} /><CampaignRow name="Waitlist launch" note="Original waitlist subscribers" audience={`${launch.data?.count || 0} pending`} status="manual" action={<Button size="sm" onClick={() => setBulkAction("launch")} disabled={!launch.data?.count}>Review send</Button>} /></TableBody></Table></CardContent></Card>
  <Card><CardHeader><CardTitle>Delivery and conversion</CardTitle></CardHeader><CardContent>{lifecycle.data?.rows.length ? <Table><TableHeader><TableRow><TableHead>Segment</TableHead><TableHead>Variant</TableHead><TableHead>Sent</TableHead><TableHead>Delivered</TableHead><TableHead>Clicked</TableHead><TableHead>Trials</TableHead><TableHead>Problems</TableHead></TableRow></TableHeader><TableBody>{lifecycle.data.rows.map((row) => <TableRow key={`${row.campaign}:${row.variant}`}><TableCell>{SEGMENT_LABELS[row.campaign] || row.campaign}</TableCell><TableCell>{row.variant}</TableCell><TableCell>{row.sent}</TableCell><TableCell>{row.delivered}</TableCell><TableCell>{row.clicked}</TableCell><TableCell>{row.trials}</TableCell><TableCell>{row.bounced + row.complained}</TableCell></TableRow>)}</TableBody></Table> : <p className="py-8 text-center text-sm text-slate-500">No lifecycle messages have been sent yet.</p>}</CardContent></Card></div>;

  const renderUsers = () => <div className="space-y-6"><div><h2 className="text-2xl font-bold">Runner accounts</h2><p className="text-sm text-slate-600">Search and filter account state without exposing credentials or private activity payloads.</p></div><Card><CardContent className="p-5"><div className="grid gap-3 md:grid-cols-5"><div className="relative md:col-span-2"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" /><Input className="pl-9" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Name, email or user ID" /></div><FilterSelect value={planFilter} onChange={(value) => { setPlanFilter(value); setPage(1); }} options={["all", "free", "trial", "paid", "canceled"]} /><FilterSelect value={stravaFilter} onChange={(value) => { setStravaFilter(value); setPage(1); }} options={["all", "connected", "disconnected"]} /><FilterSelect value={consentFilter} onChange={(value) => { setConsentFilter(value); setPage(1); }} options={["all", "consented", "unknown", "unsubscribed", "suppressed"]} /></div></CardContent></Card><Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-3"><CardTitle>{users.data?.total || 0} matching runners</CardTitle><Select value={String(pageSize)} onValueChange={(value) => { setPageSize(Number(value)); setPage(1); }}><SelectTrigger className="w-28"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="10">10 rows</SelectItem><SelectItem value="25">25 rows</SelectItem><SelectItem value="50">50 rows</SelectItem><SelectItem value="100">100 rows</SelectItem></SelectContent></Select></div></CardHeader><CardContent className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Runner</TableHead><TableHead>Plan</TableHead><TableHead>Strava</TableHead><TableHead>Marketing</TableHead><TableHead>Last sync</TableHead><TableHead>Joined</TableHead></TableRow></TableHeader><TableBody>{users.data?.users.map((runner) => <TableRow key={runner.id} className="cursor-pointer" onClick={() => setSelectedUser(runner)}><TableCell><p className="font-medium">{[runner.firstName, runner.lastName].filter(Boolean).join(" ") || `Runner ${runner.id}`}</p><p className="text-xs text-slate-500">{runner.email || "No email"} · ID {runner.id}</p></TableCell><TableCell><Badge variant="outline">{runner.subscriptionStatus === "trialing" ? "trial" : runner.subscriptionPlan || "free"}</Badge></TableCell><TableCell>{runner.stravaConnected ? "Connected" : "Not connected"}</TableCell><TableCell>{runner.marketingConsentStatus || "unknown"}</TableCell><TableCell>{dateLabel(runner.lastSyncAt)}</TableCell><TableCell>{runner.createdAt ? new Date(runner.createdAt).toLocaleDateString() : "Unknown"}</TableCell></TableRow>)}</TableBody></Table><div className="mt-4 flex items-center justify-end gap-3"><Button variant="outline" size="sm" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><span className="text-sm text-slate-600">Page {page} of {Math.max(1, Math.ceil((users.data?.total || 0) / pageSize))}</span><Button variant="outline" size="sm" onClick={() => setPage((value) => value + 1)} disabled={page >= Math.ceil((users.data?.total || 0) / pageSize)}><ChevronRight className="h-4 w-4" /></Button></div></CardContent></Card></div>;

  const renderCoach = () => <div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-bold">Coach operations</h2><p className="text-sm text-slate-600">Agent throughput, pending work and recent failures.</p></div><Button variant="outline" onClick={() => setLocation("/admin/queue")}><Layers className="mr-2 h-4 w-4" />Open queue dashboard</Button></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Agent runs" value={agent.data?.totalRuns || 0} note="All recorded runs" icon={Bot} /><StatCard label="Last 24 hours" value={agent.data?.last24Hours || 0} note="Recent throughput" icon={Clock} /><StatCard label="Success rate" value={`${agent.data?.successRate || 0}%`} note="Completed among terminal runs" icon={CheckCircle} /><StatCard label="Pending" value={pendingAgent} note="Review aging in queue" icon={AlertTriangle} /></div><Card><CardHeader><CardTitle>Recent agent runs</CardTitle></CardHeader><CardContent><Table><TableHeader><TableRow><TableHead>ID</TableHead><TableHead>Runner</TableHead><TableHead>Type</TableHead><TableHead>Trigger</TableHead><TableHead>Status</TableHead><TableHead>Created</TableHead></TableRow></TableHeader><TableBody>{agent.data?.recentRuns.map((run) => <TableRow key={run.id}><TableCell>{run.id}</TableCell><TableCell>{run.userId}</TableCell><TableCell>{run.runType}</TableCell><TableCell>{run.triggeredBy}</TableCell><TableCell><Badge className={statusTone(run.status)}>{run.status}</Badge></TableCell><TableCell>{dateLabel(run.createdAt)}</TableCell></TableRow>)}</TableBody></Table></CardContent></Card></div>;

  const renderSystem = () => <div className="space-y-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-bold">System health</h2><p className="text-sm text-slate-600">Measured request, database and runtime telemetry.</p></div><Button variant="outline" onClick={() => setLocation("/admin/performance-logs")}><Server className="mr-2 h-4 w-4" />Explore performance logs</Button></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="System state" value={performance.data?.systemHealth.status || "-"} note="Database and 5xx health" icon={Gauge} /><StatCard label="Requests" value={performance.data?.apiMetrics.requestsPerHour || 0} note="Measured in the last hour" icon={Activity} /><StatCard label="Average response" value={performance.data?.telemetryAvailable ? `${performance.data.apiMetrics.avgResponseTime}ms` : "No recent data"} note="Measured request logs" icon={Clock} /><StatCard label="Server error rate" value={performance.data?.telemetryAvailable ? `${performance.data.apiMetrics.errorRate}%` : "No recent data"} note="HTTP 5xx responses only" icon={AlertTriangle} /></div><div className="grid gap-6 xl:grid-cols-3"><Card className="xl:col-span-2"><CardHeader><CardTitle>Measured request trend</CardTitle></CardHeader><CardContent className="h-72">{performance.data?.telemetryAvailable ? <ResponsiveContainer width="100%" height="100%"><LineChart data={performance.data.performanceTrend}><XAxis dataKey="timestamp" tickFormatter={(value) => new Date(value).toLocaleTimeString([], { hour: "numeric" })} /><YAxis /><ChartTooltip labelFormatter={(value) => new Date(value).toLocaleString()} /><Line dataKey="responseTime" name="Response ms" stroke="#ea580c" strokeWidth={2} /><Line dataKey="errorCount" name="Server errors" stroke="#dc2626" strokeWidth={2} /></LineChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-sm text-slate-500">No request telemetry was recorded in the last hour.</div>}</CardContent></Card><Card><CardHeader><CardTitle>Runtime signals</CardTitle></CardHeader><CardContent className="space-y-4"><Detail label="Database" value={`${performance.data?.databaseMetrics.connectionStatus || "unknown"} · ${performance.data?.databaseMetrics.avgQueryTime || 0}ms probe`} /><Detail label="Process heap" value={`${performance.data?.systemHealth.memoryUsage || 0}%`} /></CardContent></Card></div><Card><CardHeader><CardTitle>Recent request issues</CardTitle></CardHeader><CardContent className="space-y-3">{performance.data?.recentErrors.length ? performance.data.recentErrors.map((item, index) => <div key={`${item.timestamp}:${index}`} className={`rounded-lg border p-4 ${item.expected ? "bg-slate-50" : item.severity === "critical" ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50"}`}><div className="flex flex-wrap items-center gap-2"><Badge className={statusTone(item.severity)}>{item.severity}</Badge>{item.expected && <Badge variant="outline">Expected product response</Badge>}<span className="font-mono text-xs">{item.statusCode} {item.method} {item.endpoint}</span></div><p className="mt-2 text-sm text-slate-700">{item.errorMessage || "No message recorded"}</p><p className="mt-1 text-xs text-slate-500">{dateLabel(item.timestamp)}{item.userId ? ` · Runner ${item.userId}` : ""}</p></div>) : <p className="py-8 text-center text-sm text-slate-500">No request issues recorded in the last 24 hours.</p>}</CardContent></Card></div>;

  const renderCatalog = () => <div className="space-y-6"><div><h2 className="text-2xl font-bold">Catalog and admin tools</h2><p className="text-sm text-slate-600">Focused workspaces for product data and operational investigation.</p></div><div className="grid gap-4 md:grid-cols-3"><ToolCard title="Shoe database" description="Review, enrich and maintain public running shoe records." icon={ShoppingBag} onClick={() => setLocation("/admin/shoes")} /><ToolCard title="Queue dashboard" description="Inspect background jobs, retries and processing state." icon={Layers} onClick={() => setLocation("/admin/queue")} /><ToolCard title="Performance logs" description="Filter real request telemetry by endpoint, method and status." icon={Database} onClick={() => setLocation("/admin/performance-logs")} /></div></div>;

  return <div className="min-h-screen bg-slate-50 pb-24 md:pb-8"><AppHeader /><div className="border-b bg-white"><div className="mx-auto max-w-7xl px-4 py-7 sm:px-6"><div className="flex flex-wrap items-center justify-between gap-4"><div><div className="flex items-center gap-3"><Shield className="h-7 w-7 text-orange-600" /><h1 className="text-3xl font-bold text-slate-950">Admin workspace</h1></div><p className="mt-2 text-sm text-slate-600">Operate growth, lifecycle messaging, runner support and system health.</p></div><Button variant="outline" onClick={refreshAdmin}><RefreshCw className="mr-2 h-4 w-4" />Refresh data</Button></div></div></div><main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[242px_minmax(0,1fr)]"><nav className="flex min-w-0 h-fit gap-1 overflow-x-auto rounded-xl border bg-white p-2 lg:sticky lg:top-4 lg:block">{SECTIONS.map(({ key, label, icon: Icon }) => <button key={key} aria-current={section === key ? "page" : undefined} onClick={() => {
      setSection(key);
      const url = new URL(window.location.href);
      if (key === "conversion" || key==="seo") url.searchParams.set("section",key);
      else url.searchParams.delete("section");
      window.history.replaceState(window.history.state,"",url);
    }} className={`flex w-max shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium lg:w-full ${section === key ? "bg-orange-50 text-orange-800" : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"}`}><Icon className="h-4 w-4" />{label}</button>)}</nav><section className="min-w-0">{section === "overview" && renderOverview()}{section==="seo"&&<SeoGrowth/>}{section === "growth" && renderGrowth()}{section === "conversion" && <><DashboardConversion /><PostRunEngagement /><SearchConversions /></>}{section === "campaigns" && renderCampaigns()}{section === "users" && renderUsers()}{section === "coach" && renderCoach()}{section === "system" && renderSystem()}{section === "catalog" && renderCatalog()}</section></main>
    <Dialog open={Boolean(selectedUser)} onOpenChange={(open) => { if (!open) setSelectedUser(null); }}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>{selectedUser ? ([selectedUser.firstName, selectedUser.lastName].filter(Boolean).join(" ") || `Runner ${selectedUser.id}`) : "Runner"}</DialogTitle><DialogDescription>Account state summary. Credentials, tokens and private activity payloads are never shown here.</DialogDescription></DialogHeader>{selectedUser && <div className="grid gap-4 sm:grid-cols-2"><Detail label="Email" value={selectedUser.email || "No email"} /><Detail label="Subscription" value={selectedUser.subscriptionStatus === "trialing" ? "Trial" : `${selectedUser.subscriptionPlan || "free"} · ${selectedUser.subscriptionStatus || "no status"}`} /><Detail label="Strava" value={selectedUser.stravaConnected ? `Connected · last sync ${dateLabel(selectedUser.lastSyncAt)}` : "Not connected"} /><Detail label="Marketing" value={`${selectedUser.marketingConsentStatus || "unknown"}${selectedUser.marketingOptOut ? " · opted out" : ""}`} /><Detail label="Premium preview" value={selectedUser.premiumPreviewCreatedAt ? `Created ${dateLabel(selectedUser.premiumPreviewCreatedAt)}` : "Not created"} /><Detail label="Coach" value={selectedUser.coachEnabled ? "Enabled" : "Disabled"} /><Detail label="Last seen" value={dateLabel(selectedUser.lastSeenAt)} /><Detail label="Joined" value={dateLabel(selectedUser.createdAt)} /></div>}</DialogContent></Dialog>
    <BulkConfirm open={bulkAction === "welcome"} title="Send founder's welcome" description={`This will send to ${welcome.data?.pending || 0} opted-in runners who have not received it. Unsubscribed and suppressed accounts are excluded.`} phrase="SEND WELCOME" pending={bulkMutation.isPending} onClose={() => setBulkAction(null)} onConfirm={() => bulkMutation.mutate("welcome")} />
    <BulkConfirm open={bulkAction === "product"} title="Send product update" description={`This will send to ${segments.data?.marketingAudience || 0} consented runners. The message includes one-click unsubscribe.`} phrase="SEND UPDATE" pending={bulkMutation.isPending} onClose={() => setBulkAction(null)} onConfirm={() => bulkMutation.mutate("product")} />
    <BulkConfirm open={bulkAction === "launch"} title="Send waitlist launch" description={`This will send to ${launch.data?.count || 0} original waitlist subscribers who have not received the launch message.`} phrase="SEND LAUNCH" pending={bulkMutation.isPending} onClose={() => setBulkAction(null)} onConfirm={() => bulkMutation.mutate("launch")} />
    <BulkConfirm open={bulkAction === "live"} title="Disable dry-run" description="Due lifecycle jobs may be delivered within five minutes after this change if the worker is enabled. Confirm the rollout, holdout and hourly limit first." phrase="GO LIVE" pending={saveSafety.isPending} onClose={() => setBulkAction(null)} onConfirm={() => saveSafety.mutate("GO LIVE")} />
    <BulkConfirm open={bulkAction === "enable_live"} title="Enable live lifecycle delivery" description="The worker is configured for live delivery. Eligible due jobs can send immediately after it is enabled." phrase="ENABLE LIVE" pending={toggleCampaign.isPending} onClose={() => setBulkAction(null)} onConfirm={() => { setBulkAction(null); toggleCampaign.mutate({ enabled: true, confirmation: "ENABLE LIVE" }); }} />
  </div>;
}

function FunnelCard({ growth, detailed = false }: { growth?: GrowthData; detailed?: boolean }) {
  const max = Math.max(1, ...(growth?.stages.map((stage) => stage.count) || [1]));
  return <Card><CardHeader><CardTitle>Premium conversion funnel</CardTitle></CardHeader><CardContent className="space-y-4">{growth?.stages.map((stage) => <div key={stage.key}><div className="mb-1 flex items-center justify-between gap-3"><span className="text-sm font-medium text-slate-700">{stage.label}</span><span className="text-sm"><strong>{stage.count}</strong>{stage.conversionFromPrevious !== null ? ` · ${stage.conversionFromPrevious}% from prior` : ""}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{ width: `${Math.max(stage.count > 0 ? 4 : 0, (stage.count / max) * 100)}%` }} /></div></div>)}{!growth && <p className="text-sm text-slate-500">Loading conversion events...</p>}{detailed && <p className="text-xs text-slate-500">Offer and preview steps are client events. Trial and paid conversion steps are authoritative Stripe events. Counts are distinct runners within the selected period.</p>}</CardContent></Card>;
}
function FilterSelect({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: string[] }) { return <Select value={value} onValueChange={onChange}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{options.map((option) => <SelectItem key={option} value={option}>{option.replace(/_/g, " ")}</SelectItem>)}</SelectContent></Select>; }
function ToolCard({ title, description, icon: Icon, onClick }: { title: string; description: string; icon: typeof Users; onClick: () => void }) { return <button onClick={onClick} className="rounded-xl border bg-white p-5 text-left transition hover:border-orange-300 hover:shadow-sm"><Icon className="h-6 w-6 text-orange-600" /><h3 className="mt-4 font-semibold text-slate-950">{title}</h3><p className="mt-1 text-sm text-slate-600">{description}</p><span className="mt-4 inline-flex items-center text-sm font-medium text-orange-700">Open workspace <ExternalLink className="ml-1 h-3 w-3" /></span></button>; }
function Detail({ label, value }: { label: string; value: string }) { return <div className="rounded-lg border p-3"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 break-words text-sm text-slate-900">{value}</p></div>; }
function MiniStatus({ label, value }: { label: string; value: string }) { return <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="font-semibold">{value}</p></div>; }
function CampaignRow({ name, note, audience, status, action }: { name: string; note: string; audience: string; status: string; action: React.ReactNode }) { return <TableRow><TableCell><strong>{name}</strong><p className="text-xs text-slate-500">{note}</p></TableCell><TableCell>{audience}</TableCell><TableCell><Badge className={statusTone(status.replace(/ /g, "_"))}>{status}</Badge></TableCell><TableCell><div className="flex justify-end gap-2">{action}</div></TableCell></TableRow>; }

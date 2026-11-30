export const publicCoachDashboard = "/dashboard?openChat=new";

export function publicCoachSource(value?: string | null) {
  return value === "ai_running_coach_landing" || value === "race_predictor_result" ? value : undefined;
}

export function publicCoachHref(isAuthenticated: boolean, source?: string) {
  const approvedSource = publicCoachSource(source);
  const dashboard = approvedSource ? `${publicCoachDashboard}&source=${approvedSource}` : publicCoachDashboard;
  return isAuthenticated ? dashboard : "/auth?redirect=" + encodeURIComponent(dashboard);
}

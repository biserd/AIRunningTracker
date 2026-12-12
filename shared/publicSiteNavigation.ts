export type Destination = { label: string; href: string };
export type MenuItem = Destination & { children?: Destination[] };

export const publicSiteNavigation: readonly MenuItem[] = [
  {label: "AI Coach", href: "/ai-running-coach"},
  {label: "Tools", href: "/tools", children: [
    {label: "All free tools", href: "/tools"},
    {label: "Running pace calculator", href: "/running-pace-calculator"},
    {label: "Race time predictor", href: "/tools/race-predictor"},
    {label: "Marathon fueling", href: "/tools/marathon-fueling"},
    {label: "Sample run analysis", href: "/sample-run-analysis"},
    {label: "Weekly & monthly recap", href: "/training-recap"},
    {label: "Year in Review", href: "/running-year-in-review"},
  ]},
  {label: "Compare", href: "/compare", children: [
    {label: "Compare running apps", href: "/compare"},
    {label: "Compare running shoes", href: "/tools/shoes/compare"},
    {label: "Find your next shoes", href: "/tools/shoe-finder"},
    {label: "Browse shoe models", href: "/tools/shoes"},
  ]},
  {label: "Connections", href: "/integrations", children: [
    {label: "All connections", href: "/integrations"},
    {label: "Garmin Connect", href: "/garmin"},
    {label: "Strava", href: "/strava"},
    {label: "WhatsApp coach", href: "/proactive-running-coach"},
  ]},
  {label: "iOS App", href: "/ios-app"},
  {label: "Pricing", href: "/pricing"},
  {label: "Blog", href: "/blog", children: [
    {label: "All articles", href: "/blog"},
    {label: "AI coaching guide", href: "/ai-running-coaching-guide"},
    {label: "Product features", href: "/features"},
  ]},
];

export function currentSection(path: string) {
  if (/^\/tools\/(shoes|shoe-compare|shoe-finder|rotation-planner)(\/|$)/.test(path)) return "/compare";
  if (/^\/(?:5k-|10k-|half-marathon-|marathon-|running-pace-)/.test(path)) return "/tools";
  return publicSiteNavigation.find(item => (item.children ?? [item]).some(
    ({href}) => path === href || path.startsWith(href + "/")
  ))?.href;
}

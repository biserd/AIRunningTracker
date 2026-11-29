import { strideReplay, strideReplayLink } from "./strideReplay";

export const footerRunningResources = [
  {
    ...strideReplayLink,
    label: `${strideReplay.title}: Running Gait Analysis`,
    testId: "link-footer-stridereplay",
  },
  {
    href: "https://running.services/",
    target: strideReplayLink.target,
    rel: strideReplayLink.rel,
    label: "running.services: U.S. Race Finder",
    testId: "link-footer-running-services",
  },
] as const;

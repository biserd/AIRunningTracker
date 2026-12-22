import { createContext } from "react";
import type { RunnerGuide } from "@shared/runnerGuides";

// Only a selected public article, link cards, and the current page title cross the wire.
export interface PublicEdition {
  prices?: {month:number;year:number};
  guide?: RunnerGuide;
  links?: Pick<RunnerGuide, "slug"|"title"|"description"|"published">[];
  title?: string;
}
export const EditorialContext = createContext<PublicEdition>({});

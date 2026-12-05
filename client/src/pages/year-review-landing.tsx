import { Helmet } from "react-helmet";
import { useAuth } from "@/hooks/useAuth";
import { yearInReviewPagePath } from "@shared/yearInReview";
import { YearReviewLandingContent, yearReviewLandingCss, yearReviewLandingMeta } from "@shared/yearReviewLandingView";

export default function YearReviewLandingPage() {
  const { isAuthenticated } = useAuth();
  return <>
    <Helmet>
      <title>{yearReviewLandingMeta.title}</title>
      <meta name="description" content={yearReviewLandingMeta.description} />
      <link rel="canonical" href={yearReviewLandingMeta.canonical} />
      <link rel="stylesheet" href={yearReviewLandingCss} />
    </Helmet>
    <YearReviewLandingContent signInHref={isAuthenticated ? yearInReviewPagePath : undefined} />
  </>;
}

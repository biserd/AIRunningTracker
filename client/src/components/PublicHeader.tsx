import { useLocation } from "wouter";
import { useAuth } from "@/hooks/useAuth";
import { PublicNavigation } from "@shared/publicSiteNavigationView";

export default function PublicHeader() {
  const {isAuthenticated} = useAuth();
  const [path] = useLocation();
  return <PublicNavigation path={path} signedIn={isAuthenticated}/>;
}

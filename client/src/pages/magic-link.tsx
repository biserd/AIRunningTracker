import { useEffect, useRef, useState } from "react";
import { useLocation, Link } from "wouter";
import { Helmet } from "react-helmet";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Activity, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { notifyExtensionAuth } from "@/lib/extensionBridge";
import { sanitizeReturnTo } from "@shared/upgradeIntent";

type Status = "verifying" | "ok" | "error" | "expired";

export default function MagicLinkPage() {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<Status>("verifying");
  const verificationStarted = useRef(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [credentials] = useState(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const params = fragment.has('token') ? fragment : query;
    return { token: params.get('token'), redirect: sanitizeReturnTo(params.get('redirect')) || '/dashboard' };
  });

  useEffect(() => {
    // Remove credentials from browser history before any navigation or third-party requests.
    window.history.replaceState(window.history.state, '', window.location.pathname);
    if (!credentials.token) {
      setStatus("error");
      setErrorMsg("This link is missing its sign-in token.");
      return;
    }
    // React StrictMode can replay effects. Never redeem a one-time link twice.
    if (verificationStarted.current) return;
    verificationStarted.current = true;
    const signIn = async () => {
      try {
        const res = await fetch("/api/auth/magic-link/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: credentials.token }),
        });
        const body = await res.json().catch(() => ({}));

        if (!res.ok) {
          if (body?.code === "EXPIRED_TOKEN") {
            setStatus("expired");
          } else {
            setStatus("error");
            setErrorMsg(body?.message || "This sign-in link is no longer valid.");
          }
          return;
        }

        // Same shape as /api/auth/login: { user, token }
        if (typeof body.token !== 'string' || !body.token) {
          throw new Error('Missing session token');
        }
        localStorage.setItem("auth_token", body.token);
        if (credentials.redirect.startsWith('/checkout/complete') && typeof body.checkoutClaimProof === 'string') {
          sessionStorage.setItem('checkout_claim_proof', body.checkoutClaimProof);
        }
        notifyExtensionAuth(body.token, body.user || {});
        setStatus("ok");

        if (credentials.token?.startsWith("email_link_")) {
          // A fresh route fetches the newly verified account even in this tab.
          window.location.replace(credentials.redirect);
          return;
        }
        setLocation(credentials.redirect, { replace: true });
      } catch {
          setStatus("error");
          setErrorMsg("Couldn't reach the server. Please try again.");
      }
    };
    void signIn();
  }, [credentials, setLocation]);

  return (
    <>
      <Helmet>
        <title>Signing you in: RunAnalytics</title>
        <meta name="robots" content="noindex" />
        <meta name="referrer" content="no-referrer" />
      </Helmet>

      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="flex items-center justify-center space-x-3 mb-4">
              <div className="w-10 h-10 bg-strava-orange rounded-lg flex items-center justify-center">
                <Activity className="text-white" size={24} />
              </div>
              <h1 className="text-3xl font-bold text-charcoal">RunAnalytics</h1>
            </div>
          </div>

          <Card>
            <CardHeader className="text-center">
              {status === "verifying" && (
                <>
                  <div className="mx-auto mb-3 w-14 h-14 rounded-full bg-blue-50 flex items-center justify-center">
                    <Loader2 className="w-7 h-7 text-blue-500 animate-spin" />
                  </div>
                  <CardTitle>Signing you in…</CardTitle>
                  <CardDescription>One moment while we verify your sign-in link.</CardDescription>
                </>
              )}
              {status === "ok" && (
                <>
                  <div className="mx-auto mb-3 w-14 h-14 rounded-full bg-green-50 flex items-center justify-center">
                    <CheckCircle2 className="w-7 h-7 text-green-600" />
                  </div>
                  <CardTitle>You're in!</CardTitle>
                  <CardDescription>Taking you to your dashboard…</CardDescription>
                </>
              )}
              {status === "expired" && (
                <>
                  <div className="mx-auto mb-3 w-14 h-14 rounded-full bg-amber-50 flex items-center justify-center">
                    <AlertCircle className="w-7 h-7 text-amber-500" />
                  </div>
                  <CardTitle>This link has expired</CardTitle>
                  <CardDescription>
                    This link has expired. Request a fresh link to sign in securely.
                  </CardDescription>
                </>
              )}
              {status === "error" && (
                <>
                  <div className="mx-auto mb-3 w-14 h-14 rounded-full bg-red-50 flex items-center justify-center">
                    <AlertCircle className="w-7 h-7 text-red-500" />
                  </div>
                  <CardTitle>Link no longer valid</CardTitle>
                  <CardDescription>{errorMsg}</CardDescription>
                </>
              )}
            </CardHeader>

            {(status === "expired" || status === "error") && (
              <CardContent className="space-y-3">
                <Link href={"/auth?redirect="+encodeURIComponent(credentials.redirect)}>
                  <Button className="w-full bg-strava-orange hover:bg-strava-orange/90">
                    Sign in
                  </Button>
                </Link>
                {status === "error" && (
                  <Link href={"/auth?redirect="+encodeURIComponent(credentials.redirect)}>
                    <Button variant="outline" className="w-full">
                      Request a new sign-in link
                    </Button>
                  </Link>
                )}
                <Link href="/">
                  <Button variant="ghost" className="w-full">
                    Back to home
                  </Button>
                </Link>
              </CardContent>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

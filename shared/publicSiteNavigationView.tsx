import { authFor, tasks } from "./acquisition";
import { LanguagePicker } from "./LanguagePicker";
import React, { useEffect, useRef } from "react";
import { Activity, ChevronDown, Menu, X } from "lucide-react";
import { currentSection, publicSiteNavigation, type Destination } from "./publicSiteNavigation";

// Static, scoped critical CSS. Standalone documents need no client bundle,
// and comparison pages keep their single, route-specific stylesheet request.
const navigationCSS = `
/* Shared by React, the static iOS landing and the public recap. */
.ra-header {
  position:sticky; top:0; z-index:50; color:#182438; background:#fff;
  border-bottom:1px solid #dce3eb; font:500 15px/1.4 Inter,system-ui,sans-serif;
}
.ra-header * { box-sizing:border-box }
.ra-header .ra-bar {
  display:flex; align-items:center; gap:10px; margin:auto;
  max-width:1280px; min-height:72px; padding:8px 24px;
}
.ra-header .ra-bar :is(a,summary) {
  display:flex; align-items:center; gap:6px; color:inherit; text-decoration:none;
  min-height:44px; border-radius:8px; cursor:pointer; list-style:none;
}
.ra-header summary::-webkit-details-marker { display:none }
.ra-header .ra-bar :focus-visible {outline:3px solid #036c81; outline-offset:2px}
.ra-header .ra-bar a.ra-brand {font-size:23px; letter-spacing:-.045em; font-weight:750; gap:10px}
.ra-brand span {display:grid;place-items:center;background:#c43b03;border-radius:10px;width:38px;height:38px;color:white}
.ra-header .ra-bar a.ra-sign {background:#b93600;color:white;font-weight:650;padding:0 18px;white-space:nowrap}
.ra-header .ra-bar a.ra-sign:hover {background:#972e03}
.ra-header .ra-desktop {display:flex;align-items:center;justify-content:center;gap:6px;flex:1}
.ra-header nav :is(a,summary) {padding:9px 12px}
.ra-header .ra-bar nav :is(a,summary):is(:hover,[aria-current],[data-active]),
.ra-header .ra-bar nav details[open]>summary {background:#fff3e8;color:#9b3004}
.ra-header nav details[open]>summary svg {transform:rotate(180deg)}
.ra-header .ra-desktop details {position:relative}
.ra-header .ra-sub,.ra-header .ra-mobile>nav {
  position:absolute; padding:8px; background:#fff; border:1px solid #dce3eb;
  box-shadow:0 12px 30px #14294418; border-radius:14px;
  top:calc(100% + 6px); max-height:calc(100dvh - 132px); overflow:auto;
}
.ra-desktop .ra-sub {left:0;width:254px}
.ra-desktop details:last-child .ra-sub {left:auto;right:0}
.ra-header .ra-mobile {display:none}
@media (max-width:1240px) {
 .ra-header .ra-desktop {display:none}
 .ra-header .ra-mobile {display:block}
 .ra-header .ra-bar {padding:8px 16px;min-height:64px;gap:6px}
 .ra-header .ra-bar a.ra-sign {margin-left:auto;padding:0 13px}
 .ra-header .ra-mobile>summary {width:44px;justify-content:center}
 .ra-header .ra-mobile[open]>summary svg:first-child,
 .ra-header .ra-mobile:not([open])>summary svg:last-child {display:none}
 .ra-header .ra-mobile>nav {left:8px;right:8px;top:100%;max-width:440px;margin-left:auto}
 .ra-header .ra-mobile .ra-sub {position:static;border:0;box-shadow:none;padding:0 0 0 14px;max-height:none}
 .ra-header .ra-mobile nav summary {justify-content:space-between}
}
@media(max-width:430px){
 .ra-header .ra-bar a.ra-brand {font-size:19px;gap:7px}
 .ra-header .ra-brand span {width:32px;height:32px}
 .ra-header .ra-bar {padding-inline:10px;gap:3px}
 .ra-header .ra-bar a.ra-sign {font-size:14px;padding:0 9px}
}
@media(max-width:540px){.ra-header .ra-bar a.ra-sign {white-space:normal;text-align:center}}
@media(max-width:380px){.ra-header .ra-bar a.ra-brand {font-size:0;gap:0}}
@media(min-width:381px) and (max-width:540px){.ra-header .ra-bar a.ra-brand {font-size:16px;gap:6px}}
html:not([lang=en]) .ra-header .ra-desktop{flex-wrap:wrap}
html:not([lang=en]) .ra-header .ra-sub{overflow-wrap:anywhere}
@media print {.ra-header,.ra-app-links{display:none}}

.ios-site .ra-app-links {display:flex;justify-content:center;flex-wrap:wrap;gap:0 20px;padding-inline:10px;border-bottom:1px solid #e4e8ed;background:#f8fafb}
.ios-site .ra-app-links a {display:flex;align-items:center;min-height:44px;gap:3px;font-size:14px;font-weight:600;color:#354256}
.ios-site .ra-app-links a:hover,.ios-site .ra-app-links a:last-child {color:#aa3100;text-decoration:underline}
@media(max-width:600px){.ios-site .ra-app-links{flex-wrap:nowrap;justify-content:flex-start;overflow:auto;white-space:nowrap}}
@media print {.ios-site .ra-app-links{display:none}}
`;

// Native disclosure and real links work before hydration, including the standalone
// iOS and annual recap documents that have no JavaScript runtime.
export function PublicNavigation({ path, origin = "", signedIn = false, signIn }: {
  path: string; origin?: string; signedIn?: boolean; signIn?: string;
}) {
  const current = path.split(/[?#]/)[0];
  const signInDestination = signIn ?? authFor(Object.hasOwn(tasks,current) ? current as keyof typeof tasks : "/dashboard");
  const root = useRef<HTMLElement>(null);
  const section = currentSection(path);
  useEffect(() => {
    const open = () => Array.from(root.current?.querySelectorAll<HTMLDetailsElement>("details[open]") ?? []);
    function outside(event: Event) {
      for (const item of open()) if (!item.contains(event.target as Node)) item.open = false;
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const item = open().at(-1);
      if (!item) return;
      item.open = false;
      item.querySelector("summary")?.focus();
    }
    document.addEventListener("focusin", outside);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("focusin", outside);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  function link({ href, label }: Destination) {
    return <a key={href} href={origin+href} aria-current={path === href ? "page" : undefined}>{label}</a>;
  }
  function items(group: string) {
    return publicSiteNavigation.map(item => !item.children ? link(item) :
      <details key={item.href} {...{name:group}}>
        <summary data-active={section===item.href || undefined}>{item.label}<ChevronDown size={15} aria-hidden="true"/></summary>
        <div className="ra-sub">{item.children.map(link)}</div>
      </details>);
  }
  return <>
    <style data-public-navigation="" dangerouslySetInnerHTML={{__html:navigationCSS}} />
    <header className="ra-header" ref={root}>
      <div className="ra-bar">
        <a className="ra-brand" href={origin+"/"} aria-label="RunAnalytics home"><span><Activity size={21} aria-hidden="true"/></span>RunAnalytics</a>
        <nav className="ra-desktop" aria-label="Main navigation">{items("ra-primary")}</nav>
        <LanguagePicker/>
        <a className="ra-sign" href={signedIn ? origin+"/dashboard" : signInDestination}>
          {signedIn ? "Dashboard" : "Sign in"}
        </a>
        <details className="ra-mobile">
          <summary aria-label="Menu"><Menu size={23} aria-hidden="true"/><X size={23} aria-hidden="true"/></summary>
          <nav aria-label="Mobile navigation">{items("ra-small")}</nav>
        </details>
      </div>
    </header>
  </>;
}

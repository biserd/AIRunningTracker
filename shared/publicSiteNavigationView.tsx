import React, { useEffect, useRef } from "react";
import { Activity, ChevronDown, Menu, X } from "lucide-react";
import { currentSection, publicSiteNavigation, type Destination } from "./publicSiteNavigation";

// Native disclosure and real links work before hydration, including the standalone
// iOS and annual recap documents that have no JavaScript runtime.
export function PublicNavigation({ path, origin = "", signedIn = false, signIn = "/auth" }: {
  path: string; origin?: string; signedIn?: boolean; signIn?: string;
}) {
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
    <link rel="stylesheet" href="/site-navigation-v1.css"/>
    <header className="ra-header" ref={root}>
      <div className="ra-bar">
        <a className="ra-brand" href={origin+"/"} aria-label="RunAnalytics home"><span><Activity size={21} aria-hidden="true"/></span>RunAnalytics</a>
        <nav className="ra-desktop" aria-label="Main navigation">{items("ra-primary")}</nav>
        <a className="ra-sign" href={signedIn ? origin+"/dashboard" : signIn}>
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

"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { supabase } from "../src/lib/supabase";

const links = [
  { href: "/", label: "Home" },
  { href: "/discover", label: "Discover" },
  { href: "/platform", label: "Platform" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/for-resellers", label: "For resellers" },
];

function Brand({ footer = false }: { footer?: boolean }) {
  return (
    <a className={`brand ${footer ? "footer-brand" : ""}`} href="/" aria-label="MercaLoop home">
      <span className="brand-mark">M</span>
      <span className="brand-name">erca<span>Loop</span></span>
    </a>
  );
}

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function PublicSiteShell({
  children,
  active,
  marketplace = false,
}: {
  children: ReactNode;
  active: string;
  marketplace?: boolean;
}) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) {
        setIsAuthenticated(Boolean(session));
        setAuthLoading(false);
      }
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (mounted) {
        setIsAuthenticated(!error && Boolean(data.session));
        setAuthLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handlePublicSignOut() {
    setSigningOut(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
      setSigningOut(false);
      console.error("Unable to sign out:", error.message);
      return;
    }

    window.location.assign("/");
  }

  return (
    <main className={`ml-home ml-public-page${marketplace ? " ml-market-home" : ""}`} id="top">
      <header className="ml-unified-header">
        <div className="ml-unified-header-top">
          <Brand />

          <form className="ml-unified-search" action="/discover" method="get">
            <input
              type="search"
              name="q"
              placeholder="Search products and categories..."
              aria-label="Search marketplace"
            />
            <button type="submit" aria-label="Search">
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.8" />
                <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>
          </form>

          <div className="ml-unified-account">
            {authLoading ? (
              <span style={{ fontSize: "13px", opacity: 0.7 }}>
                Checking account...
              </span>
            ) : isAuthenticated ? (
              <>
                <a href="/dashboard">Dashboard</a>
                <button
                  type="button"
                  onClick={handlePublicSignOut}
                  disabled={signingOut}
                  style={{
                    border: "1px solid currentColor",
                    borderRadius: "5px",
                    padding: "10px 16px",
                    background: "transparent",
                    color: "inherit",
                    font: "inherit",
                    fontWeight: 700,
                    cursor: signingOut ? "wait" : "pointer",
                    opacity: signingOut ? 0.6 : 1,
                  }}
                >
                  {signingOut ? "Signing out..." : "Log out"}
                </button>
              </>
            ) : (
              <>
                <a href="/login">Sign in</a>
                <a className="ml-unified-join" href="/register">
                  Join MercaLoop
                </a>
              </>
            )}
          </div>
        </div>

        <nav className="ml-unified-nav" aria-label="Main navigation">
          {links.map((link) => (
            <a
              href={link.href}
              key={link.href}
              className={active === link.href || (link.href === "/" && active === "") ? "active" : ""}
              aria-current={active === link.href || (link.href === "/" && active === "") ? "page" : undefined}
            >
              {link.label}
            </a>
          ))}
        </nav>
      </header>

      {children}

      <footer className="ml-footer">
        <div className="ml-section-container">
          <div className="ml-footer-main">
            <div className="ml-footer-brand">
              <Brand footer />
              <p>Connecting shopping with opportunity. A marketplace for discovering products and building businesses.</p>
            </div>
            <div className="ml-footer-column">
              <h3>Explore</h3>
              <a href="/discover">Categories</a>
              <a href="/discover">Marketplace</a>
              <a href="/platform">About MercaLoop</a>
            </div>
            <div className="ml-footer-column">
              <h3>Get started</h3>
              <a href="/register">Create account</a>
              <a href="/login">Log in</a>
              <a href="/for-resellers">Become a reseller</a>
            </div>
            <div className="ml-footer-column">
              <h3>Information</h3>
              <a href="mailto:support@mercaloop.com">Contact support</a>
              <a href="/how-it-works">How it works</a>
              <a href="#top">Back to top</a>
            </div>
          </div>
          <div className="ml-footer-bottom">
            <span>Copyright 2026 MercaLoop. All rights reserved.</span>
            <span>DISCOVER MORE. SELL SMARTER. GO FURTHER.</span>
          </div>
        </div>
      </footer>
    </main>
  );
}

import type { Metadata } from "next";
import PublicSiteShell from "@/components/public-site-shell";

export const metadata: Metadata = {
  title: "How It Works",
  description: "Understand the MercaLoop customer, reseller and local fulfilment journeys.",
};

export default function HowItWorksPage() {
  return (
    <PublicSiteShell active="/how-it-works">
      <section className="ml-info-hero">
        <div className="ml-info-hero-inner">
          <span className="ml-info-kicker">A CLEARER WAY FORWARD</span>
          <h1>Simple steps. <span>Connected commerce.</span></h1>
          <p>MercaLoop connects product discovery, reseller purchasing and local fulfilment through a coordinated marketplace model.</p>
          <div className="ml-info-actions">
            <a className="ml-button ml-button-lime" href="/register">Get started</a>
            <a className="ml-button ml-button-dark" href="/for-resellers">Reseller information</a>
          </div>
        </div>
      </section>
      <section className="ml-info-section">
        <div className="ml-info-container">
          <div className="ml-info-heading">
            <span>THE CUSTOMER JOURNEY</span>
            <h2>From discovery to delivery.</h2>
            <p>A straightforward journey for people shopping through the marketplace.</p>
          </div>
          <div className="ml-info-grid">
            <article className="ml-info-card"><span className="ml-info-card-number">01</span><h3>Create an account</h3><p>Register and access the customer marketplace experience.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">02</span><h3>Discover products</h3><p>Explore available catalogue products and the options offered for your destination market.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">03</span><h3>Place an order</h3><p>Follow the available purchasing process and order updates in your account.</p></article>
          </div>
        </div>
      </section>
      <section className="ml-info-section alt">
        <div className="ml-info-container">
          <div className="ml-info-heading">
            <span>THE RESELLER JOURNEY</span>
            <h2>Build your own selling business.</h2>
            <p>Resellers use MercaLoop's wholesale marketplace and shop tools to create a selling presence.</p>
          </div>
          <div className="ml-info-grid">
            <article className="ml-info-card"><span className="ml-info-card-number">01</span><h3>Become a reseller</h3><p>Register and complete the reseller application and approval process.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">02</span><h3>Purchase entitlement</h3><p>Use your available wallet balance to purchase eligible wholesale inventory entitlements.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">03</span><h3>Build your shop</h3><p>Set your retail prices and manage your own branded shop experience.</p></article>
          </div>
        </div>
      </section>
      <section className="ml-info-section">
        <div className="ml-info-container">
          <div className="ml-info-banner">
            <div><h2>Ready to explore MercaLoop?</h2><p>Start with an account and discover the experience.</p></div>
            <a className="ml-button ml-button-lime" href="/register">Create account</a>
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}

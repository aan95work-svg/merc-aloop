import type { Metadata } from "next";
import PublicSiteShell from "@/components/public-site-shell";

export const metadata: Metadata = {
  title: "For Resellers",
  description: "Learn how to build a branded reseller shop with MercaLoop.",
};

export default function ForResellersPage() {
  return (
    <PublicSiteShell active="/for-resellers">
      <section className="ml-info-hero">
        <div className="ml-info-hero-inner">
          <span className="ml-info-kicker">YOUR BUSINESS. YOUR SHOP.</span>
          <h1>Turn product access into <span>opportunity.</span></h1>
          <p>MercaLoop gives approved resellers access to a wholesale marketplace, wallet tools and the ability to build a branded online shop.</p>
          <div className="ml-info-actions">
            <a className="ml-button ml-button-lime" href="/register">Apply to become a reseller</a>
            <a className="ml-button ml-button-dark" href="/how-it-works">How it works</a>
          </div>
        </div>
      </section>
      <section className="ml-info-section">
        <div className="ml-info-container">
          <div className="ml-info-heading">
            <span>THE RESELLER MODEL</span>
            <h2>Everything starts with a clear foundation.</h2>
            <p>Build your shop around products available through the MercaLoop wholesale catalogue.</p>
          </div>
          <div className="ml-info-grid">
            <article className="ml-info-card"><span className="ml-info-card-number">01</span><h3>Wholesale access</h3><p>Approved resellers can purchase inventory entitlements at the wholesale prices available to their destination market.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">02</span><h3>Your branded shop</h3><p>Create your own shop identity and present eligible products to your customers.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">03</span><h3>Your retail pricing</h3><p>Set retail prices for your shop and manage your selling strategy. Your actual costs and selling results determine your margin.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">04</span><h3>Wallet management</h3><p>Use the platform wallet to manage eligible deposits, available funds and wholesale purchases.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">05</span><h3>Local fulfilment</h3><p>Orders can be fulfilled with the help of local partner stores in the destination market.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">06</span><h3>Business control</h3><p>Manage your shop and reseller activity through your MercaLoop account.</p></article>
          </div>
          <p className="ml-info-note">Reseller features are subject to account approval, product availability, destination-market rules and platform terms. Earnings are not guaranteed.</p>
        </div>
      </section>
      <section className="ml-info-section alt">
        <div className="ml-info-container">
          <div className="ml-info-banner">
            <div><h2>Start building your reseller journey.</h2><p>Create your account and follow the reseller application process.</p></div>
            <a className="ml-button ml-button-lime" href="/register">Get started</a>
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}

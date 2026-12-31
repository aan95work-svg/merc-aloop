import type { Metadata } from "next";
import PublicSiteShell from "@/components/public-site-shell";

export const metadata: Metadata = {
  title: "The Platform",
  description: "Discover how the MercaLoop global marketplace connects customers, resellers and local fulfilment partners.",
};

export default function PlatformPage() {
  return (
    <PublicSiteShell active="/platform">
      <section className="ml-info-hero">
        <div className="ml-info-hero-inner">
          <span className="ml-info-kicker">THE MERCALOOP PLATFORM</span>
          <h1>A marketplace built around <span>opportunity.</span></h1>
          <p>MercaLoop brings product discovery, wholesale access and reseller opportunities together in one connected marketplace.</p>
          <div className="ml-info-actions">
            <a className="ml-button ml-button-lime" href="/register">Get started</a>
            <a className="ml-button ml-button-dark" href="/how-it-works">See how it works</a>
          </div>
        </div>
      </section>
      <section className="ml-info-section">
        <div className="ml-info-container">
          <div className="ml-info-heading">
            <span>ONE CONNECTED MARKETPLACE</span>
            <h2>Three parts. One connected experience.</h2>
            <p>Our model is designed to connect the people who discover products with the people who sell and fulfil them.</p>
          </div>
          <div className="ml-info-grid">
            <article className="ml-info-card"><span className="ml-info-card-number">01</span><h3>Product marketplace</h3><p>Explore a central catalogue of products and discover opportunities across categories and destination markets.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">02</span><h3>Reseller opportunity</h3><p>Eligible resellers can purchase wholesale inventory entitlements and build their own branded online shops.</p></article>
            <article className="ml-info-card"><span className="ml-info-card-number">03</span><h3>Local fulfilment</h3><p>Local partner stores can help fulfil orders in the destination market, bringing products closer to customers.</p></article>
          </div>
        </div>
      </section>
      <section className="ml-info-section alt">
        <div className="ml-info-container">
          <div className="ml-info-banner">
            <div><h2>Discover a smarter way to participate in commerce.</h2><p>Explore the marketplace and learn how MercaLoop works.</p></div>
            <a className="ml-button ml-button-lime" href="/discover">Explore marketplace</a>
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}

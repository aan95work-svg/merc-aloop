"use client";

import { useEffect, useState } from "react";
import PublicSiteShell from "@/components/public-site-shell";

type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
};

type Product = {
  id: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  description: string | null;
  category: { id: string; name: string; slug: string };
  brand: { name: string | null; logoUrl: string | null } | null;
  images: { imageUrl: string; altText: string | null }[];
  variants: { id: string; name: string; attributes: Record<string, unknown> }[];
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const categories = [
  { name: "Electronics", detail: "Devices and everyday technology", style: "electronics", terms: ["electronics", "electronic", "technology", "mobile", "computer"] },
  { name: "Watches", detail: "Timepieces and personal style", style: "watches", terms: ["watch", "watches", "timepiece"] },
  { name: "Fashion", detail: "Discover styles and essentials", style: "fashion", terms: ["fashion", "clothing", "apparel"] },
  { name: "Home & living", detail: "Useful pieces for your space", style: "home", terms: ["home", "living", "household", "decor"] },
  { name: "Beauty", detail: "Beauty, grooming and care", style: "beauty", terms: ["beauty", "grooming", "cosmetic"] },
  { name: "Accessories", detail: "The finishing touches", style: "accessories", terms: ["accessories", "accessory", "bags"] },
];

function Arrow() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function productImage(product: Product) {
  return product.images?.find((image) => image.imageUrl)?.imageUrl || "";
}

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogueCategories, setCatalogueCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadCatalogue() {
      try {
        const response = await fetch(`${API_URL}/public/catalogue`, {
          signal: controller.signal,
          cache: "no-store",
        });

        if (!response.ok) throw new Error("Catalogue unavailable");

        const data = await response.json();
        if (!controller.signal.aborted) {
          setProducts(Array.isArray(data.products) ? data.products : []);
          setCatalogueCategories(Array.isArray(data.categories) ? data.categories : []);
        }
      } catch (error) {
        if (error instanceof Error && error.name !== "AbortError") {
          console.error("Homepage catalogue could not be loaded:", error);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadCatalogue();
    return () => controller.abort();
  }, []);

  const featuredProducts = products
    .filter((product) => productImage(product))
    .slice(0, 4);

  function categoryImage(item: (typeof categories)[number]) {
    const matchingCategory = catalogueCategories.find((category) => {
      const name = category.name.toLowerCase();
      const slug = category.slug.toLowerCase();
      return item.terms.some((term) => name.includes(term) || slug.includes(term));
    });

    if (matchingCategory?.imageUrl) return matchingCategory.imageUrl;

    const matchingProduct = products.find((product) => {
      const name = product.category.name.toLowerCase();
      const slug = product.category.slug.toLowerCase();
      return item.terms.some((term) => name.includes(term) || slug.includes(term)) && productImage(product);
    });

    if (matchingProduct) return productImage(matchingProduct);

    const fallbackImages: Record<string, string> = {
      electronics: "/images/categories/01-electronics.jpg",
      watches: "/images/categories/02-watches.jpg",
      fashion: "/images/categories/03-fashion.jpg",
      home: "/images/categories/04-home-living.jpg",
      beauty: "/images/categories/05-beauty.jpg",
      accessories: "/images/categories/06-accessories.jpg",
    };

    return fallbackImages[item.style] || "";
  }

  return (
    <PublicSiteShell active="" marketplace>
      <section className="ml-market-hero ml-market-hero-image-only" aria-label="MercaLoop marketplace">
  <img
    className="ml-market-hero-banner-image"
    src="/images/merc-aloop-hero.png"
    alt="MercaLoop marketplace featuring laptops, smartphones, monitors and shopping products"
    fetchPriority="high"
  />
</section>

      <section className="ml-market-categories-section" id="shop-categories">
        <div className="ml-market-container">
          <div className="ml-market-section-heading">
            <div>
              <span className="ml-market-eyebrow">A WORLD TO EXPLORE</span>
              <h2>Shop by <em>category.</em></h2>
            </div>
            <a href="/discover" className="ml-market-text-link">Explore all categories <Arrow /></a>
          </div>
          <div className="ml-market-category-grid">
            {categories.map((category) => {
              const image = categoryImage(category);
              return (
                <a className={`ml-market-category ${category.style} ${image ? "has-photo" : ""}`} href="/discover" key={category.name}>
                  {image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="ml-market-category-photo" src={image} alt="" />
                  )}
                  <span className="ml-market-category-arrow"><Arrow /></span>
                  <strong>{category.name}</strong>
                  <small>{category.detail}</small>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      <section className="ml-home-products-section">
        <div className="ml-market-container">
          <div className="ml-market-section-heading">
            <div>
              <span className="ml-market-eyebrow">PUBLISHED CATALOGUE PRODUCTS</span>
              <h2>Discover what's <em>available.</em></h2>
            </div>
            <a href="/discover" className="ml-market-text-link">View full catalogue</a>
          </div>

          {loading ? (
            <div className="ml-home-products-message">Loading catalogue products...</div>
          ) : featuredProducts.length > 0 ? (
            <div className="ml-home-products-grid">
              {featuredProducts.map((product) => (
                <article className="ml-home-product-card" key={product.id}>
                  <a className="ml-home-product-image" href={`/products/${encodeURIComponent(product.slug)}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={productImage(product)} alt={product.images[0]?.altText || product.name} loading="lazy" />
                    <span>{product.category.name}</span>
                  </a>
                  <div className="ml-home-product-info">
                    {product.brand?.name && <small>{product.brand.name}</small>}
                    <h3>{product.name}</h3>
                    <p>{product.shortDescription || product.description || "Discover this product in the MercaLoop catalogue."}</p>
                    <a href={`/products/${encodeURIComponent(product.slug)}`}>Explore product <Arrow /></a>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="ml-home-products-message">
              No catalogue products with approved images are available yet.
              <a href="/discover"> Browse the catalogue <Arrow /></a>
            </div>
          )}
        </div>
      </section>

      <section className="ml-market-feature-section">
        <div className="ml-market-container">
          <div className="ml-market-feature">
            <div className="ml-market-feature-copy">
              <span className="ml-market-eyebrow">MORE THAN A SHOPPING DESTINATION</span>
              <h2>A marketplace<br />built for <em>ambition.</em></h2>
              <p>MercaLoop connects a central wholesale catalogue, resellers and local fulfilment partners. Discover products, explore destination-market pricing and build your business with a connected platform.</p>
              <a className="ml-market-primary" href="/platform">Discover how it works <Arrow /></a>
            </div>
            <div className="ml-market-feature-art">
              <div className="ml-feature-orbit orbit-a" />
              <div className="ml-feature-orbit orbit-b" />
              <div className="ml-feature-card feature-top"><span>01</span><b>Central catalogue</b><small>Products & variants</small></div>
              <div className="ml-feature-card feature-right"><span>02</span><b>Reseller network</b><small>Build your business</small></div>
              <div className="ml-feature-card feature-bottom"><span>03</span><b>Local partners</b><small>Destination fulfilment</small></div>
              <div className="ml-feature-hub">M</div>
            </div>
          </div>
        </div>
      </section>

      <section className="ml-market-reseller-section">
        <div className="ml-market-container ml-market-reseller-inner">
          <div className="ml-market-reseller-art">
            <div className="ml-reseller-ring" />
            <div className="ml-reseller-monogram">M</div>
            <span className="ml-reseller-label label-a">DISCOVER</span>
            <span className="ml-reseller-label label-b">PURCHASE</span>
            <span className="ml-reseller-label label-c">GROW</span>
          </div>
          <div className="ml-market-reseller-copy">
            <span className="ml-market-eyebrow">BUILT FOR RESELLERS</span>
            <h2>Turn product discovery into <em>business opportunity.</em></h2>
            <p>Access the central catalogue, review the wholesale prices available for your destination market, and use your prepaid wallet to purchase product entitlements. Coordinate customer fulfilment with local partners.</p>
            <a className="ml-market-primary" href="/for-resellers">Discover reseller opportunities <Arrow /></a>
          </div>
        </div>
      </section>

      <section className="ml-market-bottom-cta">
        <div className="ml-market-container">
          <span className="ml-market-eyebrow">YOUR NEXT MOVE STARTS HERE</span>
          <h2>Discover more.<br /><em>Go further.</em></h2>
          <p>Explore the marketplace or take your first step towards becoming a MercaLoop reseller.</p>
          <div>
            <a className="ml-market-primary dark" href="/discover">Explore marketplace <Arrow /></a>
            <a className="ml-market-cta-link" href="/register">Create your account <Arrow /></a>
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}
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

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function DiscoverPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadCatalogue() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        if (category) params.set("category", category);

        const response = await fetch(
          `${API_URL}/public/catalogue?${params.toString()}`,
          { signal: controller.signal, cache: "no-store" },
        );

        if (!response.ok) {
          throw new Error("The catalogue could not be loaded.");
        }

        const data = await response.json();
        setCategories(data.categories ?? []);
        setProducts(data.products ?? []);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadCatalogue();
    return () => controller.abort();
  }, [search, category]);

  return (
    <PublicSiteShell active="/discover">
      <main className="ml-discover">
        <section className="ml-discover-hero">
          <div className="ml-discover-hero-inner">
            <span className="ml-discover-kicker">THE MERCALOOP MARKETPLACE</span>
            <h1>Discover products.<br /><span>Unlock opportunity.</span></h1>
            <p>
              Explore the catalogue, browse product categories and discover
              opportunities to build your own reseller business.
            </p>
            <a className="ml-discover-cta" href="/register">Become a reseller <span>↗</span></a>
          </div>
          <div className="ml-discover-orbit" aria-hidden="true">
            <div className="ml-discover-orbit-inner">M</div>
          </div>
        </section>

        <section className="ml-discover-content">
          <div className="ml-discover-heading">
            <div>
              <span className="ml-discover-eyebrow">EXPLORE THE CATALOGUE</span>
              <h2>Find your next bestseller.</h2>
              <p>Browse products currently published in the MercaLoop catalogue.</p>
            </div>
            <div className="ml-discover-count">
              <strong>{products.length}</strong>
              <span>products shown</span>
            </div>
          </div>

          <div className="ml-discover-toolbar">
            <label className="ml-discover-search">
              <span aria-hidden="true">⌕</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search products..."
                aria-label="Search products"
              />
              {search && (
                <button type="button" onClick={() => setSearch("")} aria-label="Clear search">×</button>
              )}
            </label>
          </div>

          <div className="ml-discover-categories">
            <button
              type="button"
              className={!category ? "active" : ""}
              onClick={() => setCategory("")}
            >
              All products
            </button>
            {categories.map((item) => (
              <button
                type="button"
                key={item.id}
                className={category === item.slug ? "active" : ""}
                onClick={() => setCategory(item.slug)}
              >
                {item.name}
              </button>
            ))}
          </div>

          {error && <div className="ml-discover-message">{error} Check that the API server is running.</div>}

          {loading ? (
            <div className="ml-discover-empty">Loading the catalogue...</div>
          ) : products.length === 0 ? (
            <div className="ml-discover-empty">
              <span>◇</span>
              <h3>No published products found</h3>
              <p>
                {search || category
                  ? "Try another search or category."
                  : "Products will appear here when they are published in the admin catalogue."}
              </p>
              {(search || category) && (
                <button type="button" onClick={() => { setSearch(""); setCategory(""); }}>
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="ml-discover-grid">
              {products.map((product) => {
                const image = product.images[0];
                return (
                  <article className="ml-discover-card" key={product.id}>
                    <div className="ml-discover-image">
                      {image ? (
                        // Product images are supplied by the catalogue.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image.imageUrl} alt={image.altText || product.name} />
                      ) : (
                        <div className="ml-discover-image-placeholder">
                          <span>{product.name.slice(0, 1).toUpperCase()}</span>
                          <small>{product.brand?.name || product.category.name}</small>
                        </div>
                      )}
                      <span className="ml-discover-card-category">{product.category.name}</span>
                    </div>
                    <div className="ml-discover-card-body">
                      {product.brand?.name &&
                        product.brand.name.trim().toLowerCase() !== product.category.name.trim().toLowerCase() && (
                          <span className="ml-discover-brand">{product.brand.name}</span>
                        )}

                      <h3>{product.name}</h3>
                      <p>{product.shortDescription || product.description || "Explore this product in the MercaLoop marketplace."}</p>
                      <div className="ml-discover-card-foot">
                        <span>{product.variants.length} {product.variants.length === 1 ? "variant" : "variants"}</span>
                        <a href={`/products/${encodeURIComponent(product.slug)}`}>Explore <span>↗</span></a>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <p className="ml-discover-note">
            Wholesale pricing is available to approved resellers after sign-in.
          </p>
        </section>
      </main>

      <style jsx>{`
        .ml-discover { background:#f5f5ed; color:#101713; min-height:70vh; }
        .ml-discover-hero { background:#101713; color:#f5f5ed; padding:76px max(7%, calc((100% - 1200px)/2)); display:flex; align-items:center; justify-content:space-between; gap:40px; overflow:hidden; position:relative; }
        .ml-discover-hero-inner { max-width:670px; position:relative; z-index:1; }
        .ml-discover-kicker,.ml-discover-eyebrow { color:#c8f169; font-size:11px; letter-spacing:2px; font-weight:800; }
        .ml-discover-hero h1 { font-size:clamp(42px,6vw,76px); line-height:1.02; letter-spacing:-3px; margin:20px 0; font-weight:850; }
        .ml-discover-hero h1 span { color:#c8f169; }
        .ml-discover-hero p { color:#c5cec4; font-size:16px; line-height:1.8; max-width:570px; }
        .ml-discover-cta { display:inline-flex; gap:22px; align-items:center; background:#c8f169; color:#101713; text-decoration:none; font-weight:800; padding:15px 20px; border-radius:7px; margin-top:20px; }
        .ml-discover-orbit { width:280px; height:280px; flex:0 0 280px; border:1px solid #53634d; border-radius:50%; display:grid; place-items:center; box-shadow:0 0 0 28px #ffffff08,0 0 0 58px #ffffff06; }
        .ml-discover-orbit-inner { width:170px; height:170px; border-radius:50%; display:grid; place-items:center; background:linear-gradient(145deg,#d9ff88,#83ad3e); color:#101713; font-size:100px; font-weight:900; box-shadow:18px 22px 45px #0008,inset -10px -12px 20px #34551d55; }
        .ml-discover-content { max-width:1200px; margin:auto; padding:70px 24px 80px; }
        .ml-discover-heading { display:flex; align-items:end; justify-content:space-between; gap:20px; }
        .ml-discover-heading h2 { font-size:clamp(28px,4vw,42px); letter-spacing:-1.5px; margin:10px 0; }
        .ml-discover-heading p { color:#69736b; margin:0; }
        .ml-discover-eyebrow { color:#607d37; }
        .ml-discover-count { display:flex; flex-direction:column; text-align:right; color:#69736b; font-size:12px; }
        .ml-discover-count strong { color:#101713; font-size:28px; }
        .ml-discover-toolbar { margin-top:34px; }
        .ml-discover-search { display:flex; align-items:center; gap:12px; background:white; border:1px solid #e2e5dc; border-radius:8px; padding:0 16px; max-width:520px; height:52px; }
        .ml-discover-search span { font-size:25px; color:#687468; }
        .ml-discover-search input { flex:1; min-width:0; border:0; outline:0; background:transparent; color:#101713; font-size:14px; }
        .ml-discover-search button { border:0; background:transparent; font-size:22px; cursor:pointer; color:#69736b; }
        .ml-discover-categories { display:flex; flex-wrap:wrap; gap:9px; margin:22px 0 30px; }
        .ml-discover-categories button,.ml-discover-empty button { border:1px solid #dce1d6; border-radius:30px; background:white; color:#39443b; padding:10px 16px; font-size:12px; font-weight:700; cursor:pointer; }
        .ml-discover-categories button.active { background:#101713; color:#c8f169; border-color:#101713; }
        .ml-discover-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:22px; }
        .ml-discover-card { background:white; border:1px solid #e8eae3; border-radius:12px; overflow:hidden; transition:transform .2s,box-shadow .2s; }
        .ml-discover-card:hover { transform:translateY(-4px); box-shadow:0 15px 35px #10171312; }
        .ml-discover-image { height:225px; background:#ecefe6; position:relative; display:grid; place-items:center; overflow:hidden; }
        .ml-discover-image img { width:100%; height:100%; object-fit:cover; }
        .ml-discover-image-placeholder { display:flex; flex-direction:column; align-items:center; gap:8px; color:#87927f; }
        .ml-discover-image-placeholder span { width:90px; height:90px; display:grid; place-items:center; border-radius:50%; background:linear-gradient(145deg,#d9ff88,#91b84e); color:#101713; font-size:48px; font-weight:900; box-shadow:12px 16px 28px #10171320; } .ml-discover-image-placeholder small { font-size:11px; font-weight:800; letter-spacing:1px; text-transform:uppercase; }
        .ml-discover-image-placeholder small { font-size:12px; }
        .ml-discover-card-category { position:absolute; left:13px; top:13px; background:#101713e8; color:#c8f169; border-radius:20px; padding:7px 11px; font-size:10px; font-weight:800; }
        .ml-discover-card-body { padding:19px; }
        .ml-discover-brand { color:#78866c; font-size:10px; text-transform:uppercase; letter-spacing:1px; font-weight:800; }
        .ml-discover-card h3 { font-size:18px; margin:7px 0; }
        .ml-discover-card-body p { color:#69736b; font-size:12px; line-height:1.6; min-height:40px; }
        .ml-discover-card-foot { display:flex; justify-content:space-between; align-items:center; border-top:1px solid #edf0e9; padding-top:14px; margin-top:14px; color:#788277; font-size:11px; }
        .ml-discover-card-foot a { color:#273c20; text-decoration:none; font-weight:800; }
        .ml-discover-empty { background:white; border:1px dashed #d4dbcd; border-radius:12px; text-align:center; padding:55px 20px; color:#69736b; }
        .ml-discover-empty > span { font-size:40px; color:#8ca75e; }
        .ml-discover-empty h3 { color:#101713; margin:10px 0; }
        .ml-discover-empty p { font-size:13px; }
        .ml-discover-message { background:#fff0e9; color:#9a4527; padding:14px 17px; border-radius:8px; margin:20px 0; font-size:13px; }
        .ml-discover-note { text-align:center; color:#788277; font-size:12px; margin-top:35px; }
        @media(max-width:850px) { .ml-discover-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } .ml-discover-orbit { width:190px;height:190px;flex-basis:190px; } .ml-discover-orbit-inner { width:120px;height:120px;font-size:70px; } }
        @media(max-width:600px) { .ml-discover-hero { padding:55px 24px; } .ml-discover-orbit { display:none; } .ml-discover-grid { grid-template-columns:1fr; } .ml-discover-heading { align-items:start; } .ml-discover-count { display:none; } .ml-discover-content { padding:48px 18px 60px; } }
      `}</style>
    </PublicSiteShell>
  );
}

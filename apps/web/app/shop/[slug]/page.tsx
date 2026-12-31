"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import PublicSiteShell from "@/components/public-site-shell";
import CustomerOrderCheckout from "./customer-order-checkout";
import { supabase } from "../../../src/lib/supabase";

type PublicShopProduct = {
  id?: string;
  productVariantId?: string;
  name?: string;
  productName?: string;
  description?: string | null;
  productDescription?: string | null;
  variantName?: string | null;
  sku?: string | null;
  countryName?: string | null;
  countryCode?: string | null;
  countryId?: string;
  sellingPriceUsdt: string | number;
  availableQuantity: number;
  imageUrl?: string | null;
};

type PublicShop = {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  products?: PublicShopProduct[];
};

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

function formatPrice(value: string | number) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value);

  return amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  });
}

function PublicShopContent() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const [shop, setShop] = useState<PublicShop | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedProduct, setSelectedProduct] =
    useState<PublicShopProduct | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadShop() {
      setLoading(true);
      setError("");
      setShop(null);

      try {
        const response = await fetch(
          `${API_URL}/shops/${encodeURIComponent(slug)}`,
          { signal: controller.signal, cache: "no-store" },
        );

        if (response.status === 404) {
          throw new Error("This shop could not be found or is unavailable.");
        }

        if (!response.ok) {
          throw new Error("Unable to load this shop. Please try again.");
        }

        const result: PublicShop = await response.json();
        setShop(result);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    if (slug) void loadShop();
    return () => controller.abort();
  }, [slug]);

  const products = shop?.products ?? [];

  const [chattingVariantId, setChattingVariantId] = useState("");
  const [chatFeedback, setChatFeedback] = useState<{
    variantId: string;
    message: string;
    success: boolean;
    needsLogin?: boolean;
  } | null>(null);

  async function handleChatWithReseller(product: PublicShopProduct) {
    const variantId = product.productVariantId;

    if (!shop?.id || !variantId) {
      setChatFeedback({
        variantId: variantId || "",
        message: "This product listing is missing its shop or variant information.",
        success: false,
      });
      return;
    }

    setChattingVariantId(variantId);
    setChatFeedback(null);

    try {
      const { data, error: authError } =
        await supabase.auth.getSession();

      if (authError) throw authError;

      const token = data.session?.access_token;

      if (!token) {
        setChatFeedback({
          variantId,
          message: "Please log in to contact this reseller.",
          success: false,
          needsLogin: true,
        });
        return;
      }

      const productName =
        product.productName || product.name || "MercaLoop product";

      const response = await fetch(`${API_URL}/messaging/product`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          shopId: shop.id,
          productVariantId: variantId,
          subject: `${productName} enquiry`,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        const serverMessage = Array.isArray(result.message)
          ? result.message.join(", ")
          : result.message;

        throw new Error(
          serverMessage || "Unable to start the conversation. Please try again.",
        );
      }

      setChatFeedback({
        variantId,
        message: "Your conversation with this reseller has been created.",
        success: true,
      });
    } catch (error) {
      setChatFeedback({
        variantId,
        message:
          error instanceof Error
            ? error.message
            : "Unable to contact this reseller. Please try again.",
        success: false,
      });
    } finally {
      setChattingVariantId("");
    }
  }

  return (
    <PublicSiteShell active="/discover">
      <main className="ml-public-shop">
        {loading ? (
          <section className="ml-shop-state">
            <div className="ml-shop-loader" />
            <h1>Opening your shop...</h1>
            <p>Please wait while we load the storefront.</p>
          </section>
        ) : error ? (
          <section className="ml-shop-state">
            <span className="ml-shop-state-icon">◇</span>
            <span className="ml-shop-kicker">MERCALOOP STOREFRONT</span>
            <h1>Shop unavailable</h1>
            <p>{error}</p>
            <a href="/discover" className="ml-shop-button">
              Explore MercaLoop
            </a>
          </section>
        ) : shop ? (
          <>
            <section className="ml-shop-hero">
              <div className="ml-shop-glow" />
              <div className="ml-shop-hero-inner">
                <span className="ml-shop-kicker">
                  <span className="ml-shop-status-dot" />
                  MERCALOOP RESELLER STORE
                </span>

                <div className="ml-shop-brand">
                  {shop.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      className="ml-shop-logo"
                      src={shop.logoUrl}
                      alt={`${shop.name} logo`}
                    />
                  ) : (
                    <div className="ml-shop-logo-placeholder">
                      {shop.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}

                  <div>
                    <span className="ml-shop-label">WELCOME TO</span>
                    <h1>{shop.name}</h1>
                  </div>
                </div>

                <p className="ml-shop-description">
                  {shop.description ||
                    "Discover products selected by this independent MercaLoop reseller."}
                </p>

                <div className="ml-shop-hero-bottom">
                  <span>Independent reseller storefront</span>
                  <span className="ml-shop-slug">/{shop.slug}</span>
                </div>
              </div>
            </section>

            <section className="ml-shop-content">
              <div className="ml-shop-content-heading">
                <div>
                  <span className="ml-shop-content-kicker">
                    THE COLLECTION
                  </span>
                  <h2>Explore this shop</h2>
                  <p>
                    Discover products selected by {shop.name}.
                  </p>
                </div>

                <div className="ml-shop-product-count">
                  {products.length} {products.length === 1 ? "PRODUCT" : "PRODUCTS"}
                </div>
              </div>

              {products.length > 0 ? (
                <div className="ml-shop-product-grid">
                  {products.map((product, index) => {
                    const productName =
                      product.productName || product.name || "MercaLoop product";

                    return (
                      <article
                        className="ml-shop-product-card"
                        key={
                          product.productVariantId ||
                          product.id ||
                          `${product.sku || productName}-${index}`
                        }
                      >
                        <div className="ml-shop-product-image">
                          {product.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.imageUrl}
                              alt={productName}
                              loading="lazy"
                            />
                          ) : (
                            <div className="ml-shop-no-image">
                              <span>M</span>
                              <small>MERCALOOP</small>
                            </div>
                          )}

                          <span className="ml-shop-stock">
                            {product.availableQuantity > 0
                              ? "IN STOCK"
                              : "OUT OF STOCK"}
                          </span>
                        </div>

                        <div className="ml-shop-product-details">
                          <span className="ml-shop-product-category">
                            {product.countryName || "Available product"}
                          </span>

                          <h3>{productName}</h3>

                          {product.variantName && (
                            <p className="ml-shop-variant">
                              {product.variantName}
                            </p>
                          )}

                          {product.description ||
                          product.productDescription ? (
                            <p className="ml-shop-product-description">
                              {product.description ||
                                product.productDescription}
                            </p>
                          ) : null}

                          {product.sku && (
                            <p className="ml-shop-sku">
                              SKU: {product.sku}
                            </p>
                          )}

                          <div className="ml-shop-product-footer">
                            <div>
                              <span className="ml-shop-price-label">
                                SELLING PRICE
                              </span>
                              <strong className="ml-shop-price">
                                {formatPrice(product.sellingPriceUsdt)}
                                <small> USDT</small>
                              </strong>
                            </div>

                            <span className="ml-shop-quantity">
                              {product.availableQuantity} available
                            </span>
                          </div>

                          {product.countryCode && (
                            <div className="ml-shop-destination">
                              Destination: {product.countryName} (
                              {product.countryCode})
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={
                              !shop.id ||
                              !product.productVariantId ||
                              Boolean(chattingVariantId)
                            }
                            onClick={() => handleChatWithReseller(product)}
                            style={{
                              width: "100%",
                              marginTop: "18px",
                              padding: "13px 18px",
                              border: "1px solid #101713",
                              borderRadius: "6px",
                              background: "#f5f5ed",
                              color: "#101713",
                              fontWeight: 800,
                              fontSize: "13px",
                              cursor: "pointer",
                              opacity: chattingVariantId ? 0.6 : 1,
                            }}
                          >
                            {chattingVariantId === product.productVariantId
                              ? "OPENING CHAT..."
                              : "CHAT WITH RESELLER"}
                          </button>

                          {chatFeedback && chatFeedback.variantId === product.productVariantId && (
                            <div
                              role="status"
                              style={{
                                marginTop: "10px",
                                padding: "11px",
                                borderRadius: "6px",
                                background: chatFeedback.success ? "#edf6dc" : "#eeeeea",
                                color: "#101713",
                                fontSize: "13px",
                                lineHeight: 1.6,
                              }}
                            >
                              {chatFeedback.message}
                              {chatFeedback.needsLogin && (
                                <>
                                  {" "}
                                  <a
                                    href="/login"
                                    style={{
                                      fontWeight: 800,
                                      color: "#101713",
                                      textDecoration: "underline",
                                    }}
                                  >
                                    Log in
                                  </a>
                                </>
                              )}
                              {chatFeedback.success && (
                                <>
                                  {" "}
                                  <a
                                    href="/dashboard"
                                    style={{
                                      fontWeight: 800,
                                      color: "#101713",
                                      textDecoration: "underline",
                                    }}
                                  >
                                    Open messages
                                  </a>
                                </>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            disabled={
                              product.availableQuantity <= 0 ||
                              !product.productVariantId ||
                              !product.countryId
                            }
                            onClick={() => setSelectedProduct(product)}
                            style={{
                              width: "100%",
                              marginTop: "18px",
                              padding: "14px 18px",
                              border: "none",
                              borderRadius: "6px",
                              background: "#c8f169",
                              color: "#101713",
                              fontWeight: 900,
                              fontSize: "13px",
                              cursor: "pointer",
                              opacity:
                                product.availableQuantity > 0 &&
                                product.productVariantId &&
                                product.countryId
                                  ? 1
                                  : 0.45,
                            }}
                          >
                            {product.availableQuantity > 0
                              ? "BUY NOW"
                              : "OUT OF STOCK"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="ml-shop-empty">
                  <div className="ml-shop-empty-symbol">M</div>
                  <h3>This shop is getting ready</h3>
                  <p>
                    The storefront is active. Products selected by the
                    reseller will appear here.
                  </p>
                  <a href="/discover" className="ml-shop-button">
                    Discover the marketplace <span>↗</span>
                  </a>
                </div>
              )}
            </section>
          </>
        ) : null}
      </main>

      {selectedProduct && shop && (
        <CustomerOrderCheckout
          shopSlug={shop.slug}
          product={{
            productVariantId: selectedProduct.productVariantId!,
            countryId: selectedProduct.countryId!,
            name:
              selectedProduct.productName ||
              selectedProduct.name ||
              "MercaLoop product",
            variantName: selectedProduct.variantName,
            countryName: selectedProduct.countryName,
            sellingPriceUsdt: selectedProduct.sellingPriceUsdt,
            availableQuantity: selectedProduct.availableQuantity,
          }}
          onClose={() => setSelectedProduct(null)}
        />
      )}

      <style jsx>{`
        .ml-public-shop {
          background: #f5f5ed;
          color: #101713;
          min-height: 70vh;
        }

        .ml-shop-hero {
          background: #101713;
          color: #f5f5ed;
          padding: 90px 24px 76px;
          position: relative;
          overflow: hidden;
        }

        .ml-shop-hero-inner {
          max-width: 1120px;
          margin: auto;
          position: relative;
          z-index: 1;
        }

        .ml-shop-glow {
          position: absolute;
          width: 520px;
          height: 520px;
          border-radius: 50%;
          right: -150px;
          top: -280px;
          background: #c8f169;
          opacity: .09;
          filter: blur(80px);
        }

        .ml-shop-kicker,
        .ml-shop-content-kicker {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          color: #c8f169;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .ml-shop-status-dot {
          width: 8px;
          height: 8px;
          background: #c8f169;
          border-radius: 50%;
          box-shadow: 0 0 12px #c8f169;
        }

        .ml-shop-brand {
          display: flex;
          align-items: center;
          gap: 26px;
          margin-top: 38px;
        }

        .ml-shop-logo,
        .ml-shop-logo-placeholder {
          width: 112px;
          height: 112px;
          flex: 0 0 112px;
          border-radius: 18px;
          object-fit: cover;
        }

        .ml-shop-logo-placeholder {
          display: grid;
          place-items: center;
          background: linear-gradient(145deg, #d8ff83, #83ad3e);
          color: #101713;
          font-size: 56px;
          font-weight: 900;
          box-shadow: 12px 16px 35px #0006;
        }

        .ml-shop-label {
          color: #a6b2a5;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 2px;
        }

        .ml-shop-brand h1 {
          font-size: clamp(36px, 6vw, 66px);
          letter-spacing: -2.5px;
          line-height: 1.05;
          margin: 10px 0 0;
          overflow-wrap: anywhere;
        }

        .ml-shop-description {
          max-width: 680px;
          color: #c5cec4;
          font-size: 16px;
          line-height: 1.9;
          margin: 30px 0;
        }

        .ml-shop-hero-bottom {
          display: flex;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 14px;
          border-top: 1px solid #ffffff20;
          padding-top: 22px;
          color: #aab5a9;
          font-size: 11px;
        }

        .ml-shop-slug {
          color: #c8f169;
        }

        .ml-shop-content {
          max-width: 1200px;
          margin: auto;
          padding: 75px 24px 90px;
        }

        .ml-shop-content-heading {
          display: flex;
          align-items: end;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 20px;
          margin-bottom: 36px;
        }

        .ml-shop-content-kicker {
          color: #607d37;
        }

        .ml-shop-content-heading h2 {
          font-size: clamp(28px, 4vw, 42px);
          letter-spacing: -1.5px;
          margin: 12px 0;
        }

        .ml-shop-content-heading p {
          color: #69736b;
          margin: 0;
          line-height: 1.7;
        }

        .ml-shop-product-count {
          color: #607d37;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1.5px;
          padding: 12px 16px;
          border: 1px solid #dce3d2;
          border-radius: 5px;
        }

        .ml-shop-product-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 24px;
        }

        .ml-shop-product-card {
          min-width: 0;
          overflow: hidden;
          background: #fffefa;
          border: 1px solid #e5e8df;
          border-radius: 10px;
          transition: transform .2s ease, box-shadow .2s ease;
        }

        .ml-shop-product-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 16px 35px #10171312;
        }

        .ml-shop-product-image {
          height: 250px;
          position: relative;
          display: grid;
          place-items: center;
          background: #eeefe7;
          overflow: hidden;
        }

        .ml-shop-product-image img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          padding: 14px;
        }

        .ml-shop-no-image {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          color: #789b3e;
        }

        .ml-shop-no-image span {
          font-size: 64px;
          font-weight: 900;
        }

        .ml-shop-no-image small {
          font-size: 9px;
          letter-spacing: 2px;
          font-weight: 800;
        }

        .ml-shop-stock {
          position: absolute;
          top: 14px;
          left: 14px;
          padding: 8px 10px;
          background: #101713;
          color: #c8f169;
          border-radius: 3px;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1px;
        }

        .ml-shop-product-details {
          padding: 22px;
        }

        .ml-shop-product-category {
          color: #718b4c;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.3px;
          text-transform: uppercase;
        }

        .ml-shop-product-details h3 {
          font-size: 21px;
          line-height: 1.35;
          letter-spacing: -.5px;
          margin: 10px 0;
          overflow-wrap: anywhere;
        }

        .ml-shop-variant,
        .ml-shop-product-description {
          color: #69736b;
          font-size: 12px;
          line-height: 1.7;
          margin: 6px 0;
        }

        .ml-shop-sku {
          color: #879087;
          font-size: 10px;
          margin: 12px 0;
        }

        .ml-shop-product-footer {
          display: flex;
          justify-content: space-between;
          align-items: end;
          gap: 10px;
          border-top: 1px solid #e9ebe4;
          margin-top: 18px;
          padding-top: 17px;
        }

        .ml-shop-price-label {
          display: block;
          color: #899187;
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 1.2px;
          margin-bottom: 7px;
        }

        .ml-shop-price {
          color: #101713;
          font-size: 23px;
          font-weight: 900;
          overflow-wrap: anywhere;
        }

        .ml-shop-price small {
          color: #607d37;
          font-size: 11px;
        }

        .ml-shop-quantity {
          color: #607d37;
          font-size: 10px;
          font-weight: 800;
          text-align: right;
        }

        .ml-shop-destination {
          color: #69736b;
          font-size: 11px;
          margin-top: 15px;
        }

        .ml-shop-empty {
          padding: 65px 24px;
          border: 1px solid #e1e4d9;
          border-radius: 12px;
          background: #fffefa;
          text-align: center;
        }

        .ml-shop-empty-symbol {
          width: 68px;
          height: 68px;
          display: grid;
          place-items: center;
          margin: 0 auto 22px;
          border-radius: 20px;
          background: #101713;
          color: #c8f169;
          font-size: 36px;
          font-weight: 900;
        }

        .ml-shop-empty h3 {
          font-size: 23px;
          margin: 0 0 12px;
        }

        .ml-shop-empty p {
          max-width: 480px;
          margin: 0 auto;
          color: #69736b;
          line-height: 1.8;
        }

        .ml-shop-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 15px;
          margin-top: 25px;
          padding: 15px 21px;
          border-radius: 6px;
          background: #c8f169;
          color: #101713;
          font-size: 12px;
          font-weight: 800;
          text-decoration: none;
        }

        .ml-shop-state {
          min-height: 520px;
          padding: 80px 24px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
        }

        .ml-shop-state h1 {
          font-size: clamp(30px, 5vw, 48px);
          margin: 18px 0 10px;
        }

        .ml-shop-state p {
          color: #69736b;
          line-height: 1.8;
          max-width: 500px;
        }

        .ml-shop-state-icon {
          color: #789b3e;
          font-size: 45px;
        }

        .ml-shop-loader {
          width: 38px;
          height: 38px;
          border: 3px solid #dfe5d5;
          border-top-color: #789b3e;
          border-radius: 50%;
          animation: shop-spin .8s linear infinite;
        }

        @keyframes shop-spin {
          to { transform: rotate(360deg); }
        }

        @media (max-width: 900px) {
          .ml-shop-product-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 600px) {
          .ml-shop-hero {
            padding: 65px 22px 55px;
          }

          .ml-shop-brand {
            align-items: flex-start;
            gap: 16px;
          }

          .ml-shop-logo,
          .ml-shop-logo-placeholder {
            width: 76px;
            height: 76px;
            flex-basis: 76px;
            border-radius: 13px;
          }

          .ml-shop-logo-placeholder {
            font-size: 38px;
          }

          .ml-shop-brand h1 {
            font-size: 34px;
            letter-spacing: -1.5px;
          }

          .ml-shop-description {
            font-size: 14px;
          }

          .ml-shop-content {
            padding: 55px 20px 65px;
          }

          .ml-shop-product-grid {
            grid-template-columns: 1fr;
          }

          .ml-shop-product-image {
            height: 270px;
          }

          .ml-shop-empty {
            padding: 48px 20px;
          }
        }
      `}</style>
    </PublicSiteShell>
  );
}

export default function PublicShopPage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: "100px 20px", textAlign: "center" }}>
          Opening shop...
        </div>
      }
    >
      <PublicShopContent />
    </Suspense>
  );
}
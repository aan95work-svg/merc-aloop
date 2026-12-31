"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import PublicSiteShell from "@/components/public-site-shell";
import { supabase } from "../../../src/lib/supabase";
import CustomerOrderCheckout from "../../shop/[slug]/customer-order-checkout";

type Product = {
  id: string;
  name: string;
  slug: string;
  shortDescription: string | null;
  description: string | null;
  category: { id: string; name: string; slug: string };
  brand: { name: string | null; logoUrl: string | null } | null;
  images: { imageUrl: string; altText: string | null }[];
  variants: {
    id: string;
    name: string;
    attributes: Record<string, unknown>;
  }[];
};

type SellerOffer = {
  shopId: string;
  shopName: string;
  shopSlug: string;
  productVariantId: string;
  variantName: string;
  sku: string;
  countryId: string;
  countryName: string;
  countryCode: string;
  sellingPriceUsdt: string | number;
  availableQuantity: number;
};

type ProductCartItem = {
  shopId: string;
  shopName: string;
  shopSlug: string;
  productVariantId: string;
  countryId: string;
  name: string;
  variantName: string;
  countryName: string;
  sellingPriceUsdt: string | number;
  availableQuantity: number;
  quantity: number;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

function ProductDetailContent() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [offers, setOffers] = useState<SellerOffer[]>([]);
  const [offersLoading, setOffersLoading] = useState(true);
  const [offersError, setOffersError] = useState("");
  const [cartItems, setCartItems] = useState<ProductCartItem[]>([]);
  const [cartMessage, setCartMessage] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [chatBusyKey, setChatBusyKey] = useState("");
  const [chatFeedback, setChatFeedback] = useState<{
    key: string;
    message: string;
    needsLogin: boolean;
    success: boolean;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadProduct() {
      setLoading(true);
      setError("");
      setProduct(null);
      setSelectedImage(0);

      try {
        const response = await fetch(
          `${API_URL}/public/catalogue/${encodeURIComponent(slug)}`,
          { signal: controller.signal, cache: "no-store" },
        );

        if (response.status === 404) {
          throw new Error("This product could not be found or is no longer available.");
        }

        if (!response.ok) {
          throw new Error("The product details could not be loaded.");
        }

        const data: Product = await response.json();
        setProduct(data);
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    if (slug) void loadProduct();
    return () => controller.abort();
  }, [slug]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadOffers() {
      setOffersLoading(true);
      setOffersError("");
      setOffers([]);

      try {
        const response = await fetch(
          `${API_URL}/shops/product/${encodeURIComponent(slug)}/offers`,
          { signal: controller.signal, cache: "no-store" },
        );

        if (!response.ok) {
          throw new Error("Seller offers are temporarily unavailable.");
        }

        const data: { offers?: SellerOffer[] } = await response.json();
        if (!controller.signal.aborted) {
          setOffers(Array.isArray(data.offers) ? data.offers : []);
        }
      } catch (err) {
        if (err instanceof Error && err.name !== "AbortError") {
          setOffersError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) setOffersLoading(false);
      }
    }

    if (slug) void loadOffers();

    return () => controller.abort();
  }, [slug]);

  function formatAttribute(value: unknown) {
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      return String(value);
    }
    if (value === null || value === undefined) return "";
    return JSON.stringify(value);
  }

  const specifications = product
    ? product.variants.flatMap((variant) =>
        Object.entries(variant.attributes || {})
          .filter(([, value]) => formatAttribute(value) !== "")
          .map(([name, value]) => ({
            id: `${variant.id}-${name}`,
            name,
            value: formatAttribute(value),
          })),
      )
    : [];

  function getOfferKey(offer: SellerOffer) {
    return `${offer.shopId}-${offer.productVariantId}-${offer.countryId}`;
  }

  function addOfferToCart(offer: SellerOffer) {
    setCartMessage("");

    if (cartItems.length > 0) {
      const current = cartItems[0];

      if (
        current.shopId !== offer.shopId ||
        current.countryId !== offer.countryId
      ) {
        setCartMessage(
          "Your cart is for one reseller and one delivery country. Clear your current cart before adding this offer.",
        );
        return;
      }
    }

    setCartItems((current) => {
      const existing = current.find(
        (item) =>
          item.productVariantId === offer.productVariantId &&
          item.countryId === offer.countryId &&
          item.shopId === offer.shopId,
      );

      if (existing) {
        if (existing.quantity >= offer.availableQuantity) {
          setCartMessage("You have already added all available stock.");
          return current;
        }

        return current.map((item) =>
          item === existing
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }

      return [
        ...current,
        {
          shopId: offer.shopId,
          shopName: offer.shopName,
          shopSlug: offer.shopSlug,
          productVariantId: offer.productVariantId,
          countryId: offer.countryId,
          name: product?.name || "MercaLoop product",
          variantName: offer.variantName,
          countryName: offer.countryName,
          sellingPriceUsdt: offer.sellingPriceUsdt,
          availableQuantity: offer.availableQuantity,
          quantity: 1,
        },
      ];
    });
  }

  function updateCartQuantity(
    productVariantId: string,
    countryId: string,
    change: number,
  ) {
    setCartItems((current) =>
      current
        .map((item) => {
          if (
            item.productVariantId !== productVariantId ||
            item.countryId !== countryId
          ) {
            return item;
          }

          return {
            ...item,
            quantity: Math.min(
              item.availableQuantity,
              Math.max(0, item.quantity + change),
            ),
          };
        })
        .filter((item) => item.quantity > 0),
    );
  }

  async function handleChatWithSeller(offer: SellerOffer) {
    const key = getOfferKey(offer);
    setChatBusyKey(key);
    setChatFeedback(null);

    try {
      const { data, error: authError } = await supabase.auth.getSession();
      const token = data.session?.access_token;

      if (authError || !token) {
        setChatFeedback({
          key,
          message: "Please sign in to contact this reseller.",
          needsLogin: true,
          success: false,
        });
        return;
      }

      const response = await fetch(`${API_URL}/messaging/product`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          shopId: offer.shopId,
          productVariantId: offer.productVariantId,
          subject: `${product?.name || "Product"} enquiry`,
        }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          result.message || "Could not start a conversation with this reseller.",
        );
      }

      setChatFeedback({
        key,
        message: "Your conversation has been created.",
        needsLogin: false,
        success: true,
      });
    } catch (err) {
      setChatFeedback({
        key,
        message:
          err instanceof Error
            ? err.message
            : "Could not contact this reseller.",
        needsLogin: false,
        success: false,
      });
    } finally {
      setChatBusyKey("");
    }
  }

  const cartTotal = cartItems.reduce(
    (sum, item) => sum + Number(item.sellingPriceUsdt) * item.quantity,
    0,
  );

  return (
    <PublicSiteShell active="/discover">
      <main className="ml-product-page">
        <div className="ml-product-container">

          <div className="ml-product-topbar">
            <a href="/discover" className="ml-product-back">
              <span>←</span> Back to catalogue
            </a>
            <span className="ml-product-top-label">MERCALOOP MARKETPLACE</span>
          </div>

          {loading ? (
            <div className="ml-product-message">
              <div className="ml-product-loader" />
              <p>Loading product details...</p>
            </div>
          ) : error || !product ? (
            <div className="ml-product-message ml-product-error">
              <span className="ml-product-error-icon">!</span>
              <span className="ml-product-label">CATALOGUE</span>
              <h1>Product unavailable</h1>
              <p>{error || "This product could not be found."}</p>
              <a href="/discover">Return to catalogue</a>
            </div>
          ) : (
            <>
              <div className="ml-product-breadcrumb">
                <a href="/">Home</a>
                <span>/</span>
                <a href="/discover">Discover</a>
                <span>/</span>
                <span>{product.category.name}</span>
              </div>

              <div className="ml-product-layout">

                <section className="ml-product-gallery">
                  <div className="ml-product-image-frame">
                    <div className="ml-product-image-badge">
                      CATALOGUE PRODUCT
                    </div>

                    {product.images.length > 0 ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          className="ml-product-main-image"
                          src={product.images[selectedImage]?.imageUrl}
                          alt={
                            product.images[selectedImage]?.altText ||
                            product.name
                          }
                        />
                        <div className="ml-product-image-count">
                          {selectedImage + 1} / {product.images.length}
                        </div>
                      </>
                    ) : (
                      <div className="ml-product-placeholder">
                        <span>{product.name.slice(0, 1).toUpperCase()}</span>
                        <small>{product.category.name}</small>
                        <p>Product image coming soon</p>
                      </div>
                    )}
                  </div>

                  {product.images.length > 1 && (
                    <div className="ml-product-thumbnails">
                      {product.images.map((image, index) => (
                        <button
                          type="button"
                          key={`${image.imageUrl}-${index}`}
                          className={selectedImage === index ? "active" : ""}
                          onClick={() => setSelectedImage(index)}
                          aria-label={`View product image ${index + 1}`}
                          aria-pressed={selectedImage === index}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={image.imageUrl}
                            alt={image.altText || product.name}
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="ml-product-gallery-note">
                    <span className="ml-product-note-icon">✓</span>
                    <div>
                      <strong>MercaLoop catalogue</strong>
                      <p>Explore products available for reseller opportunities.</p>
                    </div>
                  </div>
                </section>

                <section className="ml-product-information">

                  <div className="ml-product-brand-row">
                    <span className="ml-product-category-tag">
                      {product.category.name}
                    </span>
                    {product.brand?.name &&
                      product.brand.name.trim().toLowerCase() !==
                        product.category.name.trim().toLowerCase() && (
                        <span className="ml-product-brand">
                          {product.brand.name}
                        </span>
                      )}
                  </div>

                  <h1>{product.name}</h1>

                  {product.shortDescription && (
                    <p className="ml-product-short-description">
                      {product.shortDescription}
                    </p>
                  )}

                  <div className="ml-product-divider" />

                  <div className="ml-product-section">
                    <span className="ml-product-label">PRODUCT OVERVIEW</span>
                    <h2>Discover the product</h2>
                    <p className="ml-product-description">
                      {product.description ||
  "Additional product information will be updated as more details become available."}
                    </p>
                  </div>

                  <div className="ml-product-divider" />

                  <div className="ml-product-section">
                    <div className="ml-product-section-heading">
                      <div>
                        <span className="ml-product-label">
                          PRODUCT CONFIGURATION
                        </span>
                        <h2>Available options</h2>
                      </div>
                      <span className="ml-product-count">
                        {product.variants.length}{" "}
                        {product.variants.length === 1 ? "OPTION" : "OPTIONS"}
                      </span>
                    </div>

                    {product.variants.length > 0 ? (
                      <div className="ml-product-variants">
                        {product.variants.map((variant, index) => {
                          const attributes = Object.entries(
                            variant.attributes || {},
                          ).filter(
                            ([, value]) => formatAttribute(value) !== "",
                          );

                          return (
                            <div
                              className="ml-product-variant"
                              key={variant.id}
                            >
                              <div className="ml-product-variant-number">
                                {String(index + 1).padStart(2, "0")}
                              </div>
                              <div className="ml-product-variant-content">
                                <strong>{variant.name}</strong>
                                {attributes.length > 0 && (
                                  <div className="ml-product-attributes">
                                    {attributes.map(([name, value]) => (
                                      <span key={name}>
                                        <b>{name}</b>
                                        {formatAttribute(value)}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <span className="ml-product-variant-check">✓</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="ml-product-muted">
                        Product options will be updated soon.
                      </p>
                    )}
                  </div>

                  {specifications.length > 0 && (
                    <>
                      <div className="ml-product-divider" />
                      <div className="ml-product-section">
                        <span className="ml-product-label">
                          TECHNICAL INFORMATION
                        </span>
                        <h2>Product specifications</h2>
                        <div className="ml-product-specifications">
                          <div className="ml-product-spec-row ml-product-spec-header">
                            <strong>Specification</strong>
                            <strong>Details</strong>
                          </div>
                          {specifications.map((specification) => (
                            <div
                              className="ml-product-spec-row"
                              key={specification.id}
                            >
                              <span>{specification.name}</span>
                              <strong>{specification.value}</strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    </>
                  )}

                  <div className="ml-product-divider" />

                  <section className="ml-product-section ml-marketplace-section">
                    <div className="ml-product-section-heading">
                      <div>
                        <span className="ml-product-label">SHOP THIS PRODUCT</span>
                        <h2>Available from our resellers</h2>
                        <p className="ml-marketplace-intro">
                          Compare seller prices, delivery destinations and available stock.
                        </p>
                      </div>
                      <span className="ml-product-count">
                        {offers.length} {offers.length === 1 ? "OFFER" : "OFFERS"}
                      </span>
                    </div>

                    {offersLoading ? (
                      <p className="ml-product-muted">Finding available reseller offers...</p>
                    ) : offersError ? (
                      <p className="ml-marketplace-feedback">{offersError}</p>
                    ) : offers.length === 0 ? (
                      <div className="ml-marketplace-empty">
                        <strong>No reseller offers available yet</strong>
                        <p>
                          There are currently no active seller listings with available stock for this product.
                        </p>
                      </div>
                    ) : (
                      <div className="ml-marketplace-offers">
                        {offers.map((offer) => {
                          const key = getOfferKey(offer);
                          const inCart = cartItems.find(
                            (item) =>
                              item.shopId === offer.shopId &&
                              item.productVariantId === offer.productVariantId &&
                              item.countryId === offer.countryId,
                          );

                          return (
                            <article className="ml-marketplace-offer" key={key}>
                              <div className="ml-marketplace-offer-top">
                                <div>
                                  <span className="ml-marketplace-seller-label">SELLER</span>
                                  <h3>{offer.shopName}</h3>
                                </div>
                                <span className="ml-marketplace-stock">
                                  {offer.availableQuantity} available
                                </span>
                              </div>

                              <div className="ml-marketplace-offer-details">
                                <div>
                                  <span>Product option</span>
                                  <strong>{offer.variantName || "Standard option"}</strong>
                                </div>
                                <div>
                                  <span>Ships to</span>
                                  <strong>{offer.countryName}</strong>
                                </div>
                                {offer.sku && (
                                  <div>
                                    <span>SKU</span>
                                    <strong>{offer.sku}</strong>
                                  </div>
                                )}
                              </div>

                              <div className="ml-marketplace-price-row">
                                <div>
                                  <span>Seller price</span>
                                  <strong>
                                    {Number(offer.sellingPriceUsdt).toFixed(2)} USDT
                                  </strong>
                                </div>
                                <span className="ml-marketplace-price-unit">per unit</span>
                              </div>

                              <div className="ml-marketplace-actions">
                                <button
                                  type="button"
                                  className="ml-marketplace-add"
                                  onClick={() => addOfferToCart(offer)}
                                >
                                  {inCart ? `Added (${inCart.quantity}) - Add another` : "Add to cart"}
                                </button>
                                <button
                                  type="button"
                                  className="ml-marketplace-chat"
                                  disabled={chatBusyKey === key}
                                  onClick={() => void handleChatWithSeller(offer)}
                                >
                                  {chatBusyKey === key ? "Connecting..." : "Chat with seller"}
                                </button>
                              </div>

                              {chatFeedback?.key === key && (
                                <div className="ml-marketplace-chat-feedback">
                                  <span>{chatFeedback.message}</span>
                                  {chatFeedback.needsLogin && (
                                    <a href="/login">Sign in</a>
                                  )}
                                  {chatFeedback.success && (
                                    <a href="/dashboard">Open messages</a>
                                  )}
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    )}

                    {cartMessage && (
                      <div className="ml-marketplace-feedback">{cartMessage}</div>
                    )}

                    {cartItems.length > 0 && (
                      <div className="ml-marketplace-cart">
                        <div className="ml-marketplace-cart-heading">
                          <div>
                            <span className="ml-product-label">YOUR CART</span>
                            <h3>{cartItems.length} product option{cartItems.length === 1 ? "" : "s"}</h3>
                          </div>
                          <button
                            type="button"
                            className="ml-marketplace-clear"
                            onClick={() => {
                              setCartItems([]);
                              setCartMessage("");
                            }}
                          >
                            Clear cart
                          </button>
                        </div>

                        <p className="ml-marketplace-cart-seller">
                          Seller: {cartItems[0].shopName} · Delivery: {cartItems[0].countryName}
                        </p>

                        {cartItems.map((item) => (
                          <div
                            className="ml-marketplace-cart-item"
                            key={item.productVariantId + "-" + item.countryId}
                          >
                            <div className="ml-marketplace-cart-item-info">
                              <strong>{item.name}</strong>
                              <span>{item.variantName}</span>
                              <span>
                                {(Number(item.sellingPriceUsdt) * item.quantity).toFixed(2)} USDT
                              </span>
                            </div>
                            <div className="ml-marketplace-cart-quantity">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() =>
                                  updateCartQuantity(item.productVariantId, item.countryId, -1)
                                }
                              >
                                -
                              </button>
                              <strong>{item.quantity}</strong>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                disabled={item.quantity >= item.availableQuantity}
                                onClick={() =>
                                  updateCartQuantity(item.productVariantId, item.countryId, 1)
                                }
                              >
                                +
                              </button>
                            </div>
                          </div>
                        ))}

                        <div className="ml-marketplace-cart-total">
                          <span>Cart subtotal</span>
                          <strong>{cartTotal.toFixed(2)} USDT</strong>
                        </div>

                        <button
                          type="button"
                          className="ml-marketplace-checkout"
                          onClick={() => setCheckoutOpen(true)}
                        >
                          Continue to secure checkout
                        </button>
                        <p className="ml-marketplace-cart-note">
                          Final order pricing and stock are verified when your order is submitted.
                        </p>
                      </div>
                    )}
                  </section>

                  <div className="ml-product-reseller-box">
                    <div className="ml-product-reseller-top">
                      <span className="ml-product-label">
                        YOUR NEXT BUSINESS OPPORTUNITY
                      </span>
                      <span className="ml-product-reseller-mark">ML</span>
                    </div>

                    <h2>Turn product discovery into business opportunity.</h2>

                    <p>
                      Join MercaLoop as a reseller to access the reseller
                      platform, eligible wholesale pricing and business tools.
                    </p>

                    <a href="/register">
                      Become a reseller <span>↗</span>
                    </a>

                    <div className="ml-product-reseller-foot">
                      Discover more. Sell smarter.
                    </div>
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      </main>

      {checkoutOpen && cartItems.length > 0 && (
        <CustomerOrderCheckout
          shopSlug={cartItems[0].shopSlug}
          cartItems={cartItems}
          onClose={() => setCheckoutOpen(false)}
        />
      )}

      <style jsx>{`
        .ml-product-page {
          min-height: 75vh;
          background: #f5f5ed;
          color: #101713;
        }

        .ml-product-container {
          width: 100%;
          max-width: 1320px;
          margin: auto;
          padding: 28px 32px 95px;
        }

        .ml-product-topbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px solid #e2e7dd;
          padding-bottom: 19px;
          margin-bottom: 25px;
        }

        .ml-product-back {
          display: inline-flex;
          align-items: center;
          gap: 9px;
          color: #455346;
          font-size: 13px;
          font-weight: 750;
          text-decoration: none;
        }

        .ml-product-back span {
          font-size: 19px;
        }

        .ml-product-back:hover {
          color: #718e3d;
        }

        .ml-product-top-label {
          color: #899382;
          font-size: 9px;
          font-weight: 850;
          letter-spacing: 2px;
        }

        .ml-product-breadcrumb {
          display: flex;
          align-items: center;
          gap: 10px;
          color: #8a9485;
          font-size: 11px;
          margin-bottom: 25px;
        }

        .ml-product-breadcrumb a {
          color: #647d42;
          font-weight: 750;
          text-decoration: none;
        }

        .ml-product-layout {
          display: grid;
          grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
          gap: clamp(35px, 5vw, 75px);
          align-items: start;
        }

        .ml-product-gallery {
          position: sticky;
          top: 25px;
        }

        .ml-product-image-frame {
          position: relative;
          height: min(48vw, 590px);
          min-height: 380px;
          overflow: hidden;
          border: 1px solid #e3e9dd;
          border-radius: 17px;
          background:
            radial-gradient(circle at 50% 45%, #ffffff 0, transparent 58%),
            linear-gradient(145deg, #f0f2e9, #e5eadf);
          display: grid;
          place-items: center;
        }

        .ml-product-main-image {
          width: 100%;
          height: 100%;
          padding: 35px;
          object-fit: contain;
          mix-blend-mode: multiply;
          transition: transform 0.4s ease;
        }

        .ml-product-image-frame:hover .ml-product-main-image {
          transform: scale(1.035);
        }

        .ml-product-image-badge {
          position: absolute;
          z-index: 2;
          top: 20px;
          left: 20px;
          background: #101713;
          color: #c8f169;
          padding: 9px 12px;
          border-radius: 4px;
          font-size: 9px;
          font-weight: 850;
          letter-spacing: 1.2px;
        }

        .ml-product-image-count {
          position: absolute;
          bottom: 18px;
          right: 18px;
          background: #101713e8;
          color: #f5f5ed;
          padding: 8px 12px;
          border-radius: 5px;
          font-size: 10px;
          font-weight: 750;
        }

        .ml-product-placeholder {
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 13px;
          background:
            radial-gradient(circle at 50% 42%, #dce9c8 0, transparent 48%),
            linear-gradient(145deg, #edf0e7, #dfe6d6);
          color: #536c37;
        }

        .ml-product-placeholder > span {
          width: 135px;
          height: 135px;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: linear-gradient(145deg, #d9ff88, #91b84e);
          color: #101713;
          font-size: 76px;
          font-weight: 900;
          box-shadow: 15px 20px 35px #10171320;
        }

        .ml-product-placeholder small {
          font-size: 12px;
          font-weight: 850;
          letter-spacing: 1.5px;
          text-transform: uppercase;
        }

        .ml-product-placeholder p {
          color: #73806c;
          font-size: 12px;
        }

        .ml-product-thumbnails {
          display: flex;
          gap: 11px;
          flex-wrap: wrap;
          margin-top: 15px;
        }

        .ml-product-thumbnails button {
          width: 83px;
          height: 83px;
          padding: 5px;
          border: 1px solid #dce2d5;
          border-radius: 9px;
          background: white;
          overflow: hidden;
          cursor: pointer;
          transition: border-color 0.2s, transform 0.2s;
        }

        .ml-product-thumbnails button:hover {
          transform: translateY(-2px);
        }

        .ml-product-thumbnails button.active {
          border: 2px solid #789b3d;
          background: #f8fbea;
        }

        .ml-product-thumbnails img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }

        .ml-product-gallery-note {
          display: flex;
          align-items: center;
          gap: 13px;
          margin-top: 24px;
          padding: 17px 18px;
          border: 1px solid #e1e7da;
          border-radius: 10px;
          background: #fffefa;
        }

        .ml-product-note-icon {
          width: 34px;
          height: 34px;
          flex-shrink: 0;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: #eaf2dc;
          color: #5e8136;
          font-weight: 900;
        }

        .ml-product-gallery-note strong {
          font-size: 12px;
        }

        .ml-product-gallery-note p {
          margin: 4px 0 0;
          color: #798374;
          font-size: 11px;
          line-height: 1.5;
        }

        .ml-product-information {
          min-width: 0;
        }

        .ml-product-brand-row {
          display: flex;
          align-items: center;
          gap: 12px;
          flex-wrap: wrap;
          margin-bottom: 17px;
        }

        .ml-product-category-tag {
          background: #e8efdc;
          color: #567535;
          border-radius: 4px;
          padding: 7px 10px;
          font-size: 10px;
          font-weight: 850;
          letter-spacing: 0.5px;
          text-transform: uppercase;
        }

        .ml-product-brand {
          color: #76836b;
          font-size: 11px;
          font-weight: 850;
          letter-spacing: 1.5px;
          text-transform: uppercase;
        }

        .ml-product-information h1 {
          margin: 0 0 17px;
          color: #101713;
          font-size: clamp(30px, 3.2vw, 45px);
          line-height: 1.12;
          letter-spacing: -1.8px;
          font-weight: 850;
          overflow-wrap: anywhere;
        }

        .ml-product-short-description {
          margin: 0;
          color: #697568;
          font-size: 14px;
          line-height: 1.85;
        }

        .ml-product-divider {
          height: 1px;
          background: #e1e6dc;
          margin: 27px 0;
        }

        .ml-product-section {
          margin: 24px 0;
        }

        .ml-product-label {
          display: block;
          color: #7b8b68;
          font-size: 9px;
          letter-spacing: 1.7px;
          font-weight: 900;
          margin-bottom: 11px;
        }

        .ml-product-section h2 {
          color: #172219;
          font-size: 19px;
          line-height: 1.35;
          letter-spacing: -0.4px;
          margin: 0 0 12px;
        }

        .ml-product-description {
          color: #586456;
          font-size: 13px;
          line-height: 1.9;
          white-space: pre-line;
          margin: 0;
        }

        .ml-product-section-heading {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
        }

        .ml-product-count {
          flex-shrink: 0;
          color: #73816b;
          background: #eaf0e3;
          border-radius: 5px;
          padding: 7px 10px;
          font-size: 9px;
          font-weight: 850;
          letter-spacing: 0.7px;
        }

        .ml-product-variants {
          display: grid;
          gap: 10px;
        }

        .ml-product-variant {
          display: flex;
          align-items: flex-start;
          gap: 13px;
          padding: 17px;
          background: #fffefa;
          border: 1px solid #e2e8dc;
          border-radius: 9px;
          transition: border-color 0.2s, transform 0.2s;
        }

        .ml-product-variant:hover {
          border-color: #b6ca94;
          transform: translateY(-2px);
        }

        .ml-product-variant-number {
          width: 32px;
          height: 32px;
          flex-shrink: 0;
          display: grid;
          place-items: center;
          border-radius: 6px;
          background: #edf2e6;
          color: #617e40;
          font-size: 10px;
          font-weight: 900;
        }

        .ml-product-variant-content {
          flex: 1;
          min-width: 0;
        }

        .ml-product-variant-content > strong {
          display: block;
          color: #172219;
          font-size: 13px;
          margin: 7px 0 0;
        }

        .ml-product-variant-check {
          color: #71963e;
          font-weight: 900;
        }

        .ml-product-attributes {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-top: 12px;
        }

        .ml-product-attributes span {
          display: flex;
          gap: 5px;
          background: #f0f3eb;
          color: #56634e;
          padding: 7px 9px;
          border-radius: 5px;
          font-size: 10px;
        }

        .ml-product-attributes b {
          color: #34452d;
        }

        .ml-product-specifications {
          overflow: hidden;
          border: 1px solid #e2e8dc;
          border-radius: 9px;
          background: #fffefa;
        }

        .ml-product-spec-row {
          display: flex;
          justify-content: space-between;
          gap: 18px;
          padding: 13px 15px;
          border-bottom: 1px solid #edf0e9;
          font-size: 12px;
        }

        .ml-product-spec-row:last-child {
          border-bottom: 0;
        }

        .ml-product-spec-row span {
          color: #788374;
        }

        .ml-product-spec-row strong {
          color: #26372a;
          text-align: right;
          overflow-wrap: anywhere;
        }

        .ml-product-muted {
          color: #788277;
          font-size: 13px;
        }

        .ml-product-reseller-box {
          position: relative;
          overflow: hidden;
          background: #101713;
          color: #f5f5ed;
          padding: 29px;
          border-radius: 13px;
          margin-top: 32px;
          box-shadow: 0 16px 35px #10171318;
        }

        .ml-product-reseller-box::after {
          content: "";
          position: absolute;
          width: 210px;
          height: 210px;
          right: -95px;
          top: -110px;
          border: 1px solid #c8f16922;
          border-radius: 50%;
          box-shadow: 0 0 0 25px #c8f16908, 0 0 0 50px #c8f16905;
          pointer-events: none;
        }

        .ml-product-reseller-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
        }

        .ml-product-reseller-box .ml-product-label {
          color: #c8f169;
        }

        .ml-product-reseller-mark {
          display: grid;
          place-items: center;
          width: 37px;
          height: 37px;
          border-radius: 8px;
          background: #c8f169;
          color: #101713;
          font-size: 12px;
          font-weight: 950;
        }

        .ml-product-reseller-box h2 {
          position: relative;
          z-index: 1;
          color: #f5f5ed;
          font-size: clamp(21px, 2.5vw, 27px);
          line-height: 1.25;
          letter-spacing: -0.8px;
          margin: 15px 0 12px;
        }

        .ml-product-reseller-box p {
          position: relative;
          z-index: 1;
          color: #c5cec4;
          font-size: 12px;
          line-height: 1.85;
          margin: 0 0 22px;
        }

        .ml-product-reseller-box > a {
          position: relative;
          z-index: 1;
          display: inline-flex;
          justify-content: center;
          align-items: center;
          gap: 22px;
          background: #c8f169;
          color: #101713;
          text-decoration: none;
          font-weight: 900;
          font-size: 12px;
          padding: 14px 18px;
          border-radius: 6px;
          transition: background 0.2s, transform 0.2s;
        }

        .ml-product-reseller-box > a:hover {
          background: #d8ff8b;
          transform: translateY(-2px);
        }

        .ml-product-reseller-box > a span {
          font-size: 16px;
        }

        .ml-product-reseller-foot {
          margin-top: 22px;
          padding-top: 15px;
          border-top: 1px solid #ffffff18;
          color: #9eaa99;
          font-size: 10px;
          letter-spacing: 1px;
        }

        .ml-product-message {
          background: #fffefa;
          border: 1px solid #e3e8dd;
          border-radius: 13px;
          padding: 75px 20px;
          text-align: center;
          color: #687368;
        }

        .ml-product-loader {
          width: 32px;
          height: 32px;
          margin: 0 auto 18px;
          border: 3px solid #e2e9d8;
          border-top-color: #789b3d;
          border-radius: 50%;
          animation: ml-spin 0.8s linear infinite;
        }

        @keyframes ml-spin {
          to { transform: rotate(360deg); }
        }

        .ml-product-error-icon {
          display: grid;
          place-items: center;
          width: 43px;
          height: 43px;
          margin: 0 auto 17px;
          border-radius: 50%;
          background: #f2eee2;
          color: #8b7545;
          font-size: 21px;
          font-weight: 900;
        }

        .ml-product-error h1 {
          color: #101713;
          font-size: 27px;
          margin: 8px 0;
        }

        .ml-product-error p {
          font-size: 13px;
          margin: 10px 0 22px;
        }

        .ml-product-error a {
          display: inline-block;
          background: #101713;
          color: #c8f169;
          border-radius: 6px;
          padding: 13px 18px;
          text-decoration: none;
          font-weight: 850;
          font-size: 12px;
        }

        @media (max-width: 850px) {
          .ml-product-layout {
            grid-template-columns: 1fr;
            gap: 38px;
          }

          .ml-product-gallery {
            position: static;
          }

          .ml-product-image-frame {
            height: min(80vw, 560px);
            min-height: 330px;
          }

          .ml-product-information h1 {
            font-size: clamp(30px, 6vw, 43px);
          }
        }

        @media (max-width: 600px) {
          .ml-product-container {
            padding: 20px 17px 60px;
          }

          .ml-product-top-label {
            font-size: 8px;
            letter-spacing: 1px;
          }

          .ml-product-topbar {
            margin-bottom: 20px;
          }

          .ml-product-breadcrumb {
            margin-bottom: 18px;
          }

          .ml-product-image-frame {
            min-height: 280px;
            border-radius: 12px;
          }

          .ml-product-main-image {
            padding: 20px;
          }

          .ml-product-thumbnails button {
            width: 69px;
            height: 69px;
          }

          .ml-product-reseller-box {
            padding: 22px;
          }

          .ml-product-spec-row {
            align-items: flex-start;
            font-size: 11px;
          }
        }
        .ml-marketplace-section {
          margin-top: 8px;
        }

        .ml-marketplace-intro {
          margin: 8px 0 0;
          color: #788277;
          font-size: 12px;
          line-height: 1.7;
        }

        .ml-marketplace-offers {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 14px;
          margin-top: 18px;
        }

        .ml-marketplace-offer {
          min-width: 0;
          padding: 19px;
          border: 1px solid #e1e7dc;
          border-radius: 11px;
          background: #fffefa;
          box-shadow: 0 8px 24px #10171308;
        }

        .ml-marketplace-offer-top,
        .ml-marketplace-price-row,
        .ml-marketplace-cart-heading,
        .ml-marketplace-cart-total {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .ml-marketplace-seller-label {
          color: #788277;
          font-size: 9px;
          font-weight: 850;
          letter-spacing: 1px;
        }

        .ml-marketplace-offer h3 {
          margin: 5px 0 0;
          color: #101713;
          font-size: 17px;
        }

        .ml-marketplace-stock {
          padding: 6px 9px;
          border-radius: 20px;
          background: #edf4e3;
          color: #4c672d;
          font-size: 10px;
          font-weight: 800;
        }

        .ml-marketplace-offer-details {
          display: grid;
          gap: 10px;
          margin-top: 18px;
        }

        .ml-marketplace-offer-details > div {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          font-size: 11px;
        }

        .ml-marketplace-offer-details span,
        .ml-marketplace-price-row > div > span {
          color: #788277;
        }

        .ml-marketplace-offer-details strong {
          color: #303b31;
          text-align: right;
        }

        .ml-marketplace-price-row {
          margin-top: 17px;
          padding-top: 15px;
          border-top: 1px solid #e8ece4;
        }

        .ml-marketplace-price-row > div {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .ml-marketplace-price-row > div > strong {
          color: #101713;
          font-size: 22px;
          font-weight: 900;
        }

        .ml-marketplace-price-unit {
          color: #788277;
          font-size: 10px;
        }

        .ml-marketplace-actions {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 9px;
          margin-top: 17px;
        }

        .ml-marketplace-actions button,
        .ml-marketplace-checkout {
          min-height: 42px;
          padding: 10px 12px;
          border: 0;
          border-radius: 6px;
          font-size: 11px;
          font-weight: 850;
          cursor: pointer;
          transition: transform .2s, background .2s;
        }

        .ml-marketplace-add,
        .ml-marketplace-checkout {
          background: #c8f169;
          color: #101713;
        }

        .ml-marketplace-add:hover,
        .ml-marketplace-checkout:hover {
          background: #d8ff8b;
          transform: translateY(-1px);
        }

        .ml-marketplace-chat {
          border: 1px solid #dce3d7 !important;
          background: #fffefa;
          color: #253027;
        }

        .ml-marketplace-chat:hover {
          background: #f0f4e9;
        }

        .ml-marketplace-chat:disabled {
          opacity: .55;
          cursor: wait;
        }

        .ml-marketplace-chat-feedback,
        .ml-marketplace-feedback {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-top: 12px;
          padding: 11px 13px;
          border: 1px solid #e1e7dc;
          border-radius: 7px;
          background: #f4f7ef;
          color: #465047;
          font-size: 11px;
          line-height: 1.6;
        }

        .ml-marketplace-chat-feedback a {
          color: #405d24;
          font-weight: 850;
        }

        .ml-marketplace-empty {
          margin-top: 16px;
          padding: 22px;
          border: 1px dashed #d8e0d2;
          border-radius: 9px;
          background: #fffefa;
        }

        .ml-marketplace-empty strong {
          color: #253027;
          font-size: 13px;
        }

        .ml-marketplace-empty p {
          margin: 7px 0 0;
          color: #788277;
          font-size: 12px;
          line-height: 1.7;
        }

        .ml-marketplace-cart {
          margin-top: 22px;
          padding: 20px;
          border: 1px solid #dce5d2;
          border-radius: 11px;
          background: #fffefa;
        }

        .ml-marketplace-cart-heading h3 {
          margin: 5px 0 0;
          font-size: 17px;
        }

        .ml-marketplace-clear {
          border: 0;
          background: transparent;
          color: #687368;
          font-size: 11px;
          font-weight: 800;
          text-decoration: underline;
          cursor: pointer;
        }

        .ml-marketplace-cart-seller {
          margin: 12px 0;
          color: #687368;
          font-size: 11px;
        }

        .ml-marketplace-cart-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 14px;
          padding: 13px 0;
          border-top: 1px solid #e8ece4;
        }

        .ml-marketplace-cart-item-info {
          display: flex;
          flex-direction: column;
          gap: 4px;
          min-width: 0;
          font-size: 11px;
        }

        .ml-marketplace-cart-item-info strong {
          color: #253027;
        }

        .ml-marketplace-cart-item-info span {
          color: #788277;
        }

        .ml-marketplace-cart-quantity {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .ml-marketplace-cart-quantity button {
          width: 29px;
          height: 29px;
          border: 1px solid #dce3d7;
          border-radius: 5px;
          background: #f5f5ed;
          color: #101713;
          font-size: 17px;
          cursor: pointer;
        }

        .ml-marketplace-cart-quantity button:disabled {
          opacity: .4;
          cursor: not-allowed;
        }

        .ml-marketplace-cart-total {
          margin-top: 12px;
          padding-top: 15px;
          border-top: 1px solid #e1e7dc;
          font-size: 12px;
        }

        .ml-marketplace-cart-total strong {
          font-size: 21px;
          font-weight: 900;
        }

        .ml-marketplace-checkout {
          width: 100%;
          margin-top: 16px;
          min-height: 48px;
          font-size: 12px;
        }

        .ml-marketplace-cart-note {
          margin: 10px 0 0;
          color: #788277;
          font-size: 10px;
          line-height: 1.6;
        }

        @media (max-width: 700px) {
          .ml-marketplace-offers {
            grid-template-columns: 1fr;
          }
        }

      `}</style>
    </PublicSiteShell>
  );
}

export default function ProductDetailPage() {
  return (
    <Suspense fallback={<PublicSiteShell active="/discover">Loading product details...</PublicSiteShell>}>
      <ProductDetailContent />
    </Suspense>
  );
}
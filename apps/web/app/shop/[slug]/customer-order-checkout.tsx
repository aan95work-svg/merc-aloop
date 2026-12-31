
"use client";

import { useState, type FormEvent } from "react";
import { supabase } from "../../../src/lib/supabase";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

type CheckoutProduct = {
  productVariantId: string;
  countryId: string;
  name?: string;
  variantName?: string | null;
  countryName?: string | null;
  sellingPriceUsdt: string | number;
  availableQuantity: number;
};

type CheckoutCartItem = CheckoutProduct & {
  quantity: number;
};

type Props = {
  shopSlug: string;
  product?: CheckoutProduct;
  cartItems?: CheckoutCartItem[];
  onClose: () => void;
};

type OrderResult = {
  id: string;
  orderNumber: string;
  status: string;
  subtotalUsdt: string;
  totalUsdt: string;
  currency: string;
};

export default function CustomerOrderCheckout({
  shopSlug,
  product,
  cartItems,
  onClose,
}: Props) {
  const [quantity, setQuantity] = useState(1);

  const checkoutItems: CheckoutCartItem[] = cartItems?.length
    ? cartItems
    : product
      ? [{ ...product, quantity }]
      : [];

  const deliveryCountryId = checkoutItems[0]?.countryId || "";
  const [paymentMethod, setPaymentMethod] =
    useState<"usdt" | "bank_transfer">("usdt");

  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateProvince, setStateProvince] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");

  const [proofFile, setProofFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState<OrderResult | null>(null);

  const total = checkoutItems.reduce(
    (sum, item) => sum + Number(item.sellingPriceUsdt) * item.quantity,
    0,
  );

  const totalUnits = checkoutItems.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );

  async function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!proofFile) {
      setError("Please attach your payment proof.");
      return;
    }

    if (
      !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(
        proofFile.type,
      )
    ) {
      setError("Please upload a JPG, PNG, WebP image or PDF.");
      return;
    }

    if (proofFile.size <= 0 || proofFile.size > 5 * 1024 * 1024) {
      setError("Payment proof must be no larger than 5 MB.");
      return;
    }

    if (
      checkoutItems.length < 1 ||
      checkoutItems.length > 30 ||
      checkoutItems.some(
        (item) =>
          !Number.isInteger(item.quantity) ||
          item.quantity < 1 ||
          item.quantity > item.availableQuantity,
      )
    ) {
      setError("Please check the quantities in your cart.");
      return;
    }

    if (checkoutItems.some((item) => item.countryId !== deliveryCountryId)) {
      setError("All items in one order must have the same delivery country.");
      return;
    }

    setBusy(true);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !sessionData.session?.access_token) {
        throw new Error("Please sign in before placing an order.");
      }

      const token = sessionData.session.access_token;

      const headers = {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      };

      // Request a secure, short-lived upload link.
      const uploadResponse = await fetch(
        `${API_URL}/customer-orders/payments/proof-upload`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            mimeType: proofFile.type,
            fileSize: proofFile.size,
          }),
        },
      );

      const uploadData = await uploadResponse.json();

      if (!uploadResponse.ok) {
        throw new Error(
          uploadData.message || "Could not prepare payment proof upload.",
        );
      }

      // Upload directly to the private Supabase Storage bucket.
      const { error: storageError } = await supabase.storage
        .from(uploadData.bucket || "deposit-proofs")
        .uploadToSignedUrl(
          uploadData.path,
          uploadData.token,
          proofFile,
          {
            contentType: proofFile.type,
            upsert: false,
          },
        );

      if (storageError) {
        throw new Error(
          `Payment proof upload failed: ${storageError.message}`,
        );
      }

      // The API calculates the real price from the reseller's shop.
      const orderResponse = await fetch(`${API_URL}/customer-orders`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          shopSlug,
          idempotencyKey: crypto.randomUUID(),
          items: checkoutItems.map((item) => ({
            productVariantId: item.productVariantId,
            countryId: item.countryId,
            quantity: item.quantity,
          })),
          paymentMethod,
          proofStoragePath: uploadData.path,
          delivery: {
            recipientName: recipientName.trim(),
            recipientPhone: recipientPhone.trim(),
            countryId: deliveryCountryId,
            streetAddress: streetAddress.trim(),
            addressLine2: addressLine2.trim() || null,
            city: city.trim(),
            stateProvince: stateProvince.trim() || null,
            postalCode: postalCode.trim() || null,
            deliveryInstructions:
              deliveryInstructions.trim() || null,
          },
        }),
      });

      const orderData = await orderResponse.json();

      if (!orderResponse.ok) {
        throw new Error(
          orderData.message || "Your order could not be placed.",
        );
      }

      setOrder(orderData as OrderResult);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ml-checkout-overlay">
      <section className="ml-checkout-panel">
        <button
          type="button"
          className="ml-checkout-close"
          onClick={onClose}
          aria-label="Close checkout"
        >
          ×
        </button>

        {order ? (
          <div className="ml-checkout-success">
            <div className="ml-checkout-success-icon">✓</div>
            <span className="ml-checkout-kicker">ORDER RECEIVED</span>
            <h2>Thank you for your order.</h2>
            <p>
              Your payment proof has been submitted. Your order is
              awaiting payment review.
            </p>

            <div className="ml-checkout-order-number">
              <span>ORDER NUMBER</span>
              <strong>{order.orderNumber}</strong>
            </div>

            <div className="ml-checkout-total">
              <span>Order total</span>
              <strong>{order.totalUsdt} USDT</strong>
            </div>

            <button
              type="button"
              className="ml-checkout-submit"
              onClick={onClose}
            >
              Continue shopping
            </button>
          </div>
        ) : (
          <>
            <span className="ml-checkout-kicker">SECURE CHECKOUT</span>
            <h2>Place your order</h2>
            <p className="ml-checkout-intro">
              Complete your delivery details and attach your payment proof.
            </p>

            <div className="ml-checkout-product">
              <strong>Order summary ({checkoutItems.length} product option{checkoutItems.length === 1 ? "" : "s"}, {totalUnits} {totalUnits === 1 ? "unit" : "units"})</strong>
              {checkoutItems.map((item) => (
                <div
                  key={item.productVariantId + "-" + item.countryId}
                  className="ml-checkout-cart-line"
                >
                  <strong>{item.name || "MercaLoop product"}</strong>
                  {item.variantName && <span>{item.variantName}</span>}
                  <span>
                    {item.quantity} x {Number(item.sellingPriceUsdt).toFixed(2)} USDT
                  </span>
                  <span>
                    Line total: {(Number(item.sellingPriceUsdt) * item.quantity).toFixed(2)} USDT
                  </span>
                </div>
              ))}
              <span>
                Destination: {checkoutItems[0]?.countryName || "Selected country"}
              </span>
            </div>

            <form onSubmit={submitOrder}>
              {!cartItems?.length && product && (
                <>
                  <h3>Quantity</h3>
                  <div className="ml-checkout-quantity">
                    <button
                      type="button"
                      disabled={quantity <= 1}
                      onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                    >
                      -
                    </button>
                    <strong>{quantity}</strong>
                    <button
                      type="button"
                      disabled={quantity >= product.availableQuantity}
                      onClick={() =>
                        setQuantity((value) =>
                          Math.min(product.availableQuantity, value + 1),
                        )
                      }
                    >
                      +
                    </button>
                    <span>{product.availableQuantity} available</span>
                  </div>
                </>
              )}

              <h3>Delivery information</h3>

              <label>
                Recipient name *
                <input
                  required
                  value={recipientName}
                  onChange={(event) => setRecipientName(event.target.value)}
                  maxLength={160}
                />
              </label>

              <label>
                Phone number *
                <input
                  required
                  value={recipientPhone}
                  onChange={(event) => setRecipientPhone(event.target.value)}
                  maxLength={40}
                />
              </label>

              <label>
                Street address *
                <textarea
                  required
                  value={streetAddress}
                  onChange={(event) => setStreetAddress(event.target.value)}
                  maxLength={500}
                  rows={2}
                />
              </label>

              <label>
                Address line 2
                <input
                  value={addressLine2}
                  onChange={(event) => setAddressLine2(event.target.value)}
                  maxLength={250}
                />
              </label>

              <div className="ml-checkout-two-columns">
                <label>
                  City *
                  <input
                    required
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    maxLength={120}
                  />
                </label>

                <label>
                  State / Province
                  <input
                    value={stateProvince}
                    onChange={(event) => setStateProvince(event.target.value)}
                    maxLength={120}
                  />
                </label>
              </div>

              <label>
                Postal code
                <input
                  value={postalCode}
                  onChange={(event) => setPostalCode(event.target.value)}
                  maxLength={40}
                />
              </label>

              <label>
                Delivery instructions
                <textarea
                  value={deliveryInstructions}
                  onChange={(event) =>
                    setDeliveryInstructions(event.target.value)
                  }
                  maxLength={1000}
                  rows={2}
                />
              </label>

              <h3>Payment method</h3>
              <label className="ml-checkout-radio">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "usdt"}
                  onChange={() => setPaymentMethod("usdt")}
                />
                USDT
              </label>

              <label className="ml-checkout-radio">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "bank_transfer"}
                  onChange={() => setPaymentMethod("bank_transfer")}
                />
                Bank transfer
              </label>

              <label>
                Payment proof * (JPG, PNG, WebP or PDF; maximum 5 MB)
                <input
                  required
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(event) =>
                    setProofFile(event.target.files?.[0] ?? null)
                  }
                />
              </label>

              <div className="ml-checkout-total">
                <span>Estimated total</span>
                <strong>{total.toFixed(2)} USDT</strong>
              </div>

              <p className="ml-checkout-note">
                The final price is verified by MercaLoop using this
                reseller's current shop price. Payment is subject to review.
              </p>

              {error && (
                <div className="ml-checkout-error" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="ml-checkout-submit"
                disabled={busy}
              >
                {busy ? "Submitting order..." : "Place order"}
              </button>
            </form>
          </>
        )}
      </section>

      <style jsx>{`
        .ml-checkout-overlay {
          position: fixed;
          inset: 0;
          z-index: 1000;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          background: #07100dcc;
          overflow-y: auto;
        }

        .ml-checkout-panel {
          position: relative;
          width: 100%;
          max-width: 620px;
          max-height: 92vh;
          overflow-y: auto;
          padding: 34px;
          border-radius: 14px;
          background: #fffefa;
          color: #101713;
          box-shadow: 0 25px 80px #0005;
        }

        .ml-checkout-close {
          position: absolute;
          top: 14px;
          right: 18px;
          border: 0;
          background: transparent;
          font-size: 30px;
          cursor: pointer;
        }

        .ml-checkout-kicker {
          color: #607d37;
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 2px;
        }

        .ml-checkout-panel h2 {
          margin: 10px 0;
          font-size: 30px;
          letter-spacing: -1px;
        }

        .ml-checkout-intro {
          color: #69736b;
          line-height: 1.7;
          margin-bottom: 24px;
        }

        .ml-checkout-product {
          display: flex;
          flex-direction: column;
          gap: 7px;
          padding: 17px;
          margin: 20px 0;
          border: 1px solid #e5e8df;
          border-radius: 8px;
          background: #f5f5ed;
          font-size: 13px;
        }

        .ml-checkout-product span {
          color: #69736b;
        }

        .ml-checkout-panel form h3 {
          margin: 25px 0 13px;
          font-size: 16px;
        }

        .ml-checkout-panel form > label {
          display: flex;
          flex-direction: column;
          gap: 7px;
          margin: 14px 0;
          color: #465047;
          font-size: 12px;
          font-weight: 700;
        }

        .ml-checkout-panel input:not([type="radio"]):not([type="file"]),
        .ml-checkout-panel textarea {
          width: 100%;
          box-sizing: border-box;
          padding: 12px;
          border: 1px solid #dce2d7;
          border-radius: 5px;
          background: white;
          color: #101713;
          font: inherit;
          font-weight: 400;
        }

        .ml-checkout-panel input[type="file"] {
          width: 100%;
          padding: 10px;
          border: 1px dashed #aab69c;
          border-radius: 5px;
          background: #f5f5ed;
          font-size: 12px;
        }

        .ml-checkout-panel textarea {
          resize: vertical;
        }

        .ml-checkout-two-columns {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 14px;
        }

        .ml-checkout-quantity {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .ml-checkout-quantity button {
          width: 36px;
          height: 36px;
          border: 1px solid #dce2d7;
          border-radius: 5px;
          background: #f5f5ed;
          font-size: 20px;
          cursor: pointer;
        }

        .ml-checkout-quantity button:disabled {
          opacity: .4;
          cursor: not-allowed;
        }

        .ml-checkout-quantity span {
          color: #607d37;
          font-size: 11px;
        }

        .ml-checkout-radio {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 12px 0;
          font-size: 13px;
        }

        .ml-checkout-total {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 15px;
          padding: 18px 0;
          margin-top: 20px;
          border-top: 1px solid #e5e8df;
          font-size: 14px;
        }

        .ml-checkout-total strong {
          font-size: 22px;
          font-weight: 900;
        }

        .ml-checkout-note {
          color: #69736b;
          font-size: 11px;
          line-height: 1.7;
        }

        .ml-checkout-error {
          padding: 12px;
          margin: 14px 0;
          border-radius: 5px;
          background: #fff0ed;
          color: #a52c20;
          font-size: 12px;
        }

        .ml-checkout-submit {
          width: 100%;
          padding: 16px;
          margin-top: 15px;
          border: 0;
          border-radius: 6px;
          background: #c8f169;
          color: #101713;
          font-size: 13px;
          font-weight: 900;
          cursor: pointer;
        }

        .ml-checkout-submit:disabled {
          opacity: .55;
          cursor: wait;
        }

        .ml-checkout-success {
          padding: 30px 5px 10px;
          text-align: center;
        }

        .ml-checkout-success-icon {
          display: grid;
          place-items: center;
          width: 58px;
          height: 58px;
          margin: 0 auto 20px;
          border-radius: 50%;
          background: #c8f169;
          font-size: 30px;
          font-weight: 900;
        }

        .ml-checkout-success p {
          color: #69736b;
          line-height: 1.8;
        }

        .ml-checkout-order-number {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 20px;
          margin-top: 25px;
          border-radius: 8px;
          background: #f5f5ed;
        }

        .ml-checkout-order-number span {
          color: #69736b;
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.5px;
        }

        .ml-checkout-order-number strong {
          font-size: 20px;
        }

        @media (max-width: 600px) {
          .ml-checkout-panel {
            padding: 26px 19px;
          }

          .ml-checkout-two-columns {
            grid-template-columns: 1fr;
            gap: 0;
          }
        }
      `}</style>
    </div>
  );
}

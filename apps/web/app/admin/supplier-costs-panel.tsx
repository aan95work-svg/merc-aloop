"use client";

import { useEffect, useState } from "react";

type Row = {
  id: string;
  [key: string]: any;
};

type Props = {
  products: Row[];
  request: (path: string, method?: string, body?: unknown) => Promise<any>;
};

const emptyForm = {
  supplierName: "",
  quotedAmount: "",
  currencyCode: "USD",
  usdEquivalent: "",
  quoteDate: new Date().toISOString().slice(0, 10),
  validUntil: "",
  sourceReference: "",
  sourceUrl: "",
  notes: "",
};

export default function SupplierCostsPanel({ products, request }: Props) {
  const [productId, setProductId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [variants, setVariants] = useState<Row[]>([]);
  const [quotes, setQuotes] = useState<Row[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [loadingVariants, setLoadingVariants] = useState(false);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selectedProduct = products
    .map((item) => item.product || item)
    .find((item) => item.id === productId);

  async function loadVariants(id: string) {
    setVariants([]);
    setVariantId("");
    setQuotes([]);

    if (!id) return;

    setLoadingVariants(true);
    setError("");

    try {
      const data = await request(`/admin/catalogue/products/${id}/variants`);
      setVariants(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load variants.");
    } finally {
      setLoadingVariants(false);
    }
  }

  async function loadQuotes(id: string) {
    if (!id) {
      setQuotes([]);
      return;
    }

    setLoadingQuotes(true);
    setError("");

    try {
      const data = await request(`/admin/catalogue/supplier-costs?variantId=${id}`);
      setQuotes(data.quotes || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load supplier quotes.");
    } finally {
      setLoadingQuotes(false);
    }
  }

  useEffect(() => {
    if (variantId) void loadQuotes(variantId);
  }, [variantId]);

  async function submitQuote() {
    if (!variantId) {
      setError("Select a product variant first.");
      return;
    }

    if (!form.supplierName.trim()) {
      setError("Enter the supplier name.");
      return;
    }

    const amount = Number(form.quotedAmount);
    const usd = Number(form.usdEquivalent);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid quoted amount.");
      return;
    }

    if (!Number.isFinite(usd) || usd <= 0) {
      setError("Enter a valid USD equivalent.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await request("/admin/catalogue/supplier-costs", "POST", {
        productVariantId: variantId,
        supplierName: form.supplierName.trim(),
        quotedAmount: form.quotedAmount,
        currencyCode: form.currencyCode.trim().toUpperCase(),
        usdEquivalent: form.usdEquivalent,
        quoteDate: form.quoteDate,
        validUntil: form.validUntil || null,
        sourceReference: form.sourceReference.trim() || null,
        sourceUrl: form.sourceUrl.trim() || null,
        notes: form.notes.trim() || null,
      });

      setMessage("Supplier quotation saved. Previous quotations were preserved.");
      setForm({
        ...emptyForm,
        quoteDate: new Date().toISOString().slice(0, 10),
      });

      await loadQuotes(variantId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save supplier quotation.");
    } finally {
      setSaving(false);
    }
  }

  const field = (
    label: string,
    key: keyof typeof emptyForm,
    placeholder = "",
    type = "text",
  ) => (
    <label className="ml-cat-field">
      <span>{label}</span>
      <input
        type={type}
        value={form[key]}
        placeholder={placeholder}
        onChange={(event) => setForm({ ...form, [key]: event.target.value })}
      />
    </label>
  );

  return (
    <div className="ml-cat-layout">
      <div className="ml-cat-panel">
        <h3>Record supplier quotation</h3>
        <p className="ml-cat-hint">
          Confidential supplier acquisition costs. These figures are separate
          from MercaLoop reseller wholesale prices.
        </p>

        {error && <div className="ml-cat-alert error">{error}</div>}
        {message && <div className="ml-cat-alert success">{message}</div>}

        <div className="ml-cat-form">
          <label className="ml-cat-field">
            <span>Product *</span>
            <select
              value={productId}
              onChange={(event) => {
                const id = event.target.value;
                setProductId(id);
                void loadVariants(id);
              }}
            >
              <option value="">Choose product</option>
              {products.map((item) => {
                const product = item.product || item;
                return (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                );
              })}
            </select>
          </label>

          {selectedProduct && (
            <label className="ml-cat-field">
              <span>Product variant / SKU *</span>
              <select
                value={variantId}
                onChange={(event) => setVariantId(event.target.value)}
              >
                <option value="">
                  {loadingVariants ? "Loading variants..." : "Choose variant"}
                </option>
                {variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name} ({variant.sku})
                  </option>
                ))}
              </select>
            </label>
          )}

          {field("Supplier name *", "supplierName", "Supplier or company name")}
          {field("Quoted amount *", "quotedAmount", "Example: 4700", "number")}
          {field("Currency code *", "currencyCode", "AED, SAR, USD")}
          {field("USD equivalent *", "usdEquivalent", "Example: 1280", "number")}
          {field("Quote date *", "quoteDate", "", "date")}
          {field("Valid until (optional)", "validUntil", "", "date")}
          {field("Source reference (optional)", "sourceReference", "Quote number or reference")}
          {field("Source URL (optional)", "sourceUrl", "https://")}

          <label className="ml-cat-field ml-cat-full">
            <span>Internal notes</span>
            <textarea
              rows={3}
              value={form.notes}
              placeholder="Supplier terms, availability or other internal details"
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </label>
        </div>

        <button disabled={saving || !variantId} onClick={() => void submitQuote()}>
          {saving ? "Saving quotation..." : "Save supplier quotation"}
        </button>
      </div>

      <div className="ml-cat-panel">
        <h3>Supplier quotation history</h3>
        <p className="ml-cat-hint">
          {variantId
            ? `Quotation history for ${variants.find((item) => item.id === variantId)?.sku || "selected variant"}`
            : "Select a product and variant to view its supplier quotation history."}
        </p>

        {loadingQuotes && <p>Loading quotation history...</p>}

        {!loadingQuotes && quotes.map((quote) => (
          <div className="ml-cat-list-row" key={quote.id}>
            <div>
              <strong>{quote.supplierName}</strong>
              <small>
                {quote.quotedAmount} {quote.currencyCode} · USD equivalent: {quote.usdEquivalent} USDT
              </small>
              <small>
                Quote date: {quote.quoteDate}
                {quote.validUntil ? ` · Valid until: ${quote.validUntil}` : ""}
              </small>
              {quote.sourceReference && <small>Reference: {quote.sourceReference}</small>}
              {quote.sourceUrl && (
                <small>
                  <a href={quote.sourceUrl} target="_blank" rel="noreferrer">Open source</a>
                </small>
              )}
              {quote.notes && <small>{quote.notes}</small>}
            </div>
          </div>
        ))}

        {!loadingQuotes && variantId && !quotes.length && (
          <p>No supplier quotations recorded for this variant yet.</p>
        )}
      </div>
    </div>
  );
}

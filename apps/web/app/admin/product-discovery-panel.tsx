"use client";

import { useState } from "react";

type Category = {
  id: string;
  name?: string;
  status?: string;
};

type ProductResult = {
  title: string;
  url: string;
  description: string;
  engine: string;
};

type ComparisonSource = {
  url: string;
  title: string;
  engine: string;
  status: "collected" | "unavailable";
  product: Record<string, unknown> | null;
};

type ImageResult = {
  title: string;
  imageUrl: string;
  pageUrl: string;
  description: string;
  source: string;
  thumbnail: string | null;
  creator?: string;
  licenseName?: string;
  licenseUrl?: string;
  attributionText?: string;
  commercialUseStatus?: string;
};

type SelectedProduct = ProductResult & {
  productName: string;
  categoryName: string;
  brandName: string;
  variantName: string;
  sku: string;
  imageUrl?: string;
  imageSourceUrl?: string;
  imageAltText?: string;
  imageCreator?: string;
  imageLicenseName?: string;
  imageLicenseUrl?: string;
  imageAttributionText?: string;
  specifications?: Record<string, string>;
};

type Props = {
  categories: Category[];
  request: (
    path: string,
    method?: string,
    body?: unknown,
  ) => Promise<any>;
};

const MARKETS = [
  ["US", "United States"],
  ["GB", "United Kingdom"],
  ["AE", "United Arab Emirates"],
  ["SA", "Saudi Arabia"],
  ["BH", "Bahrain"],
  ["KW", "Kuwait"],
  ["OM", "Oman"],
  ["QA", "Qatar"],
];

export default function ProductDiscoveryPanel({
  categories,
  request,
}: Props) {
  const [query, setQuery] = useState("");
  const [market, setMarket] = useState("US");
  const [mode, setMode] = useState("both");

  const [products, setProducts] = useState<ProductResult[]>([]);
  const [images, setImages] = useState<ImageResult[]>([]);
  const [selected, setSelected] = useState<SelectedProduct[]>([]);

  const [loading, setLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [collectingUrl, setCollectingUrl] = useState("");
  const [comparisonUrls, setComparisonUrls] = useState("");
  const [comparisonSources, setComparisonSources] = useState<ComparisonSource[]>([]);

  const [preview, setPreview] = useState<any>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const activeCategories = categories.filter(
  (item) =>
    Boolean(item.name?.trim()) &&
    (item.status === undefined || item.status === "active"),
);

  async function search() {
    if (query.trim().length < 2) {
      setError("Enter at least 2 characters to search.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");
    setPreview(null);
    setSelected([]);
    setComparisonSources([]);

    try {
      const result = await request(
        "/admin/catalogue/discovery/search",
        "POST",
        {
          query: query.trim(),
          market,
          mode,
        },
      );

      setProducts(result.products || []);
      setImages(result.images || []);

      if (
        !(result.products || []).length &&
        !(result.images || []).length
      ) {
        setMessage("No results were returned. Try another search phrase.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Product search failed.",
      );
    } finally {
      setLoading(false);
    }
  }

  function toggleProduct(product: ProductResult) {
    setPreview(null);
    setSelected((current) => {
      const exists = current.some((item) => item.url === product.url);

      if (exists) {
        return current.filter((item) => item.url !== product.url);
      }

      return [
        ...current,
        {
          ...product,
          productName: product.title,
          categoryName: "",
          brandName: "",
          variantName: "",
          sku: "",
        },
      ];
    });
  }

  async function collectProduct(product: ProductResult) {
    setCollectingUrl(product.url);
    setError("");
    setMessage("");
    setPreview(null);
    setComparisonSources([]);

    const additionalSources = comparisonUrls
      .split(/\r?\n/)
      .map((url) => url.trim())
      .filter(Boolean)
      .slice(0, 5)
      .map((url) => ({
        url,
        title: url,
        engine: "Manual source",
      }));

    const skuSource = String(product.title || "PRODUCT");
    const skuBase =
      skuSource
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 24) || "PRODUCT";

    const hash = Array.from(product.url)
      .reduce(
        (value, character) =>
          ((value * 31) + character.charCodeAt(0)) >>> 0,
        7,
      )
      .toString(36)
      .toUpperCase()
      .slice(-6);

    const generatedSku = `ML-${skuBase}-${hash}`;

    // Keep the search result even if the source website blocks collection.
    setSelected((current) => {
      const existing = current.find((item) => item.url === product.url);

      if (existing) {
        return current.map((item) =>
          item.url === product.url
            ? {
                ...item,
                productName: item.productName || product.title,
                description: item.description || product.description,
                sku: item.sku || generatedSku,
              }
            : item,
        );
      }

      return [
        ...current,
        {
          ...product,
          productName: product.title,
          categoryName: "",
          brandName: "",
          variantName: "",
          sku: generatedSku,
        },
      ];
    });

    try {
      const result = await request(
        "/admin/catalogue/discovery/collect",
        "POST",
        {
          url: product.url,
          market,
          sources: additionalSources,
        },
      );

      setComparisonSources(
        Array.isArray(result?.sources) ? result.sources : [],
      );

      const data = result?.product || {};
      const collectedName = data.productName || product.title;

      const categoryText = [
        collectedName,
        data.description || product.description || "",
      ].join(" ").toLowerCase();

      const matchedCategory = activeCategories.find((category) => {
        const name = category.name?.trim().toLowerCase();
        return Boolean(name && categoryText.includes(name));
      });

      setSelected((current) =>
        current.map((item) =>
          item.url === product.url
            ? {
                ...item,
                productName: collectedName,
                categoryName:
                  item.categoryName || matchedCategory?.name || "",
                brandName: data.brand || item.brandName,
                variantName: data.model || item.variantName,
                sku: item.sku || generatedSku,
                description: data.description || item.description,
                specifications:
                  data.specifications &&
                  typeof data.specifications === "object" &&
                  !Array.isArray(data.specifications)
                    ? data.specifications
                    : item.specifications,
              }
            : item,
        ),
      );

      const details = [
        data.model ? `Model: ${data.model}` : "",
        data.mpn ? `Manufacturer part number: ${data.mpn}` : "",
        data.sku ? `Source SKU: ${data.sku}` : "",
        data.gtin ? `GTIN: ${data.gtin}` : "",
        data.publicRetailPrice
          ? `Public retail reference: ${data.publicRetailPrice} ${data.currency || ""}`
          : "",
      ].filter(Boolean);

      setMessage(
        `Product details collected where available. Internal MercaLoop SKU: ${generatedSku}. ${
          details.length
            ? details.join(" | ")
            : "Additional details may need review."
        }`,
      );
    } catch (err) {
      const reason =
        err instanceof Error
          ? err.message
          : "The source page could not be accessed.";

      setMessage(
        `Product kept in your selection with internal MercaLoop SKU ${generatedSku}. Automatic detail collection was unavailable: ${reason} You can review the available search information.`,
      );
    } finally {
      setCollectingUrl("");
    }
  }
  function updateSelected(
    url: string,
    field: keyof SelectedProduct,
    value: string,
  ) {
    setPreview(null);
    setSelected((current) =>
      current.map((item) =>
        item.url === url ? { ...item, [field]: value } : item,
      ),
    );
  }

  async function validateSelection() {
    if (!selected.length) {
      setError("Select at least one product first.");
      return;
    }

    const incomplete = selected.some(
      (item) =>
        !item.productName.trim() ||
        !item.categoryName ||
        !item.variantName.trim() ||
        !item.sku.trim(),
    );

    if (incomplete) {
      setError(
        "Complete the product name, category, model/variant and SKU for every selected product.",
      );
      return;
    }

    setPreviewLoading(true);
    setError("");
    setMessage("");
    setPreview(null);

    try {
      const rows = selected.map((item) => ({
        product_name: item.productName.trim(),
        category_name: item.categoryName,
        brand_name: item.brandName.trim(),
        variant_name: item.variantName.trim(),
        variant_sku: item.sku.trim(),
        short_description: item.description,
        variant_attributes: item.specifications || {},
        image_url: item.imageUrl || "",
        image_alt_text: item.imageAltText || item.productName,
        image_source_url: item.imageSourceUrl || "",
        image_creator: item.imageCreator || "",
        image_license_name: item.imageLicenseName || "",
        image_license_url: item.imageLicenseUrl || "",
        image_attribution_text: item.imageAttributionText || "",
      }));

      const result = await request(
        "/admin/catalogue/import/preview-rows",
        "POST",
        { rows },
      );

      setPreview(result);

      if (result.valid) {
        setMessage(
          "Validation successful. Review the summary before confirming the import.",
        );
      } else {
        setError("Some rows need correction. Review the validation issues.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Import validation failed.",
      );
    } finally {
      setPreviewLoading(false);
    }
  }

  async function confirmImport() {
    if (!preview?.valid || !Array.isArray(preview.rows)) {
      setError("A valid import preview is required.");
      return;
    }

    const accepted = window.confirm(
      "Import these products into MercaLoop as Draft products? No products will be published automatically.",
    );

    if (!accepted) return;

    setConfirmLoading(true);
    setError("");

    try {
      const result = await request(
        "/admin/catalogue/import/confirm",
        "POST",
        { rows: preview.rows },
      );

      setMessage(
        result?.message ||
          "Import completed. Review the new Draft products in Products.",
      );

      setSelected([]);
      setPreview(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Product import failed.",
      );
    } finally {
      setConfirmLoading(false);
    }
  }

  const panelStyle: React.CSSProperties = {
    background: "#17221c",
    border: "1px solid #35443a",
    borderRadius: 14,
    padding: 18,
    color: "#f5f5ed",
  };

  const fieldStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    borderRadius: 8,
    border: "1px solid #526052",
    background: "#101713",
    color: "#f5f5ed",
    minWidth: 0,
  };

  const buttonStyle: React.CSSProperties = {
    padding: "10px 16px",
    borderRadius: 8,
    border: "1px solid #526052",
    background: "#c8f169",
    color: "#101713",
    fontWeight: 700,
    cursor: "pointer",
  };

  return (
    <div style={{ display: "grid", gap: 20, color: "#f5f5ed" }}>
      <section style={panelStyle}>
        <div style={{ color: "#c8f169", fontSize: 12, fontWeight: 800 }}>
          MERCALOOP PRODUCT DISCOVERY
        </div>

        <h2 style={{ margin: "8px 0", fontSize: 24 }}>
          Discover products and images
        </h2>

        <p style={{ color: "#bdc8be", marginBottom: 18 }}>
          Search product information and image references from multiple
          search engines for your target markets.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 12,
          }}
        >
          <label>
            <span>Product search</span>
            <input
              style={fieldStyle}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void search();
              }}
              placeholder="e.g. Apple iPhone 17 Pro Max"
            />
          </label>

          <label>
            <span>Target market</span>
            <select
              style={fieldStyle}
              value={market}
              onChange={(event) => setMarket(event.target.value)}
            >
              {MARKETS.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>Search type</span>
            <select
              style={fieldStyle}
              value={mode}
              onChange={(event) => setMode(event.target.value)}
            >
              <option value="both">Products and images</option>
              <option value="products">Products only</option>
              <option value="images">Images only</option>
            </select>
          </label>
        </div>

        <button
          style={{ ...buttonStyle, marginTop: 16 }}
          onClick={() => void search()}
          disabled={loading}
        >
          {loading ? "Searching..." : "Search products"}
        </button>

        <div style={{ marginTop: 20 }}>
          <label>
            <span style={{ display: "block", marginBottom: 8 }}>
              Additional comparison source URLs (up to 5)
            </span>
            <textarea
              style={{
                ...fieldStyle,
                minHeight: 105,
                resize: "vertical",
              }}
              value={comparisonUrls}
              onChange={(event) => setComparisonUrls(event.target.value)}
              placeholder={"Paste one product URL per line.\nhttps://example.com/product-one\nhttps://example.com/product-two"}
            />
          </label>
          <p style={{ color: "#a6b4a8", fontSize: 12, marginTop: 6 }}>
            These sources will be collected separately when you select
            "Collect details & select". The first search result remains
            the primary import candidate.
          </p>
        </div>
      </section>

      {error && (
        <div
          style={{
            ...panelStyle,
            borderColor: "#a94c4c",
            color: "#ffb5a9",
          }}
        >
          {error}
        </div>
      )}

      {message && (
        <div
          style={{
            ...panelStyle,
            borderColor: "#718e48",
            color: "#c8f169",
          }}
        >
          {message}
        </div>
      )}

      {comparisonSources.length > 0 && (
        <section style={panelStyle}>
          <h3 style={{ fontSize: 19, marginBottom: 8 }}>
            Independent source comparison ({comparisonSources.length})
          </h3>
          <p style={{ color: "#bdc8be", fontSize: 13, marginBottom: 16 }}>
            Each source is displayed independently. Specifications are
            not combined, and only the primary source supplies import data.
          </p>

          <div style={{ display: "grid", gap: 14 }}>
            {comparisonSources.map((source, index) => (
              <div
                key={`${source.url}-${index}`}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  border: "1px solid #405044",
                  background: "#101713",
                  minWidth: 0,
                }}
              >
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 8,
                }}>
                  <strong>
                    {index === 0 ? "Primary source" : `Comparison source ${index}`}
                  </strong>
                  <span style={{
                    color: source.status === "collected" ? "#c8f169" : "#ffb5a9",
                    fontSize: 12,
                    fontWeight: 700,
                  }}>
                    {source.status === "collected" ? "Collected" : "Unavailable"}
                  </span>
                </div>

                <p style={{ fontSize: 13, marginTop: 8 }}>
                  {source.title || "Product source"}
                </p>

                <p style={{
                  color: "#a6b4a8",
                  fontSize: 12,
                  overflowWrap: "anywhere",
                  marginTop: 6,
                }}>
                  {source.url}
                </p>

                {source.url && (
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "#c8f169", fontSize: 12 }}
                  >
                    Open original source
                  </a>
                )}

                {source.product && (
                  <div style={{
                    marginTop: 12,
                    display: "grid",
                    gap: 8,
                  }}>
                    {Object.entries(source.product).map(([key, value]) => (
                      <div
                        key={key}
                        style={{
                          borderTop: "1px solid #35443a",
                          paddingTop: 8,
                          display: "grid",
                          gridTemplateColumns: "minmax(110px, 0.7fr) minmax(0, 1.5fr)",
                          gap: 10,
                        }}
                      >
                        <strong style={{
                          color: "#c8f169",
                          fontSize: 12,
                          overflowWrap: "anywhere",
                        }}>
                          {key}
                        </strong>
                        <span style={{
                          color: "#e2e9e1",
                          fontSize: 12,
                          whiteSpace: "pre-wrap",
                          overflowWrap: "anywhere",
                        }}>
                          {value === null || value === undefined
                            ? "Not available"
                            : typeof value === "object"
                              ? JSON.stringify(value, null, 2)
                              : String(value)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {!source.product && (
                  <p style={{
                    color: "#ffb5a9",
                    fontSize: 12,
                    marginTop: 12,
                  }}>
                    Details could not be collected from this source.
                    No specifications have been assumed.
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {products.length > 0 && (
        <section style={panelStyle}>
          <h3 style={{ fontSize: 19, marginBottom: 14 }}>
            Product results ({products.length})
          </h3>

          <div style={{ display: "grid", gap: 12 }}>
            {products.map((product) => {
              const isSelected = selected.some(
                (item) => item.url === product.url,
              );

              return (
                <div
                  key={product.url}
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    border: "1px solid #405044",
                    background: "#101713",
                  }}
                >
                  <strong>{product.title || "Untitled result"}</strong>

                  <p style={{ color: "#bdc8be", margin: "8px 0" }}>
                    {product.description || "No description provided."}
                  </p>

                  <p style={{ fontSize: 12, color: "#a6b4a8" }}>
                    Search engine: {product.engine || "Not specified"}
                  </p>

                  <a
                    href={product.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: "#c8f169", fontSize: 13 }}
                  >
                    Open original source
                  </a>

                  <div>
                    <button
                      style={{ ...buttonStyle, marginTop: 12 }}
                      onClick={() => toggleProduct(product)}
                    >
                      {isSelected ? "Remove selection" : "Select product"}
                    </button>

                    <button
                      style={{
                        ...buttonStyle,
                        marginTop: 8,
                        background: "#c8f169",
                        color: "#101713",
                      }}
                      onClick={() => void collectProduct(product)}
                      disabled={Boolean(collectingUrl)}
                    >
                      {collectingUrl === product.url
                        ? "Collecting details..."
                        : "Collect details & select"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {images.length > 0 && (
        <section style={panelStyle}>
          <h3 style={{ fontSize: 19, marginBottom: 14 }}>
            Image references ({images.length})
          </h3>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
              gap: 12,
            }}
          >
            {images.map((item, index) => (
              <div
                key={`${item.imageUrl}-${index}`}
                style={{
                  background: "#101713",
                  border: "1px solid #405044",
                  borderRadius: 10,
                  padding: 10,
                  minWidth: 0,
                }}
              >
                {item.thumbnail || item.imageUrl ? (
                  <a
                    href={item.pageUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img
                      src={item.thumbnail || item.imageUrl}
                      alt={item.title || "Product image result"}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      style={{
                        width: "100%",
                        height: 130,
                        objectFit: "contain",
                        background: "#f5f5ed",
                        borderRadius: 6,
                      }}
                    />
                  </a>
                ) : null}

                <p style={{ fontSize: 12, marginTop: 8 }}>
                  {item.title || "Image result"}
                </p>

                <a
                  href={item.pageUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "#c8f169", fontSize: 12 }}
                >
                  View source page
                </a>
              </div>
            ))}
          </div>

          <p style={{ color: "#bdc8be", fontSize: 12, marginTop: 14 }}>
            These are external image references only. They have not been
            downloaded or added to MercaLoop. Check image ownership and
            reuse permission before using them.
          </p>
        </section>
      )}

      {selected.length > 0 && (
        <section style={panelStyle}>
          <h3 style={{ fontSize: 19 }}>
            Prepare selected products ({selected.length})
          </h3>

          <p style={{ color: "#bdc8be", margin: "8px 0 16px" }}>
            Product details are collected from the original source when available.
            Generated ML- SKUs are internal MercaLoop identifiers. Review all
            collected information before importing.
          </p>

          <div style={{ display: "grid", gap: 16 }}>
            {selected.map((item) => (
              <div
                key={item.url}
                style={{
                  border: "1px solid #405044",
                  borderRadius: 10,
                  padding: 14,
                  display: "grid",
                  gap: 10,
                }}
              >
                <strong>{item.title}</strong>

                <label>
                  Selected product image
                  <select
                    style={fieldStyle}
                    value={item.imageUrl || ""}
                    onChange={(event) => {
                      const chosenUrl = event.target.value;
                      const chosenImage = images.find(
                        (image) => image.imageUrl === chosenUrl,
                      );

                      setPreview(null);
                      setSelected((current) =>
                        current.map((product) =>
                          product.url === item.url
                            ? {
                                ...product,
                                imageUrl: chosenUrl,
                                imageSourceUrl: chosenImage?.pageUrl || "",
                                imageAltText: chosenImage?.title || product.productName,
                                imageCreator: chosenImage?.creator || "",
                                imageLicenseName: chosenImage?.licenseName || "",
                                imageLicenseUrl: chosenImage?.licenseUrl || "",
                                imageAttributionText: chosenImage?.attributionText || "",
                              }
                            : product,
                        ),
                      );
                    }}
                  >
                    <option value="">No image selected</option>
                    {images
                      .filter((image) => /^https:\/\//i.test(image.imageUrl))
                      .map((image, index) => (
                        <option
                          key={`${image.imageUrl}-${index}`}
                          value={image.imageUrl}
                        >
                          {image.title || `Image ${index + 1}`} — {image.source}
                        </option>
                      ))}
                  </select>
                </label>

                {item.imageUrl && (
                  <div style={{ display: "grid", gap: 8 }}>
                    <img
                      src={item.imageUrl}
                      alt={item.imageAltText || item.productName}
                      style={{
                        width: 150,
                        height: 120,
                        objectFit: "contain",
                        background: "#ffffff",
                        borderRadius: 8,
                      }}
                    />
                    {item.imageSourceUrl && (
                      <a
                        href={item.imageSourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "#c8f169", fontSize: 13 }}
                      >
                        Open original image source page
                      </a>
                    )}
                  </div>
                )}

                <div
                  style={{
                    border: "1px solid #405044",
                    borderRadius: 8,
                    padding: 12,
                    background: "#17231b",
                  }}
                >
                  <strong>Collected specifications</strong>

                  {item.specifications &&
                  Object.keys(item.specifications).length > 0 ? (
                    <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                      {Object.entries(item.specifications).map(
                        ([name, value]) => (
                          <div
                            key={name}
                            style={{
                              display: "grid",
                              gridTemplateColumns: "1fr 1fr",
                              gap: 10,
                              borderBottom: "1px solid #405044",
                              paddingBottom: 6,
                            }}
                          >
                            <span style={{ color: "#bdc8be" }}>{name}</span>
                            <span>{String(value)}</span>
                          </div>
                        ),
                      )}
                    </div>
                  ) : (
                    <p style={{ color: "#bdc8be", margin: "8px 0 0" }}>
                      No structured specifications were extracted from the
                      original source.
                    </p>
                  )}
                </div>

                <label>
                  Product name *
                  <input
                    style={fieldStyle}
                    value={item.productName}
                    onChange={(event) =>
                      updateSelected(item.url, "productName", event.target.value)
                    }
                  />
                </label>

                <label>
                  Category *
                  <select
                    style={fieldStyle}
                    value={item.categoryName}
                    onChange={(event) =>
                      updateSelected(item.url, "categoryName", event.target.value)
                    }
                  >
                    <option value="">Select a category</option>
                    {activeCategories.map((category) => (
                      <option key={category.id} value={category.name}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Brand
                  <input
                    style={fieldStyle}
                    value={item.brandName}
                    onChange={(event) =>
                      updateSelected(item.url, "brandName", event.target.value)
                    }
                    placeholder="e.g. Apple"
                  />
                </label>

                <label>
                  Model / Variant *
                  <input
                    style={fieldStyle}
                    value={item.variantName}
                    onChange={(event) =>
                      updateSelected(item.url, "variantName", event.target.value)
                    }
                    placeholder="Enter the exact model or variant"
                  />
                </label>

                <label>
                  Your unique SKU *
                  <input
                    style={fieldStyle}
                    value={item.sku}
                    onChange={(event) =>
                      updateSelected(item.url, "sku", event.target.value)
                    }
                    placeholder="Enter your MercaLoop SKU"
                  />
                </label>

                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: "#c8f169", fontSize: 13 }}
                >
                  Recheck original product source
                </a>
              </div>
            ))}
          </div>

          <p style={{ color: "#bdc8be", fontSize: 12, marginTop: 14 }}>
            No country wholesale price or retail price is included.
            Supplier costs are not accessed or modified.
          </p>

          <button
            style={{ ...buttonStyle, marginTop: 14 }}
            onClick={() => void validateSelection()}
            disabled={previewLoading}
          >
            {previewLoading ? "Validating..." : "Validate selected products"}
          </button>
        </section>
      )}

      {preview && (
        <section style={panelStyle}>
          <h3 style={{ fontSize: 19 }}>Import validation</h3>

          <p>
            Status: <strong>{preview.valid ? "Valid" : "Needs correction"}</strong>
          </p>

          {preview.summary && (
            <pre
              style={{
                whiteSpace: "pre-wrap",
                color: "#cbd7ca",
                fontSize: 13,
              }}
            >
              {JSON.stringify(preview.summary, null, 2)}
            </pre>
          )}

          {Array.isArray(preview.issues) && preview.issues.length > 0 && (
            <ul style={{ color: "#ffb5a9", paddingLeft: 20 }}>
              {preview.issues.map((issue: any, index: number) => (
                <li key={index}>
                  Row {issue.row}: {issue.field} — {issue.message}
                </li>
              ))}
            </ul>
          )}

          {preview.valid && (
            <button
              style={{ ...buttonStyle, marginTop: 14 }}
              onClick={() => void confirmImport()}
              disabled={confirmLoading}
            >
              {confirmLoading ? "Importing..." : "Confirm import as Draft"}
            </button>
          )}
        </section>
      )}
    </div>
  );
}

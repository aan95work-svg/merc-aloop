
"use client";

import { useCallback, useEffect, useState } from "react";
import { adminSupabase } from "../../src/lib/supabase";
import SupplierCostsPanel from "./supplier-costs-panel";
import ProductDiscoveryPanel from "./product-discovery-panel";

type Row = {
  id: string;
  [key: string]: any;
};

type Props = {
  getAccessToken: () => Promise<string>;
};

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

function makeSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Converts simple lines such as:
// Colour: Black
// Material: Aluminium
// into an object for the existing API.
function linesToObject(value: string) {
  const result: Record<string, string> = {};

  for (const line of value.split("\n")) {
    const separator = line.indexOf(":");

    if (separator === -1) continue;

    const key = line.slice(0, separator).trim();
    const val = line.slice(separator + 1).trim();

    if (key && val) result[key] = val;
  }

  return result;
}

function objectToLines(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return "";
  }

  return Object.entries(value as Record<string, unknown>)
    .map(([key, val]) => `${key}: ${String(val)}`)
    .join("\n");
}

const emptyCategory = {
  name: "",
  slug: "",
  parentCategoryId: "",
  description: "",
  imageUrl: "",
  sortOrder: "0",
  status: "active",
};

const emptyBrand = {
  name: "",
  slug: "",
  description: "",
  logoUrl: "",
  isActive: true,
};

const emptyProduct = {
  name: "",
  slug: "",
  categoryId: "",
  brandId: "",
  shortDescription: "",
  description: "",
  status: "draft",
  specifications: "",
};

const emptyVariant = {
  sku: "",
  name: "",
  attributesText: "",
  isDefault: false,
  status: "active",
  sortOrder: "0",
};

const emptyPrice = {
  countryId: "",
  priceUsdt: "",
  effectiveFrom: "",
  internalNotes: "",
};

export default function CatalogueManagement({
  getAccessToken,
}: Props) {
  const [tab, setTab] = useState("products");

  const [categories, setCategories] = useState<Row[]>([]);
  const [brands, setBrands] = useState<Row[]>([]);
  const [products, setProducts] = useState<Row[]>([]);
  const [countries, setCountries] = useState<Row[]>([]);
  const [variants, setVariants] = useState<Row[]>([]);
  const [prices, setPrices] = useState<Row[]>([]);

  const [categoryForm, setCategoryForm] = useState<any>(emptyCategory);
  const [brandForm, setBrandForm] = useState<any>(emptyBrand);
  const [productForm, setProductForm] = useState<any>(emptyProduct);
  const [productImageFile, setProductImageFile] = useState<File | null>(null);
const [productImagePreview, setProductImagePreview] = useState("");

  const [variantForm, setVariantForm] = useState<any>(emptyVariant);
  const [priceForm, setPriceForm] = useState<any>(emptyPrice);

  const [editingCategory, setEditingCategory] = useState("");
  const [editingBrand, setEditingBrand] = useState("");
  const [editingProduct, setEditingProduct] = useState("");
  const [editingVariant, setEditingVariant] = useState("");

  const [selectedProduct, setSelectedProduct] = useState<Row | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<Row | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const request = useCallback(
    async (path: string, method = "GET", body?: unknown) => {
      const token = await getAccessToken();

      const response = await fetch(`${API_URL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        cache: "no-store",
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.message ||
            data?.error ||
            `Request failed (${response.status})`,
        );
      }

      return data;
    },
    [getAccessToken],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [
        categoryData,
        brandData,
        productData,
        countryData,
      ] = await Promise.all([
        request("/admin/catalogue/categories"),
        request("/admin/catalogue/brands"),
        request("/admin/catalogue/products"),
        request("/admin/catalogue/countries"),
      ]);

      setCategories(categoryData);
      setBrands(brandData);
      setProducts(productData);
      setCountries(countryData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load catalogue.",
      );
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);
  useEffect(() => {
  if (!productImageFile) {
    setProductImagePreview("");
    return;
  }

  const previewUrl = URL.createObjectURL(productImageFile);
  setProductImagePreview(previewUrl);

  return () => URL.revokeObjectURL(previewUrl);
}, [productImageFile]);

  async function reviewProductImage(
    imageId: string,
    commercialUseStatus: "approved" | "rejected",
  ) {
    setSaving(true);
    setError("");
    setMessage("");

    try {
      await request(
        `/admin/catalogue/images/${imageId}/rights`,
        "PATCH",
        { commercialUseStatus },
      );

      notify(
        commercialUseStatus === "approved"
          ? "Image approved for commercial use."
          : "Image rejected and kept out of the public catalogue.",
      );

      await loadAll();
    } catch (err) {
      fail(err);
    } finally {
      setSaving(false);
    }
  }

  async function loadVariants(productId: string) {
    try {
      const data = await request(
        `/admin/catalogue/products/${productId}/variants`,
      );

      setVariants(data);
      setSelectedVariant(null);
      setPrices([]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load variants.",
      );
    }
  }

  async function loadPrices(variantId: string) {
    try {
      const data = await request(
        `/admin/catalogue/variants/${variantId}/prices`,
      );

      setPrices(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load prices.",
      );
    }
  }

  function notify(text: string) {
    setMessage(text);
    setError("");
  }

  function fail(err: unknown) {
    setError(err instanceof Error ? err.message : "Something went wrong.");
    setMessage("");
  }

  async function save(
    path: string,
    method: string,
    body: unknown,
    successText: string,
  ) {
    setSaving(true);
    setError("");
    setMessage("");

    try {
      await request(path, method, body);
      notify(successText);
      await loadAll();
      return true;
    } catch (err) {
      fail(err);
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function submitCategory() {
    if (!categoryForm.name.trim()) {
      fail(new Error("Enter a category name."));
      return;
    }

    const editing = Boolean(editingCategory);

    const ok = await save(
      editing
        ? `/admin/catalogue/categories/${editingCategory}`
        : "/admin/catalogue/categories",
      editing ? "PATCH" : "POST",
      {
        ...categoryForm,
        slug: makeSlug(categoryForm.name),
        parentCategoryId: categoryForm.parentCategoryId || null,
        imageUrl: categoryForm.imageUrl || null,
        sortOrder: Number(categoryForm.sortOrder),
      },
      editing ? "Category updated." : "Category created.",
    );

    if (ok) {
      setCategoryForm(emptyCategory);
      setEditingCategory("");
    }
  }

  async function deleteBrand(item: (typeof brands)[number]) {
    if (!window.confirm(`Delete brand "${item.name}"? Products using it will remain, but their brand association will be cleared.`)) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await request(`/admin/catalogue/brands/${item.id}`, "DELETE");
      setMessage("Brand deleted successfully.");
      await loadAll();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not delete brand.");
    } finally {
      setSaving(false);
    }
  }

  async function archiveProduct(item: (typeof visibleProducts)[number]) {
    const product = item.product || item;

    if (!window.confirm(`Archive "${product.name}"? It will no longer be available as an active product.`)) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await request(`/admin/catalogue/products/${product.id}/archive`, "PATCH");
      setMessage("Product archived successfully.");
      await loadAll();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not archive product.");
    } finally {
      setSaving(false);
    }
  }
  async function submitBrand() {
    if (!brandForm.name.trim()) {
      fail(new Error("Enter a brand name."));
      return;
    }

    const editing = Boolean(editingBrand);

    const body = {
      name: brandForm.name.trim(),
      slug: makeSlug(brandForm.name),
      description: brandForm.description || null,
      logoUrl: brandForm.logoUrl || null,
      isActive: brandForm.isActive,
    };

    const ok = await save(
      editing
        ? `/admin/catalogue/brands/${editingBrand}`
        : "/admin/catalogue/brands",
      editing ? "PATCH" : "POST",
      body,
      editing ? "Brand updated." : "Brand created.",
    );

    if (ok) {
      setBrandForm(emptyBrand);
      setEditingBrand("");
    }
  }


  async function submitProduct() {
    if (!productForm.name.trim()) {
      fail(new Error("Enter a product name."));
      return;
    }

    if (!productForm.categoryId) {
      fail(new Error("Select a product category."));
      return;
    }

    if (productImageFile) {
      const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
      ];

      if (!allowedTypes.includes(productImageFile.type)) {
        fail(new Error("Choose a JPG, PNG or WebP image."));
        return;
      }

      if (productImageFile.size > 5 * 1024 * 1024) {
        fail(new Error("Product image must be 5 MB or smaller."));
        return;
      }
    }

    const editing = Boolean(editingProduct);

    const body = {
      name: productForm.name.trim(),
      slug: makeSlug(productForm.name),
      categoryId: productForm.categoryId,
      brandId: productForm.brandId || null,
      shortDescription: productForm.shortDescription || null,
      description: productForm.description || null,
      status: productForm.status,
      metadata: linesToObject(productForm.specifications),
    };

    let uploadedPath = "";

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const savedProduct = await request(
        editing
          ? `/admin/catalogue/products/${editingProduct}`
          : "/admin/catalogue/products",
        editing ? "PATCH" : "POST",
        body,
      );

      const productId = editingProduct || savedProduct?.id;

      if (!productId) {
        throw new Error(
          "Product was saved, but the API did not return its ID.",
        );
      }

      // Preserve the product ID if image upload needs to be retried.
      setEditingProduct(productId);

      if (productImageFile) {
        const extensionByType: Record<string, string> = {
          "image/jpeg": "jpg",
          "image/png": "png",
          "image/webp": "webp",
        };

        const extension = extensionByType[productImageFile.type];

        const { data: authData, error: authError } =
  await adminSupabase.auth.getUser();

if (authError || !authData.user) {
  throw new Error("Admin authentication is required to upload images.");
}

uploadedPath =
  `${authData.user.id}/${productId}/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await adminSupabase.storage
          .from("product-images")
          .upload(uploadedPath, productImageFile, {
            cacheControl: "3600",
            contentType: productImageFile.type,
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`Image upload failed: ${uploadError.message}`);
        }

        const { data: publicUrlData } = adminSupabase.storage
          .from("product-images")
          .getPublicUrl(uploadedPath);

        await request(
          `/admin/catalogue/products/${productId}/images`,
          "POST",
          {
            imageUrl: publicUrlData.publicUrl,
            altText: productForm.name.trim(),
            sortOrder: 0,
          },
        );
      }

      notify(
        productImageFile
          ? editing
            ? "Product updated and image uploaded."
            : "Product created and image uploaded."
          : editing
            ? "Product updated."
            : "Product created.",
      );

      setProductForm(emptyProduct);
      setEditingProduct("");
      setProductImageFile(null);


      await loadAll();
    } catch (err) {
      // Remove an uploaded file if saving its database record failed.
      if (uploadedPath) {
        await adminSupabase.storage
          .from("product-images")
          .remove([uploadedPath]);
      }

      fail(err);
    } finally {
      setSaving(false);
    }
  }


  async function submitVariant() {
    if (!selectedProduct) {
      fail(new Error("Select a product first."));
      return;
    }

    if (!variantForm.sku.trim() || !variantForm.name.trim()) {
      fail(new Error("Enter both SKU and variant name."));
      return;
    }

    const editing = Boolean(editingVariant);

    const body = {
      sku: variantForm.sku.trim(),
      name: variantForm.name.trim(),
      attributes: linesToObject(variantForm.attributesText),
      isDefault: variantForm.isDefault,
      status: variantForm.status,
      sortOrder: Number(variantForm.sortOrder),
    };

    const ok = await save(
      editing
        ? `/admin/catalogue/variants/${editingVariant}`
        : `/admin/catalogue/products/${selectedProduct.id}/variants`,
      editing ? "PATCH" : "POST",
      body,
      editing ? "Variant updated." : "Variant created.",
    );

    if (ok) {
      setVariantForm(emptyVariant);
      setEditingVariant("");
      await loadVariants(selectedProduct.id);
    }
  }

  async function submitPrice() {
    if (!selectedVariant) {
      fail(new Error("Select a variant first."));
      return;
    }

    if (!priceForm.countryId || !priceForm.priceUsdt.trim()) {
      fail(new Error("Select a country and enter the wholesale price."));
      return;
    }

    const price = Number(priceForm.priceUsdt);

    if (!Number.isFinite(price) || price <= 0) {
      fail(new Error("Enter a valid wholesale price greater than zero."));
      return;
    }

    const ok = await save(
      `/admin/catalogue/variants/${selectedVariant.id}/prices`,
      "POST",
      {
        ...priceForm,
        effectiveFrom: priceForm.effectiveFrom || undefined,
      },
      "Country wholesale price saved.",
    );

    if (ok) {
      setPriceForm(emptyPrice);
      await loadPrices(selectedVariant.id);
    }
  }

  function editCategory(item: Row) {
    setCategoryForm({
      name: item.name || "",
      slug: item.slug || "",
      parentCategoryId: item.parentCategoryId || "",
      description: item.description || "",
      imageUrl: item.imageUrl || "",
      sortOrder: String(item.sortOrder ?? 0),
      status: item.status || "active",
    });

    setEditingCategory(item.id);
  }

  function editBrand(item: Row) {
    setBrandForm({
      name: item.name || "",
      slug: item.slug || "",
      description: item.description || "",
      logoUrl: item.logoUrl || "",
      isActive: item.isActive !== false,
    });

    setEditingBrand(item.id);
  }

  function editProduct(item: Row) {
    const product = item.product || item;

    setProductForm({
      name: product.name || "",
      slug: product.slug || "",
      categoryId: product.categoryId || "",
      brandId: product.brandId || "",
      shortDescription: product.shortDescription || "",
      description: product.description || "",
      status: product.status || "draft",
      specifications: objectToLines(product.metadata || {}),
    });

    setEditingProduct(product.id);
    setTab("products");

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function editVariant(item: Row) {
    setVariantForm({
      sku: item.sku || "",
      name: item.name || "",
      attributesText: objectToLines(item.attributes || {}),
      isDefault: item.isDefault === true,
      status: item.status || "active",
      sortOrder: String(item.sortOrder ?? 0),
    });

    setEditingVariant(item.id);
  }

  function cancelProductEdit() {
    setEditingProduct("");
    setProductForm(emptyProduct);
  }

  const visibleProducts = products.filter((item) => {
    const product = item.product || item;

    const matchesSearch =
      !search ||
      `${product.name} ${product.slug}`
        .toLowerCase()
        .includes(search.toLowerCase());

    const matchesStatus =
      !statusFilter || product.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const input = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    placeholder = "",
    type = "text",
  ) => (
    <label className="ml-cat-field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );

  const select = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: { value: string; label: string }[],
  ) => (
    <label className="ml-cat-field">
      <span>{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );

  const textarea = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    rows = 3,
    placeholder = "",
  ) => (
    <label className="ml-cat-field ml-cat-full">
      <span>{label}</span>
      <textarea
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );

  const tabs = [
    ["products", "Products"],
    ["categories", "Categories"],
    ["brands", "Brands"],
    ["variants", "Variants & SKUs"],
    ["pricing", "Wholesale pricing"],
    ["supplier-costs", "Supplier costs"],
    ["discovery", "Product Discovery"],
  ];

  if (loading) {
    return (
      <section className="ml-cat-page">
        Loading catalogue...
      </section>
    );
  }

  return (
    <section className="ml-cat-page">
      <div className="ml-cat-heading">
        <div>
          <span className="ml-section-eyebrow">
            MERCALOOP CATALOGUE
          </span>
          <h2>Products & Categories</h2>
          <p>
            Manage products, product options and destination-country
            wholesale prices.
          </p>
        </div>

        <button
          className="ml-cat-secondary"
          onClick={() => void loadAll()}
        >
          Refresh catalogue
        </button>
      </div>

      <div className="ml-cat-stats">
        <div>
          <strong>{products.length}</strong>
          <span>Products</span>
        </div>
        <div>
          <strong>{categories.length}</strong>
          <span>Categories</span>
        </div>
        <div>
          <strong>{brands.length}</strong>
          <span>Brands</span>
        </div>
        <div>
          <strong>{countries.length}</strong>
          <span>Countries</span>
        </div>
      </div>

      {error && (
        <div className="ml-cat-alert error">{error}</div>
      )}

      {message && (
        <div className="ml-cat-alert success">{message}</div>
      )}

      <nav className="ml-cat-tabs">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            className={tab === id ? "active" : ""}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      {/* CATEGORIES */}
      {tab === "categories" && (
        <div className="ml-cat-layout">
          <div className="ml-cat-panel">
            <h3>
              {editingCategory ? "Edit category" : "Create category"}
            </h3>

            <div className="ml-cat-form">
              {input(
                "Category name *",
                categoryForm.name,
                (value) =>
                  setCategoryForm({
                    ...categoryForm,
                    name: value,
                    slug: makeSlug(value),
                  }),
                "Example: Electronics",
              )}

              <div className="ml-cat-hint">
                Internal URL identifier:{" "}
                <strong>{makeSlug(categoryForm.name) || "generated automatically"}</strong>
              </div>

              {select(
                "Parent category",
                categoryForm.parentCategoryId,
                (value) =>
                  setCategoryForm({
                    ...categoryForm,
                    parentCategoryId: value,
                  }),
                [
                  { value: "", label: "No parent category" },
                  ...categories
                    .filter((item) => item.id !== editingCategory)
                    .map((item) => ({
                      value: item.id,
                      label: item.name,
                    })),
                ],
              )}

              {input(
                "Category image URL (optional)",
                categoryForm.imageUrl,
                (value) =>
                  setCategoryForm({
                    ...categoryForm,
                    imageUrl: value,
                  }),
                "Optional",
              )}

              {input(
                "Display order",
                categoryForm.sortOrder,
                (value) =>
                  setCategoryForm({
                    ...categoryForm,
                    sortOrder: value,
                  }),
                "0",
                "number",
              )}

              {select(
                "Status",
                categoryForm.status,
                (value) =>
                  setCategoryForm({
                    ...categoryForm,
                    status: value,
                  }),
                [
                  { value: "active", label: "Active" },
                  { value: "inactive", label: "Inactive" },
                ],
              )}

              {textarea(
                "Description",
                categoryForm.description,
                (value) =>
                  setCategoryForm({
                    ...categoryForm,
                    description: value,
                  }),
              )}
            </div>

            <div className="ml-cat-actions">
              <button
                disabled={saving}
                onClick={() => void submitCategory()}
              >
                {saving
                  ? "Saving..."
                  : editingCategory
                    ? "Save changes"
                    : "Create category"}
              </button>

              {editingCategory && (
                <button
                  className="ml-cat-secondary"
                  onClick={() => {
                    setEditingCategory("");
                    setCategoryForm(emptyCategory);
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <div className="ml-cat-panel">
            <h3>Existing categories</h3>

            {categories.map((item) => (
              <div className="ml-cat-list-row" key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <small>
                    {item.slug} · {item.status}
                  </small>
                </div>

                <button
                  className="ml-cat-secondary"
                  onClick={() => editCategory(item)}
                >
                  Edit
                </button>
              </div>
            ))}

            {!categories.length && (
              <p>No categories created yet.</p>
            )}
          </div>
        </div>
      )}

      {/* BRANDS */}
      {tab === "brands" && (
        <div className="ml-cat-layout">
          <div className="ml-cat-panel">
            <h3>
              {editingBrand ? "Edit brand" : "Create brand"}
            </h3>

            <div className="ml-cat-form">
              {input(
                "Brand name *",
                brandForm.name,
                (value) =>
                  setBrandForm({
                    ...brandForm,
                    name: value,
                    slug: makeSlug(value),
                  }),
                "Example: Samsung",
              )}

              <div className="ml-cat-hint">
                Internal identifier:{" "}
                <strong>{makeSlug(brandForm.name) || "generated automatically"}</strong>
              </div>

              {input(
                "Brand logo URL (optional)",
                brandForm.logoUrl,
                (value) =>
                  setBrandForm({
                    ...brandForm,
                    logoUrl: value,
                  }),
                "Optional",
              )}

              {textarea(
                "Brand description",
                brandForm.description,
                (value) =>
                  setBrandForm({
                    ...brandForm,
                    description: value,
                  }),
              )}

              <label className="ml-cat-check">
                <input
                  type="checkbox"
                  checked={brandForm.isActive}
                  onChange={(event) =>
                    setBrandForm({
                      ...brandForm,
                      isActive: event.target.checked,
                    })
                  }
                />
                Active brand
              </label>
            </div>

            <div className="ml-cat-actions">
              <button
                disabled={saving}
                onClick={() => void submitBrand()}
              >
                {saving
                  ? "Saving..."
                  : editingBrand
                    ? "Save changes"
                    : "Create brand"}
              </button>

              {editingBrand && (
                <button
                  className="ml-cat-secondary"
                  onClick={() => {
                    setEditingBrand("");
                    setBrandForm(emptyBrand);
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <div className="ml-cat-panel">
            <h3>Existing brands</h3>

            {brands.map((item) => (
              <div className="ml-cat-list-row" key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  <small>
                    {item.slug} · {item.isActive ? "Active" : "Inactive"}
                  </small>
                </div>

                <button
                  className="ml-cat-secondary"
                  onClick={() => editBrand(item)}
                >
                  Edit
                </button>
                <button
                  className="ml-cat-secondary"
                  disabled={saving}
                  onClick={() => void deleteBrand(item)}
                >
                  Delete
                </button>
              </div>
            ))}

            {!brands.length && <p>No brands created yet.</p>}
          </div>
        </div>
      )}

      {/* PRODUCTS */}
      {tab === "products" && (
        <>
          <div className="ml-cat-panel">
            <h3>
              {editingProduct ? "Edit product" : "Add a new product"}
            </h3>

            <p className="ml-cat-hint">
              Enter the basic product information here. You can add
              SKUs, colours, sizes and country prices after creating
              the product.
            </p>

            <div className="ml-cat-form">
              {input(
                "Product name *",
                productForm.name,
                (value) =>
                  setProductForm({
                    ...productForm,
                    name: value,
                    slug: makeSlug(value),
                  }),
                "Example: Wireless Bluetooth Earbuds",
              )}

              <div className="ml-cat-hint">
                Internal product identifier:{" "}
                <strong>{makeSlug(productForm.name) || "generated automatically"}</strong>
              </div>

              {select(
                "Product category *",
                productForm.categoryId,
                (value) =>
                  setProductForm({
                    ...productForm,
                    categoryId: value,
                  }),
                [
                  { value: "", label: "Select category" },
                  ...categories
                    .filter((item) => item.status === "active")
                    .map((item) => ({
                      value: item.id,
                      label: item.name,
                    })),
                ],
              )}

              {select(
                "Brand (optional)",
                productForm.brandId,
                (value) =>
                  setProductForm({
                    ...productForm,
                    brandId: value,
                  }),
                [
                  { value: "", label: "Unbranded / No brand" },
                  ...brands
                    .filter((item) => item.isActive)
                    .map((item) => ({
                      value: item.id,
                      label: item.name,
                    })),
                ],
              )}

              {select(
                "Product status",
                productForm.status,
                (value) =>
                  setProductForm({
                    ...productForm,
                    status: value,
                  }),
                [
                  { value: "draft", label: "Draft" },
                  { value: "active", label: "Active" },
                  { value: "archived", label: "Archived" },
                ],
              )}

              {textarea(
                "Short product description",
                productForm.shortDescription,
                (value) =>
                  setProductForm({
                    ...productForm,
                    shortDescription: value,
                  }),
                2,
                "A short summary shown to resellers",
              )}

              {textarea(
                "Full product description",
                productForm.description,
                (value) =>
                  setProductForm({
                    ...productForm,
                    description: value,
                  }),
                4,
                "Describe the product and its features",
              )}

              {textarea(
                "Product specifications (optional)",
                productForm.specifications,
                (value) =>
                  setProductForm({
                    ...productForm,
                    specifications: value,
                  }),
                5,
                "Colour: Black\nMaterial: Aluminium\nConnectivity: Bluetooth\nWarranty: 12 months",
              )}

              <div className="ml-cat-hint">
                Enter one specification per line using the format
                <strong> Name: Value</strong>. You do not need to write JSON.
              </div>

  <div className="ml-cat-field">
    <label>Product image</label>

    <input
      type="file"
      accept="image/jpeg,image/png,image/webp"
      onChange={(event) => {
        const file = event.target.files?.[0];

        if (!file) return;

        if (
          !["image/jpeg", "image/png", "image/webp"].includes(file.type)
        ) {
          fail(new Error("Choose a JPG, PNG or WebP image."));
          event.target.value = "";
          return;
        }

        if (file.size > 5 * 1024 * 1024) {
          fail(new Error("Image must be 5 MB or smaller."));
          event.target.value = "";
          return;
        }

        setProductImageFile(file);
        setError("");
      }}
    />

    <div className="ml-cat-hint">
      JPG, PNG or WebP. Maximum file size: 5 MB.
      Choose an image from your computer. It uploads automatically when you save the product.
    </div>

    {productImagePreview && (
      <img
        src={productImagePreview}
        alt="Selected product preview"
        style={{
          width: "180px",
          height: "180px",
          objectFit: "cover",
          borderRadius: "12px",
          marginTop: "12px",
        }}
      />
    )}

    {productImageFile && (
      <button
        type="button"
        className="ml-cat-secondary"
        onClick={() => setProductImageFile(null)}
      >
        Remove selected image
      </button>
    )}
  </div>

            </div>

            <div className="ml-cat-actions">
              <button
                disabled={saving}
                onClick={() => void submitProduct()}
              >
                {saving
                  ? "Saving..."
                  : editingProduct
                    ? "Save product changes"
                    : "Create product"}
              </button>

              {editingProduct && (
                <button
                  className="ml-cat-secondary"
                  onClick={cancelProductEdit}
                >
                  Cancel
                </button>
              )}
            </div>
          </div>

          <div className="ml-cat-panel">
            <div className="ml-cat-toolbar">
              <h3>Product catalogue</h3>

              <input
                placeholder="Search products..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="">All statuses</option>
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            {visibleProducts.map((item) => {
              const product = item.product || item;

              return (
                <div className="ml-cat-list-row" key={product.id}>
                  <div>
                    <strong>{product.name}</strong>
                    <small>
                      {item.category?.name || "Category"} · {product.status}
                      {item.brand?.name ? ` · ${item.brand.name}` : ""}
                    </small>
                  </div>

                  <div className="ml-cat-actions">
                    <button
                      className="ml-cat-secondary"
                      onClick={() => editProduct(item)}
                    >
                      Edit
                    </button>
                    <button
                      className="ml-cat-secondary"
                      disabled={saving}
                      onClick={() => void archiveProduct(item)}
                    >
                      Archive
                    </button>

                    <button
                      onClick={() => {
                        setSelectedProduct(product);
                        setEditingVariant("");
                        setVariantForm(emptyVariant);
                        setTab("variants");
                        void loadVariants(product.id);
                      }}
                    >
                      Manage variants
                    </button>
                  </div>

                  {Array.isArray(item.images) && item.images.length > 0 && (
                    <div
                      style={{
                        gridColumn: "1 / -1",
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "14px",
                        marginTop: "12px",
                      }}
                    >
                      {item.images.map((image: Row) => (
                        <div
                          key={image.id}
                          style={{
                            width: "220px",
                            padding: "12px",
                            border: "1px solid var(--ml-border, #7775)",
                            borderRadius: "12px",
                          }}
                        >
                          <img
                            src={image.imageUrl}
                            alt={image.altText || product.name}
                            style={{
                              width: "100%",
                              height: "140px",
                              objectFit: "contain",
                              borderRadius: "8px",
                            }}
                          />

                          <strong>
                            {image.commercialUseStatus || "review_required"}
                          </strong>

                          {image.commercialUseStatus !== "approved" && (
                            <button
                              disabled={saving}
                              onClick={() =>
                                void reviewProductImage(image.id, "approved")
                              }
                            >
                              Approve
                            </button>
                          )}

                          {image.commercialUseStatus !== "rejected" && (
                            <button
                              className="ml-cat-secondary"
                              disabled={saving}
                              onClick={() =>
                                void reviewProductImage(image.id, "rejected")
                              }
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {!visibleProducts.length && (
              <p>No products match your search.</p>
            )}
          </div>
        </>
      )}

      {/* VARIANTS */}
      {tab === "variants" && (
        <>
          <div className="ml-cat-panel">
            <h3>Select product</h3>

            <select
              value={selectedProduct?.id || ""}
              onChange={(event) => {
                const product = products
                  .map((item) => item.product || item)
                  .find((item) => item.id === event.target.value);

                setSelectedProduct(product || null);
                setSelectedVariant(null);
                setEditingVariant("");
                setVariantForm(emptyVariant);
                setPrices([]);

                if (product) {
                  void loadVariants(product.id);
                } else {
                  setVariants([]);
                }
              }}
            >
              <option value="">Choose a product</option>

              {products.map((item) => {
                const product = item.product || item;

                return (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                );
              })}
            </select>
          </div>

          {selectedProduct && (
            <div className="ml-cat-layout">
              <div className="ml-cat-panel">
                <h3>
                  {editingVariant ? "Edit variant" : "Add product variant"}
                </h3>

                <p className="ml-cat-hint">
                  Each different colour, size or model should have
                  its own SKU.
                </p>

                <div className="ml-cat-form">
                  {input(
                    "SKU / Product code *",
                    variantForm.sku,
                    (value) =>
                      setVariantForm({
                        ...variantForm,
                        sku: value,
                      }),
                    "Example: MLC-EAR-001-BLK",
                  )}

                  {input(
                    "Variant name *",
                    variantForm.name,
                    (value) =>
                      setVariantForm({
                        ...variantForm,
                        name: value,
                      }),
                    "Example: Black",
                  )}

                  {input(
                    "Display order",
                    variantForm.sortOrder,
                    (value) =>
                      setVariantForm({
                        ...variantForm,
                        sortOrder: value,
                      }),
                    "0",
                    "number",
                  )}

                  {select(
                    "Status",
                    variantForm.status,
                    (value) =>
                      setVariantForm({
                        ...variantForm,
                        status: value,
                      }),
                    [
                      { value: "active", label: "Active" },
                      { value: "inactive", label: "Inactive" },
                    ],
                  )}

                  {textarea(
                    "Variant details",
                    variantForm.attributesText,
                    (value) =>
                      setVariantForm({
                        ...variantForm,
                        attributesText: value,
                      }),
                    4,
                    "Colour: Black\nSize: Standard\nModel: Version 1",
                  )}

                  <div className="ml-cat-hint">
                    Enter one detail per line using Name: Value.
                  </div>

                  <label className="ml-cat-check">
                    <input
                      type="checkbox"
                      checked={variantForm.isDefault}
                      onChange={(event) =>
                        setVariantForm({
                          ...variantForm,
                          isDefault: event.target.checked,
                        })
                      }
                    />
                    Default variant
                  </label>
                </div>

                <div className="ml-cat-actions">
                  <button
                    disabled={saving}
                    onClick={() => void submitVariant()}
                  >
                    {saving
                      ? "Saving..."
                      : editingVariant
                        ? "Save variant"
                        : "Create variant"}
                  </button>

                  {editingVariant && (
                    <button
                      className="ml-cat-secondary"
                      onClick={() => {
                        setEditingVariant("");
                        setVariantForm(emptyVariant);
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              <div className="ml-cat-panel">
                <h3>Variants for {selectedProduct.name}</h3>

                {variants.map((item) => (
                  <div className="ml-cat-list-row" key={item.id}>
                    <div>
                      <strong>{item.name}</strong>
                      <small>
                        {item.sku} · {item.status}
                        {item.isDefault ? " · Default" : ""}
                      </small>
                      <small>
                        {Object.entries(item.attributes || {})
                          .map(([key, value]) => `${key}: ${String(value)}`)
                          .join(" · ")}
                      </small>
                    </div>

                    <div className="ml-cat-actions">
                      <button
                        className="ml-cat-secondary"
                        onClick={() => editVariant(item)}
                      >
                        Edit
                      </button>

                      <button
                        onClick={() => {
                          setSelectedVariant(item);
                          setTab("pricing");
                          void loadPrices(item.id);
                        }}
                      >
                        Set prices
                      </button>
                    </div>
                  </div>
                ))}

                {!variants.length && (
                  <p>No variants created for this product yet.</p>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {tab === "supplier-costs" && (
        <SupplierCostsPanel products={products} request={request} />
      )}

      {tab === "discovery" && (
        <ProductDiscoveryPanel
          categories={categories}
          request={request}
        />
      )}

      {/* WHOLESALE PRICING */}
      {tab === "pricing" && (
        <>
          <div className="ml-cat-panel">
            <h3>Select product and variant</h3>

            <label className="ml-cat-field">
              <span>Product</span>
              <select
                value={selectedProduct?.id || ""}
                onChange={(event) => {
                  const product = products
                    .map((item) => item.product || item)
                    .find((item) => item.id === event.target.value);

                  setSelectedProduct(product || null);
                  setSelectedVariant(null);
                  setPrices([]);

                  if (product) {
                    void loadVariants(product.id);
                  } else {
                    setVariants([]);
                  }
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
                <span>Variant</span>
                <select
                  value={selectedVariant?.id || ""}
                  onChange={(event) => {
                    const variant = variants.find(
                      (item) => item.id === event.target.value,
                    );

                    setSelectedVariant(variant || null);

                    if (variant) {
                      void loadPrices(variant.id);
                    } else {
                      setPrices([]);
                    }
                  }}
                >
                  <option value="">Choose variant</option>

                  {variants.map((variant) => (
                    <option key={variant.id} value={variant.id}>
                      {variant.name} ({variant.sku})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {selectedVariant && (
            <div className="ml-cat-layout">
              <div className="ml-cat-panel">
                <h3>Set country wholesale price</h3>

                <p className="ml-cat-hint">
                  Enter the wholesale entitlement price in USDT
                  for the selected destination country.
                </p>

                <div className="ml-cat-form">
                  {select(
                    "Destination country *",
                    priceForm.countryId,
                    (value) =>
                      setPriceForm({
                        ...priceForm,
                        countryId: value,
                      }),
                    [
                      { value: "", label: "Select country" },
                      ...countries.map((country) => ({
                        value: country.id,
                        label: country.name,
                      })),
                    ],
                  )}

                  {input(
                    "Wholesale price (USDT) *",
                    priceForm.priceUsdt,
                    (value) =>
                      setPriceForm({
                        ...priceForm,
                        priceUsdt: value,
                      }),
                    "Example: 12.50000000",
                    "text",
                  )}

                  {input(
                    "Effective from (optional)",
                    priceForm.effectiveFrom,
                    (value) =>
                      setPriceForm({
                        ...priceForm,
                        effectiveFrom: value,
                      }),
                    "",
                    "datetime-local",
                  )}

                  {textarea(
                    "Internal notes (optional)",
                    priceForm.internalNotes,
                    (value) =>
                      setPriceForm({
                        ...priceForm,
                        internalNotes: value,
                      }),
                  )}
                </div>

                <button
                  disabled={saving}
                  onClick={() => void submitPrice()}
                >
                  {saving ? "Saving..." : "Save wholesale price"}
                </button>

                <p className="ml-cat-hint">
                  Saving a new price closes the previous active
                  price period for the same country and variant.
                </p>
              </div>

              <div className="ml-cat-panel">
                <h3>Price history — {selectedVariant.sku}</h3>

                {prices.map((item) => (
                  <div className="ml-cat-list-row" key={item.price.id}>
                    <div>
                      <strong>
                        {item.country.name} — {item.price.priceUsdt} USDT
                      </strong>

                      <small>
                        From{" "}
                        {new Date(
                          item.price.effectiveFrom,
                        ).toLocaleString()}
                        {" · "}
                        {item.price.effectiveUntil
                          ? `Until ${new Date(
                              item.price.effectiveUntil,
                            ).toLocaleString()}`
                          : "Current price"}
                      </small>

                      {item.price.internalNotes && (
                        <small>{item.price.internalNotes}</small>
                      )}
                    </div>
                  </div>
                ))}

                {!prices.length && (
                  <p>No price history for this variant yet.</p>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

"use client";

import { useState } from "react";

type Props = {
  getAccessToken: () => Promise<string>;
};

type PreviewResult = {
  valid: boolean;
  summary: {
    spreadsheetRows: number;
    uniqueProducts: number;
    uniqueVariants: number;
    countryPriceRows: number;
    errors: number;
  };
  rows: Record<string, unknown>[];
  issues: {
    row: number;
    field: string;
    message: string;
  }[];
};

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function CatalogueBulkImport({
  getAccessToken,
}: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function requestHeaders() {
    const token = await getAccessToken();
    return { Authorization: `Bearer ${token}` };
  }

  async function downloadTemplate() {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const headers = await requestHeaders();
      const response = await fetch(
        `${API_URL}/admin/catalogue/import/template`,
        { headers, cache: "no-store" },
      );

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(
          data?.message || `Template download failed (${response.status}).`,
        );
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");

      anchor.href = url;
      anchor.download = "mercaloop-catalogue-import-template.xlsx";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setMessage("Excel template downloaded.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not download the template.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function validateFile() {
    if (!file) {
      setError("Choose an .xlsx workbook first.");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");
    setPreview(null);

    try {
      const token = await getAccessToken();
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(
        `${API_URL}/admin/catalogue/import/preview`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
          cache: "no-store",
        },
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          data?.message ||
            data?.error ||
            `Validation failed (${response.status}).`,
        );
      }

      setPreview(data as PreviewResult);

      if (data.valid) {
        setMessage("Validation passed. Review the summary before confirming.");
      } else {
        setMessage("Please correct the listed errors and upload the workbook again.");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not validate this workbook.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function confirmImport() {
    if (!preview?.valid) return;

    const accepted = window.confirm(
      `Import ${preview.summary.uniqueProducts} products, ` +
        `${preview.summary.uniqueVariants} variants and ` +
        `${preview.summary.countryPriceRows} country prices? ` +
        "Products will be created as Draft. This action cannot be undone here.",
    );

    if (!accepted) return;

    setConfirming(true);
    setError("");
    setMessage("");

    try {
      const token = await getAccessToken();
      const response = await fetch(
        `${API_URL}/admin/catalogue/import/confirm`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ rows: preview.rows }),
          cache: "no-store",
        },
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const detail = Array.isArray(data?.message)
          ? data.message.join(", ")
          : data?.message;

        throw new Error(
          detail || data?.error || `Import failed (${response.status}).`,
        );
      }

      setMessage(
        `Import completed. ${data.productsCreated} products, ` +
          `${data.variantsCreated} variants and ` +
          `${data.countryPricesCreated} country prices created.`,
      );
      setPreview(null);
      setFile(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The import could not be completed.",
      );
    } finally {
      setConfirming(false);
    }
  }

  const panelStyle: React.CSSProperties = {
    background: "#171f1a",
    border: "1px solid #344137",
    borderRadius: 16,
    padding: 22,
    color: "#f5f5ed",
    marginBottom: 22,
  };

  const buttonStyle: React.CSSProperties = {
    border: 0,
    borderRadius: 9,
    padding: "11px 16px",
    background: "#c8f169",
    color: "#101713",
    fontWeight: 700,
    cursor: "pointer",
  };

  return (
    <section style={{ marginBottom: 28 }}>
      <div style={{ marginBottom: 16 }}>
        <span
          style={{
            color: "#c8f169",
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: 2,
          }}
        >
          CATALOGUE OPERATIONS
        </span>
        <h2 style={{ color: "#f5f5ed", fontSize: 25, margin: "7px 0" }}>
          Bulk catalogue import
        </h2>
        <p style={{ color: "#aab5aa", margin: 0, lineHeight: 1.6 }}>
          Import products, variants, SKUs and destination-country USDT prices
          from one Excel workbook.
        </p>
      </div>

      <div style={panelStyle}>
        <h3 style={{ marginTop: 0 }}>1. Download the Excel template</h3>
        <p style={{ color: "#aab5aa", lineHeight: 1.6 }}>
          Use the supplied workbook so the column names and country price
          fields match the importer. The Retail Price column is for reference only; only Wholesale Price (USDT) is imported as the reseller price.
        </p>
        <button
          type="button"
          style={buttonStyle}
          disabled={loading}
          onClick={downloadTemplate}
        >
          {loading ? "Please wait..." : "Download Excel template"}
        </button>
      </div>

      <div style={panelStyle}>
        <h3 style={{ marginTop: 0 }}>2. Upload and validate</h3>
        <p style={{ color: "#aab5aa", lineHeight: 1.6 }}>
          Upload an .xlsx workbook up to 5 MB. Validation checks categories,
          brands, SKUs, country codes, duplicate prices and required fields.
          No catalogue records are created during this step.
        </p>

        <input
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            setPreview(null);
            setError("");
            setMessage("");
          }}
          style={{
            display: "block",
            width: "100%",
            color: "#f5f5ed",
            margin: "15px 0",
          }}
        />

        {file && (
          <p style={{ color: "#c8f169", fontSize: 13 }}>
            Selected: {file.name} ({(file.size / 1024).toFixed(1)} KB)
          </p>
        )}

        <button
          type="button"
          style={buttonStyle}
          disabled={!file || loading || confirming}
          onClick={validateFile}
        >
          {loading ? "Validating workbook..." : "Validate and preview"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            ...panelStyle,
            borderColor: "#a84d4d",
            color: "#ffb4a9",
          }}
        >
          {error}
        </div>
      )}

      {message && (
        <div
          role="status"
          style={{
            ...panelStyle,
            borderColor: "#647d43",
            color: "#c8f169",
          }}
        >
          {message}
        </div>
      )}

      {preview && (
        <div style={panelStyle}>
          <h3 style={{ marginTop: 0 }}>3. Import preview</h3>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
              gap: 12,
              margin: "18px 0",
            }}
          >
            {[
              ["Spreadsheet rows", preview.summary.spreadsheetRows],
              ["Unique products", preview.summary.uniqueProducts],
              ["Variants / SKUs", preview.summary.uniqueVariants],
              ["Country prices", preview.summary.countryPriceRows],
              ["Errors", preview.summary.errors],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  background: "#222d25",
                }}
              >
                <div style={{ color: "#aab5aa", fontSize: 12 }}>{label}</div>
                <strong style={{ fontSize: 23 }}>{value}</strong>
              </div>
            ))}
          </div>

          {preview.issues.length > 0 && (
            <div style={{ marginTop: 18 }}>
              <h4 style={{ color: "#ffb4a9" }}>Validation errors</h4>
              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 13,
                  }}
                >
                  <thead>
                    <tr style={{ textAlign: "left", color: "#aab5aa" }}>
                      <th style={{ padding: 9 }}>Excel row</th>
                      <th style={{ padding: 9 }}>Field</th>
                      <th style={{ padding: 9 }}>Problem</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.issues.map((issue, index) => (
                      <tr key={`${issue.row}-${issue.field}-${index}`}>
                        <td style={{ padding: 9, borderTop: "1px solid #344137" }}>
                          {issue.row}
                        </td>
                        <td style={{ padding: 9, borderTop: "1px solid #344137" }}>
                          {issue.field}
                        </td>
                        <td style={{ padding: 9, borderTop: "1px solid #344137" }}>
                          {issue.message}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {preview.valid && (
            <>
              <p style={{ color: "#c8f169", lineHeight: 1.6 }}>
                Validation passed. Products will be created as Draft and will
                not become visible in the reseller catalogue until separately
                reviewed and activated.
              </p>
              <button
                type="button"
                style={buttonStyle}
                disabled={confirming}
                onClick={confirmImport}
              >
                {confirming ? "Importing..." : "Confirm and import catalogue"}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

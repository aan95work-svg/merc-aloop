"use client";

import { useEffect, useState, type FormEvent, type CSSProperties } from "react";
import { supabase } from "../src/lib/supabase";

type Props = {
  apiUrl: string;
  mode: "form" | "history";
};

type Country = {
  id: string;
  name: string;
  code?: string;
};

type Withdrawal = Record<string, unknown>;

const fieldStyle: CSSProperties = {
  width: "100%",
  minWidth: 0,
  padding: "12px 13px",
  border: "1px solid var(--ml-border, #deded5)",
  borderRadius: 9,
  background: "var(--ml-input-bg, #fff)",
  color: "var(--ml-text, #101713)",
  font: "inherit",
  fontSize: 14,
};

const labelStyle: CSSProperties = {
  display: "grid",
  gap: 7,
  fontSize: 13,
  fontWeight: 600,
  color: "var(--ml-text, #303a32)",
};

const buttonStyle: CSSProperties = {
  border: 0,
  borderRadius: 9,
  padding: "12px 19px",
  background: "#c8f169",
  color: "#101713",
  fontWeight: 700,
  fontSize: 14,
  cursor: "pointer",
};

function readText(value: unknown): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

function getRows(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];

  const record = payload as Record<string, unknown>;
  for (const key of ["items", "requests", "withdrawals", "countries", "data"]) {
    const value = record[key];
    if (Array.isArray(value)) return value;

    if (value && typeof value === "object") {
      const nested = value as Record<string, unknown>;
      for (const nestedKey of ["items", "requests", "countries"]) {
        if (Array.isArray(nested[nestedKey])) {
          return nested[nestedKey] as unknown[];
        }
      }
    }
  }
  return [];
}

function getApiMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const message = record.message ?? record.error;
    if (Array.isArray(message)) return message.join(", ");
    if (typeof message === "string") return message;
  }
  return fallback;
}

function getValue(record: Withdrawal, ...keys: string[]): string {
  for (const key of keys) {
    const value = record[key];
    if (value !== null && value !== undefined && value !== "") {
      return readText(value);
    }
  }
  return "";
}

export default function ResellerWithdrawals({ apiUrl, mode }: Props) {
  const [method, setMethod] = useState<"crypto" | "bank">("crypto");
  const [amount, setAmount] = useState("");
  const [network, setNetwork] = useState<"TRC20" | "BEP20">("TRC20");
  const [walletAddress, setWalletAddress] = useState("");

  const [countries, setCountries] = useState<Country[]>([]);
  const [countryId, setCountryId] = useState("");
  const [beneficiaryName, setBeneficiaryName] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [iban, setIban] = useState("");
  const [swiftBic, setSwiftBic] = useState("");
  const [bankAddress, setBankAddress] = useState("");
  const [additionalDetails, setAdditionalDetails] = useState("");

  const [history, setHistory] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function getAccessToken(): Promise<string> {
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !data.session?.access_token) {
      throw new Error("Your session has expired. Please log in again.");
    }
    return data.session.access_token;
  }

  async function loadCountries(token: string) {
    const response = await fetch(`${apiUrl}/countries`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    if (!response.ok) return;

    const payload: unknown = await response.json();
    const rows = getRows(payload);

    const parsed = rows.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const row = item as Record<string, unknown>;
      const id = readText(row.id ?? row.countryId);
      const name = readText(row.name ?? row.countryName);
      if (!id || !name) return [];
      return [{
        id,
        name,
        code: readText(row.code ?? row.iso2 ?? row.countryCode),
      }];
    });

    setCountries(parsed);
    if (parsed.length === 1) setCountryId(parsed[0].id);
  }

  async function loadHistory() {
    if (!apiUrl) {
      setError("API address is not configured.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const token = await getAccessToken();
      const response = await fetch(`${apiUrl}/wallet/withdrawals/mine`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      });

      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(getApiMessage(payload, "Unable to load withdrawal history."));
      }

      setHistory(getRows(payload) as Withdrawal[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load withdrawal history.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!apiUrl) return;

    let active = true;

    async function initialize() {
      try {
        const token = await getAccessToken();

        if (mode === "history") {
          await loadHistory();
          return;
        }

        const response = await fetch(`${apiUrl}/countries`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });

        if (!response.ok) return;

        const payload: unknown = await response.json();
        const parsed = getRows(payload).flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const row = item as Record<string, unknown>;
          const id = readText(row.id ?? row.countryId);
          const name = readText(row.name ?? row.countryName);
          if (!id || !name) return [];
          return [{
            id,
            name,
            code: readText(row.code ?? row.iso2 ?? row.countryCode),
          }];
        });

        if (active) {
          setCountries(parsed);
          if (parsed.length === 1) setCountryId(parsed[0].id);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to initialize withdrawals.");
        }
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, [apiUrl, mode]);

  async function submitWithdrawal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Enter a valid withdrawal amount greater than zero.");
      return;
    }

    if (method === "crypto" && !walletAddress.trim()) {
      setError("Enter your destination wallet address.");
      return;
    }

    if (method === "bank") {
      if (!countryId || !beneficiaryName.trim() || !bankName.trim()) {
        setError("Select the bank country and enter the beneficiary and bank names.");
        return;
      }
      if (!accountNumber.trim() && !iban.trim()) {
        setError("Enter a bank account number or IBAN.");
        return;
      }
    }

    setSubmitting(true);

    try {
      const token = await getAccessToken();
      const idempotencyKey =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      const body = method === "crypto"
        ? {
            amountUsdt: amount,
            idempotencyKey,
            cryptoNetwork: network,
            destinationWalletAddress: walletAddress.trim(),
          }
        : {
            amountUsdt: amount,
            idempotencyKey,
            bankCountryId: countryId,
            beneficiaryName: beneficiaryName.trim(),
            bankName: bankName.trim(),
            ...(accountNumber.trim() ? { bankAccountNumber: accountNumber.trim() } : {}),
            ...(iban.trim() ? { bankIban: iban.trim() } : {}),
            ...(swiftBic.trim() ? { bankSwiftBic: swiftBic.trim() } : {}),
            ...(bankAddress.trim() ? { bankAddress: bankAddress.trim() } : {}),
            ...(additionalDetails.trim() ? { bankAdditionalDetails: additionalDetails.trim() } : {}),
          };

      const response = await fetch(`${apiUrl}/wallet/withdrawals/${method}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });

      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(getApiMessage(payload, "Unable to submit your withdrawal request."));
      }

      setSuccess("Your withdrawal request has been submitted successfully.");
      setAmount("");
      setWalletAddress("");
      setBeneficiaryName("");
      setBankName("");
      setAccountNumber("");
      setIban("");
      setSwiftBic("");
      setBankAddress("");
      setAdditionalDetails("");

      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit your withdrawal request.");
    } finally {
      setSubmitting(false);
    }
  }

  if (mode === "history") {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" style={buttonStyle} onClick={() => void loadHistory()} disabled={loading}>
            {loading ? "Loading..." : "Refresh history"}
          </button>
        </div>

        {error && <div className="ml-deposit-message error" role="alert">{error}</div>}

        {!loading && history.length === 0 && !error && (
          <p style={{ color: "var(--ml-muted, #69736b)", fontSize: 14 }}>
            You have not submitted any withdrawal requests yet.
          </p>
        )}

        {history.map((item, index) => {
          const id = getValue(item, "id", "requestNumber") || String(index);
          const status = getValue(item, "status") || "pending";
          const isCrypto = Boolean(getValue(item, "cryptoNetwork", "destinationWalletAddress"));

          return (
            <article key={id} style={{
              border: "1px solid var(--ml-border, #deded5)",
              borderRadius: 12,
              padding: 16,
              display: "grid",
              gap: 9,
              minWidth: 0,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <strong>{getValue(item, "requestNumber") || `Withdrawal ${index + 1}`}</strong>
                <span style={{
                  borderRadius: 20,
                  padding: "5px 10px",
                  background: "#f0f2e9",
                  color: "#303a32",
                  fontSize: 12,
                  fontWeight: 700,
                  textTransform: "capitalize",
                }}>{status.replaceAll("_", " ")}</span>
              </div>

              <strong style={{ fontSize: 20 }}>
                {getValue(item, "amountUsdt", "amount", "requestedAmountUsdt")} USDT
              </strong>

              <span style={{ fontSize: 13, color: "var(--ml-muted, #69736b)" }}>
                {isCrypto
                  ? `Crypto · ${getValue(item, "cryptoNetwork")}`
                  : `Bank transfer · ${getValue(item, "bankName")}`}
              </span>

              {getValue(item, "destinationWalletAddress") && (
                <span style={{ fontSize: 13, overflowWrap: "anywhere" }}>
                  Destination: {getValue(item, "destinationWalletAddress")}
                </span>
              )}

              {getValue(item, "beneficiaryName") && (
                <span style={{ fontSize: 13 }}>
                  Beneficiary: {getValue(item, "beneficiaryName")}
                </span>
              )}

              {getValue(item, "reviewReason", "reason") && (
                <span style={{ fontSize: 13, color: "#9b542e" }}>
                  Note: {getValue(item, "reviewReason", "reason")}
                </span>
              )}

              {getValue(item, "payoutTransactionHash", "payoutReference") && (
                <span style={{ fontSize: 13, overflowWrap: "anywhere" }}>
                  Payout reference: {getValue(item, "payoutTransactionHash", "payoutReference")}
                </span>
              )}

              {getValue(item, "createdAt") && (
                <span style={{ fontSize: 12, color: "var(--ml-muted, #69736b)" }}>
                  Submitted: {new Date(getValue(item, "createdAt")).toLocaleString()}
                </span>
              )}
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <form onSubmit={submitWithdrawal} style={{ display: "grid", gap: 18, maxWidth: 720 }}>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" onClick={() => setMethod("crypto")} style={{
          ...buttonStyle,
          background: method === "crypto" ? "#c8f169" : "#eceee7",
        }}>
          Crypto withdrawal
        </button>
        <button type="button" onClick={() => setMethod("bank")} style={{
          ...buttonStyle,
          background: method === "bank" ? "#c8f169" : "#eceee7",
        }}>
          Bank transfer
        </button>
      </div>

      <label style={labelStyle}>
        Withdrawal amount (USDT)
        <input
          style={fieldStyle}
          type="number"
          min="0.00000001"
          step="any"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="Enter amount in USDT"
          required
        />
      </label>

      {method === "crypto" ? (
        <>
          <label style={labelStyle}>
            Crypto network
            <select style={fieldStyle} value={network} onChange={(event) => setNetwork(event.target.value as "TRC20" | "BEP20")}>
              <option value="TRC20">USDT TRC20</option>
              <option value="BEP20">USDT BEP20</option>
            </select>
          </label>

          <label style={labelStyle}>
            Destination wallet address
            <input
              style={fieldStyle}
              value={walletAddress}
              onChange={(event) => setWalletAddress(event.target.value)}
              placeholder="Enter your USDT wallet address"
              required
            />
          </label>
        </>
      ) : (
        <>
          <label style={labelStyle}>
            Bank country
            {countries.length > 0 ? (
              <select style={fieldStyle} value={countryId} onChange={(event) => setCountryId(event.target.value)} required>
                <option value="">Select country</option>
                {countries.map((country) => (
                  <option key={country.id} value={country.id}>
                    {country.name}{country.code ? ` (${country.code})` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input
                  style={fieldStyle}
                  value={countryId}
                  onChange={(event) => setCountryId(event.target.value)}
                  placeholder="Enter bank country ID"
                  required
                />
                <span style={{ fontWeight: 400, fontSize: 12 }}>
                  Country options could not be loaded. Enter the country ID supplied by the platform administrator.
                </span>
              </>
            )}
          </label>

          <label style={labelStyle}>
            Beneficiary name
            <input style={fieldStyle} value={beneficiaryName} onChange={(event) => setBeneficiaryName(event.target.value)} required />
          </label>

          <label style={labelStyle}>
            Bank name
            <input style={fieldStyle} value={bankName} onChange={(event) => setBankName(event.target.value)} required />
          </label>

          <label style={labelStyle}>
            Bank account number
            <input style={fieldStyle} value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} />
          </label>

          <label style={labelStyle}>
            IBAN
            <input style={fieldStyle} value={iban} onChange={(event) => setIban(event.target.value)} />
          </label>

          <label style={labelStyle}>
            SWIFT / BIC
            <input style={fieldStyle} value={swiftBic} onChange={(event) => setSwiftBic(event.target.value)} />
          </label>

          <label style={labelStyle}>
            Bank address
            <input style={fieldStyle} value={bankAddress} onChange={(event) => setBankAddress(event.target.value)} />
          </label>

          <label style={labelStyle}>
            Additional bank details
            <textarea style={{ ...fieldStyle, minHeight: 90, resize: "vertical" }} value={additionalDetails} onChange={(event) => setAdditionalDetails(event.target.value)} />
          </label>
        </>
      )}

      <p style={{ fontSize: 13, lineHeight: 1.6, color: "var(--ml-muted, #69736b)", margin: 0 }}>
        Your request will be sent for review. The platform will process the payout according to its withdrawal approval process. Submitting a request does not itself confirm that a payout has been made.
      </p>

      {error && <div className="ml-deposit-message error" role="alert">{error}</div>}
      {success && <div className="ml-deposit-message success" role="status">{success}</div>}

      <div>
        <button type="submit" style={buttonStyle} disabled={submitting}>
          {submitting ? "Submitting request..." : "Submit withdrawal request"}
        </button>
      </div>
    </form>
  );
}

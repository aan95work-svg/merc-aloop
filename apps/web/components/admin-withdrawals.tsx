"use client";

import { useCallback, useEffect, useState } from "react";

type Withdrawal = Record<string, unknown>;

type Props = {
  getAccessToken: () => Promise<string>;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

function field(item: Withdrawal, ...keys: string[]): string {
  for (const key of keys) {
    const value = item[key];
    if (value !== undefined && value !== null && value !== "") {
      return String(value);
    }
  }
  return "-";
}

function getRows(result: unknown): Withdrawal[] {
  if (Array.isArray(result)) return result as Withdrawal[];

  if (result && typeof result === "object") {
    const data = result as Record<string, unknown>;
    for (const key of ["items", "requests", "withdrawals", "data"]) {
      if (Array.isArray(data[key])) return data[key] as Withdrawal[];
    }
  }

  return [];
}

export default function AdminWithdrawals({ getAccessToken }: Props) {
  const [requests, setRequests] = useState<Withdrawal[]>([]);
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [references, setReferences] = useState<Record<string, string>>({});

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const token = await getAccessToken();
      const query = status === "all" ? "" : `?status=${encodeURIComponent(status)}`;

      const response = await fetch(`${API_URL}/wallet/withdrawals/admin${query}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not load withdrawal requests.");
      }

      setRequests(getRows(result));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load withdrawals.");
    } finally {
      setLoading(false);
    }
  }, [getAccessToken, status]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function reviewRequest(item: Withdrawal, decision: string) {
    const id = field(item, "id");
    const reason = reasons[id]?.trim() || "";

    if (!id || id === "-") {
      setError("This withdrawal has no request ID.");
      return;
    }

    if ((decision === "rejected" || decision === "on_hold") && !reason) {
      setError("Please enter a reason before rejecting or holding a request.");
      return;
    }

    setActionId(id);
    setError("");
    setMessage("");

    try {
      const token = await getAccessToken();
      const response = await fetch(
        `${API_URL}/wallet/withdrawals/admin/${encodeURIComponent(id)}/review`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ status: decision, reason }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Withdrawal review failed.");
      }

      setMessage(`Withdrawal ${decision.replace("_", " ")} successfully.`);
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Withdrawal review failed.");
    } finally {
      setActionId(null);
    }
  }

  async function completeRequest(item: Withdrawal) {
    const id = field(item, "id");
    const payoutReference = references[id]?.trim() || "";

    if (!id || id === "-") {
      setError("This withdrawal has no request ID.");
      return;
    }

    if (!payoutReference) {
      setError("Enter the payment transaction hash or bank payment reference first.");
      return;
    }

    if (!window.confirm("Confirm that the withdrawal payment has actually been sent?")) {
      return;
    }

    setActionId(id);
    setError("");
    setMessage("");

    try {
      const token = await getAccessToken();
      const response = await fetch(
        `${API_URL}/wallet/withdrawals/admin/${encodeURIComponent(id)}/complete`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ payoutReference }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Could not complete withdrawal.");
      }

      setMessage("Payment recorded and withdrawal completed.");
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete withdrawal.");
    } finally {
      setActionId(null);
    }
  }

  return (
    <section className="ml-admin-section">
      <div className="ml-section-heading">
        <div>
          <span className="ml-section-eyebrow">WALLET MANAGEMENT</span>
          <h2>Withdrawal requests</h2>
          <p>Review reseller withdrawal requests and record payments.</p>
        </div>

        <button className="ml-nav-main" onClick={() => void loadRequests()} disabled={loading}>
          {loading ? "Loading..." : "Refresh requests"}
        </button>
      </div>

      <div className="ml-admin-filter-row">
        <label htmlFor="withdrawal-status">Filter requests</label>
        <select
          id="withdrawal-status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="all">All requests</option>
          <option value="pending">Pending</option>
          <option value="under_review">Under review</option>
          <option value="approved">Approved</option>
          <option value="processing">Processing</option>
          <option value="on_hold">On hold</option>
          <option value="rejected">Rejected</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      {error && <p role="alert" className="ml-admin-error">{error}</p>}
      {message && <p role="status" className="ml-admin-success">{message}</p>}

      {loading ? (
        <p>Loading withdrawal requests...</p>
      ) : requests.length === 0 ? (
        <p>No withdrawal requests found for this filter.</p>
      ) : (
        <div className="ml-admin-withdrawal-list">
          {requests.map((item) => {
            const id = field(item, "id");
            const currentStatus = field(item, "status");
            const method = field(item, "withdrawalMethod", "method");
            const isCrypto = method === "crypto";
            const canReview = ["pending", "under_review"].includes(currentStatus);
            const canPay = ["approved", "processing"].includes(currentStatus);

            return (
              <article className="ml-admin-withdrawal-card" key={id}>
                <div className="ml-admin-withdrawal-heading">
                  <div>
                    <strong>{field(item, "requestNumber", "reference", "id")}</strong>
                    <p>{field(item, "createdAt")}</p>
                  </div>
                  <span className="ml-admin-withdrawal-status">{currentStatus.replace("_", " ")}</span>
                </div>

                <div className="ml-admin-withdrawal-details">
                  <p><strong>Reseller:</strong> {field(item, "userId", "resellerId")}</p>
                  <p><strong>Amount:</strong> {field(item, "amountUsdt", "amount")} USDT</p>
                  <p><strong>Method:</strong> {isCrypto ? "Crypto" : "Bank transfer"}</p>

                  {isCrypto ? (
                    <>
                      <p><strong>Network:</strong> {field(item, "cryptoNetwork")}</p>
                      <p><strong>Wallet address:</strong> {field(item, "destinationWalletAddress")}</p>
                    </>
                  ) : (
                    <>
                      <p><strong>Beneficiary:</strong> {field(item, "beneficiaryName")}</p>
                      <p><strong>Bank:</strong> {field(item, "bankName")}</p>
                      <p><strong>Country:</strong> {field(item, "bankCountryId")}</p>
                      <p><strong>Account:</strong> {field(item, "bankAccountNumber", "bankIban")}</p>
                      <p><strong>SWIFT/BIC:</strong> {field(item, "bankSwiftBic")}</p>
                    </>
                  )}

                  <p><strong>Review reason:</strong> {field(item, "reviewReason", "adminNote")}</p>
                  <p><strong>Payment reference:</strong> {field(item, "payoutReference", "payoutTransactionHash")}</p>
                </div>

                {canReview && (
                  <div className="ml-admin-withdrawal-actions">
                    <textarea
                      placeholder="Reason (required for rejection or hold)"
                      value={reasons[id] || ""}
                      onChange={(event) =>
                        setReasons((previous) => ({ ...previous, [id]: event.target.value }))
                      }
                    />
                    <div>
                      <button
                        className="ml-nav-main active"
                        disabled={actionId === id}
                        onClick={() => void reviewRequest(item, "approved")}
                      >
                        Approve
                      </button>
                      <button
                        className="ml-nav-main"
                        disabled={actionId === id}
                        onClick={() => void reviewRequest(item, "under_review")}
                      >
                        Under review
                      </button>
                      <button
                        className="ml-nav-main"
                        disabled={actionId === id}
                        onClick={() => void reviewRequest(item, "on_hold")}
                      >
                        Hold
                      </button>
                      <button
                        className="ml-nav-main"
                        disabled={actionId === id}
                        onClick={() => void reviewRequest(item, "rejected")}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                )}

                {canPay && (
                  <div className="ml-admin-withdrawal-actions">
                    <input
                      placeholder={isCrypto ? "Transaction hash" : "Bank payment reference"}
                      value={references[id] || ""}
                      onChange={(event) =>
                        setReferences((previous) => ({ ...previous, [id]: event.target.value }))
                      }
                    />
                    <button
                      className="ml-nav-main active"
                      disabled={actionId === id}
                      onClick={() => void completeRequest(item)}
                    >
                      {actionId === id ? "Processing..." : "Confirm payment sent"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

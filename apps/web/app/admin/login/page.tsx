
"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { adminSupabase } from "../../../src/lib/supabase";
import "./admin-login.css";

export default function AdminLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setLoading(true);

    let signedInThisAttempt = false;

    try {
      const { data, error: loginError } =
        await adminSupabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError || !data.session) {
        throw new Error(
          loginError?.message || "Administrator login failed.",
        );
      }

      signedInThisAttempt = true;

      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

      const response = await fetch(`${apiUrl}/auth/admin-access`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${data.session.access_token}`,
        },
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "Your administrator session could not be verified."
            : "Unable to verify administrator access. Please try again.",
        );
      }

      const accessData = await response.json();

      if (accessData?.isAdmin !== true) {
        throw new Error(
          "This account does not have administrator access.",
        );
      }

      router.replace("/admin");
    } catch (err) {
      if (signedInThisAttempt) {
        await adminSupabase.auth.signOut();
      }

      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="ml-auth-page">
      <section className="ml-auth-card">
        <h1>Administrator Login</h1>
        <p>Sign in using your authorized administrator account.</p>

        <form onSubmit={handleLogin}>
          <div>
            <label htmlFor="admin-email">Email address</label>
            <input
              id="admin-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Admin email"
              autoComplete="username"
              required
            />
          </div>

          <div>
            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Password"
              autoComplete="current-password"
              required
            />
          </div>

          {error && (
            <p role="alert" className="ml-auth-error">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading}>
            {loading ? "Verifying access..." : "Sign In as Administrator"}
          </button>
        </form>

        <p>
          Customer or reseller?{" "}
          <a href="/login">Go to customer login</a>
        </p>
      </section>
    </main>
  );
}

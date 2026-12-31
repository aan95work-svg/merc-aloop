
"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import "./login.css";
import { supabase } from "../../src/lib/supabase";

type RegistrationPayload = {
  accountType: "customer" | "reseller";
  displayName: string;
  phone?: string;
  countryId?: string;
  city?: string;
  businessName?: string;
  sellingExperience?: string;
  applicationReason?: string;
};

type ProfileStatus = {
  exists: boolean;
  profile: {
    uid: string;
    displayName: string | null;
    status: string;
  } | null;
  roles: string[];
  resellerAccess?: boolean;
  resellerApplication: {
    status: "pending" | "approved" | "rejected";
    reviewReason: string | null;
  } | null;
};

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");
    setLoading(true);

    try {
      const { data, error } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (error) {
        throw error;
      }

      if (!data.user || !data.session) {
        throw new Error(
          "Sign-in could not be completed. Please try again."
        );
      }

      const accessToken = data.session.access_token;

      // Check whether the MercaLoop profile already exists.
      const profileResponse = await fetch(`${API_URL}/auth/me`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      const profileResult = await profileResponse
        .json()
        .catch(() => null);

      if (!profileResponse.ok) {
        throw new Error(
          profileResult?.message ||
            "We could not check your MercaLoop profile. Please try again."
        );
      }

      let profileStatus = profileResult as ProfileStatus;

      // Complete registration only when the profile does not exist.
      if (!profileStatus.exists) {
        const registration = data.user.user_metadata
          ?.mercaloop_registration as
          | RegistrationPayload
          | undefined;

        if (
          !registration ||
          (registration.accountType !== "customer" &&
            registration.accountType !== "reseller") ||
          typeof registration.displayName !== "string" ||
          !registration.displayName.trim()
        ) {
          throw new Error(
            "Your email is confirmed, but your registration details are missing. Please contact MercaLoop support."
          );
        }

        if (
          registration.accountType === "reseller" &&
          (!registration.countryId || !registration.city?.trim())
        ) {
          throw new Error(
            "Your reseller application details are incomplete. Please contact MercaLoop support."
          );
        }

        const registrationResponse = await fetch(
          `${API_URL}/auth/register`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify(registration),
          }
        );

        const registrationResult = await registrationResponse
          .json()
          .catch(() => null);

        if (!registrationResponse.ok) {
          throw new Error(
            registrationResult?.message ||
              "Your MercaLoop profile could not be completed. Please try again."
          );
        }

        // Load the newly created profile.
        const refreshedResponse = await fetch(`${API_URL}/auth/me`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        });

        const refreshedResult = await refreshedResponse
          .json()
          .catch(() => null);

        if (
          !refreshedResponse.ok ||
          !refreshedResult?.exists ||
          !refreshedResult?.profile
        ) {
          throw new Error(
            "Your profile was created, but we could not load it. Please sign in again."
          );
        }

        profileStatus = refreshedResult as ProfileStatus;
      }

      // Make sure the profile is active.
      if (
        !profileStatus.profile ||
        profileStatus.profile.status !== "active"
      ) {
        await supabase.auth.signOut();

        throw new Error(
          "Your MercaLoop profile is not active. Please contact support."
        );
      }

      const uid = profileStatus.profile.uid;

      // Prepare the correct account status message.
      if (profileStatus.resellerAccess) {
        setSuccessMessage(
          `Welcome back! Your reseller account is active. Your MercaLoop UID is ${uid}.`
        );
      } else if (
        profileStatus.resellerApplication?.status === "pending"
      ) {
        setSuccessMessage(
          `Welcome back! Your customer account is ready, and your reseller application is waiting for admin approval. Your MercaLoop UID is ${uid}.`
        );
      } else if (
        profileStatus.resellerApplication?.status === "rejected"
      ) {
        setSuccessMessage(
          `Welcome back! Your customer account is ready. Your reseller application was rejected. Your MercaLoop UID is ${uid}.`
        );
      } else {
        setSuccessMessage(
          `Welcome back! Your customer account is ready. Your MercaLoop UID is ${uid}.`
        );
      }

      setPassword("");

      // Automatically open the dashboard after successful login.
      router.replace("/dashboard");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="ml-login-page">
      <section className="ml-login-visual">
        <a href="/" className="ml-login-brand">
          <span className="ml-login-brand-mark">M</span>
          <span>MercaLoop</span>
        </a>

        <div className="ml-login-visual-content">
          <span className="ml-login-eyebrow">
            YOUR WORLD. YOUR MARKETPLACE.
          </span>

          <h1>
            Your next
            <br />
            <span>opportunity</span>
            <br />
            starts here.
          </h1>

          <p>
            Sign in to explore products, manage your account, and
            continue building your journey with MercaLoop.
          </p>

          <div className="ml-login-features">
            <div>
              <span className="ml-login-feature-number">01</span>
              <span>Your marketplace</span>
            </div>

            <div>
              <span className="ml-login-feature-number">02</span>
              <span>Your business</span>
            </div>

            <div>
              <span className="ml-login-feature-number">03</span>
              <span>Your opportunities</span>
            </div>
          </div>
        </div>

        <div className="ml-login-visual-footer">
          DISCOVER MORE. SELL SMARTER.
        </div>
      </section>

      <section className="ml-login-form-panel">
        <div className="ml-login-container">
          <div className="ml-login-mobile-brand">
            <a href="/" className="ml-login-brand">
              <span className="ml-login-brand-mark">M</span>
              <span>MercaLoop</span>
            </a>
          </div>

          <div className="ml-login-heading">
            <span className="ml-login-eyebrow">WELCOME BACK</span>
            <h2>Sign in to MercaLoop</h2>
            <p>Enter your account details to continue.</p>
          </div>

          <form onSubmit={handleSubmit} className="ml-login-form">
            <div className="ml-login-field">
              <label htmlFor="login-email">Email address</label>

              <input
                id="login-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
                disabled={loading}
              />
            </div>

            <div className="ml-login-field">
              <label htmlFor="login-password">Password</label>

              <div className="ml-login-password-wrapper">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                  disabled={loading}
                />

                <button
                  type="button"
                  className="ml-login-password-toggle"
                  onClick={() =>
                    setShowPassword((value) => !value)
                  }
                  disabled={loading}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {errorMessage && (
              <div className="ml-login-error" role="alert">
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div className="ml-login-success" role="status">
                {successMessage}
              </div>
            )}

            <button
              type="submit"
              className="ml-login-submit"
              disabled={loading}
            >
              {loading ? "Signing you in..." : "Sign in"}

              {!loading && (
                <span aria-hidden="true">→</span>
              )}
            </button>

            <p className="ml-login-security-note">
              Your account is protected by secure authentication.
            </p>
          </form>

          <p className="ml-login-register">
            Don't have an account?{" "}
            <a href="/register">Create an account</a>
          </p>

          <a href="/" className="ml-login-back">
            ← Back to MercaLoop
          </a>
        </div>
      </section>
    </main>
  );
}

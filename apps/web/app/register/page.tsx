
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import "./register.css";
import { supabase } from "../../src/lib/supabase";

type AccountType = "customer" | "reseller";

type Country = {
  id: string;
  name: string;
  iso2Code: string;
  iso3Code: string;
};

type RegistrationPayload = {
  accountType: AccountType;
  displayName: string;
  phone?: string;
  countryId?: string;
  city?: string;
  businessName?: string;
  sellingExperience?: string;
  applicationReason?: string;
};

export default function RegisterPage() {
  const [accountType, setAccountType] =
    useState<AccountType>("customer");

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");

  const [countryId, setCountryId] = useState("");
  const [city, setCity] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [sellingExperience, setSellingExperience] = useState("");
  const [applicationReason, setApplicationReason] = useState("");

  const [countries, setCountries] = useState<Country[]>([]);
  const [countriesLoading, setCountriesLoading] = useState(true);
  const [countriesError, setCountriesError] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    const apiUrl =
      process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

    async function loadCountries() {
      try {
        const response = await fetch(`${apiUrl}/countries`);

        if (!response.ok) {
          throw new Error("Unable to load countries.");
        }

        const data: Country[] = await response.json();
        setCountries(data);
      } catch {
        setCountriesError(
          "Countries could not be loaded. Please refresh the page."
        );
      } finally {
        setCountriesLoading(false);
      }
    }

    loadCountries();
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    if (password.length < 8) {
      setErrorMessage(
        "Your password must be at least 8 characters long."
      );
      return;
    }

    if (accountType === "reseller" && (!countryId || !city.trim())) {
      setErrorMessage(
        "Please select your country and enter your city."
      );
      return;
    }

    setLoading(true);

    const registration: RegistrationPayload = {
      accountType,
      displayName: displayName.trim(),
      ...(phone.trim() ? { phone: phone.trim() } : {}),
      ...(accountType === "reseller"
        ? {
            countryId,
            city: city.trim(),
            ...(businessName.trim()
              ? { businessName: businessName.trim() }
              : {}),
            ...(sellingExperience.trim()
              ? { sellingExperience: sellingExperience.trim() }
              : {}),
            ...(applicationReason.trim()
              ? { applicationReason: applicationReason.trim() }
              : {}),
          }
        : {}),
    };

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            mercaloop_registration: registration,
          },
        },
      });

      if (error) {
        throw error;
      }

      if (!data.user) {
        throw new Error("Account creation could not be completed.");
      }

      if (!data.session) {
        setSuccessMessage(
          "Your account has been created. Please check your email and confirm your email address. After confirmation, sign in to complete your MercaLoop profile."
        );
        return;
      }

      const apiUrl =
        process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

      const response = await fetch(`${apiUrl}/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify(registration),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          result?.message ||
            "Your account was created, but your MercaLoop profile could not be completed. Please sign in and try again."
        );
      }

      setSuccessMessage(
        accountType === "reseller"
          ? "Welcome to MercaLoop! Your customer access is ready. Your reseller application has been submitted and is waiting for admin approval."
          : "Welcome to MercaLoop! Your customer account has been created successfully."
      );

      setDisplayName("");
      setEmail("");
      setPassword("");
      setPhone("");
      setCountryId("");
      setCity("");
      setBusinessName("");
      setSellingExperience("");
      setApplicationReason("");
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
    <main className="ml-register-page">
      <section className="ml-register-visual">
        <a href="/" className="ml-register-brand">
          <span className="ml-register-brand-mark">M</span>
          <span>MercaLoop</span>
        </a>

        <div className="ml-register-visual-content">
          <span className="ml-register-eyebrow">
            YOUR WORLD. YOUR MARKETPLACE.
          </span>

          <h1>
            Discover more.
            <br />
            <span>Build your next</span>
            <br />
            opportunity.
          </h1>

          <p>
            Shop a growing marketplace or take the next step and build
            your own reseller business with MercaLoop.
          </p>

          <div className="ml-register-features">
            <div>
              <span className="ml-register-feature-number">01</span>
              <span>Explore products</span>
            </div>
            <div>
              <span className="ml-register-feature-number">02</span>
              <span>Start selling</span>
            </div>
            <div>
              <span className="ml-register-feature-number">03</span>
              <span>Grow your business</span>
            </div>
          </div>
        </div>

        <div className="ml-register-visual-footer">
          DISCOVER MORE. SELL SMARTER.
        </div>
      </section>

      <section className="ml-register-form-panel">
        <div className="ml-register-container">
          <div className="ml-register-mobile-brand">
            <a href="/" className="ml-register-brand">
              <span className="ml-register-brand-mark">M</span>
              <span>MercaLoop</span>
            </a>
          </div>

          <div className="ml-register-heading">
            <span className="ml-register-eyebrow">
              CREATE YOUR ACCOUNT
            </span>
            <h2>Join MercaLoop</h2>
            <p>
              Create your account and discover what you can do with
              MercaLoop.
            </p>
          </div>

          <div className="ml-register-account-selector">
            <button
              type="button"
              className={
                accountType === "customer"
                  ? "ml-register-account-option active"
                  : "ml-register-account-option"
              }
              onClick={() => setAccountType("customer")}
              disabled={loading}
            >
              <span className="ml-register-option-title">Customer</span>
              <span className="ml-register-option-description">
                Shop products
              </span>
            </button>

            <button
              type="button"
              className={
                accountType === "reseller"
                  ? "ml-register-account-option active"
                  : "ml-register-account-option"
              }
              onClick={() => setAccountType("reseller")}
              disabled={loading}
            >
              <span className="ml-register-option-title">Reseller</span>
              <span className="ml-register-option-description">
                Build your business
              </span>
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="ml-register-form"
          >
            <div className="ml-register-field">
              <label htmlFor="displayName">Full name</label>
              <input
                id="displayName"
                type="text"
                placeholder="Enter your full name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={150}
                autoComplete="name"
                required
                disabled={loading}
              />
            </div>

            <div className="ml-register-field">
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
                disabled={loading}
              />
            </div>

            <div className="ml-register-field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                autoComplete="new-password"
                required
                disabled={loading}
              />
            </div>

            <div className="ml-register-field">
              <label htmlFor="phone">
                Phone number{" "}
                <span className="ml-register-optional">(Optional)</span>
              </label>
              <input
                id="phone"
                type="tel"
                placeholder="+1 202 555 0123"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                maxLength={30}
                autoComplete="tel"
                disabled={loading}
              />
            </div>

            {accountType === "reseller" && (
              <div className="ml-register-reseller-section">
                <div className="ml-register-section-heading">
                  <h3>Reseller application details</h3>
                  <p>
                    Tell us a little about where you will operate your
                    reseller business.
                  </p>
                </div>

                <div className="ml-register-field">
                  <label htmlFor="country">Country</label>
                  <select
                    id="country"
                    value={countryId}
                    onChange={(event) => setCountryId(event.target.value)}
                    required
                    disabled={loading || countriesLoading}
                  >
                    <option value="">
                      {countriesLoading
                        ? "Loading countries..."
                        : "Select your country"}
                    </option>

                    {countries.map((country) => (
                      <option key={country.id} value={country.id}>
                        {country.name}
                      </option>
                    ))}
                  </select>

                  {countriesError && (
                    <span className="ml-register-field-note">
                      {countriesError}
                    </span>
                  )}
                </div>

                <div className="ml-register-field">
                  <label htmlFor="city">City</label>
                  <input
                    id="city"
                    type="text"
                    placeholder="Enter your city"
                    value={city}
                    onChange={(event) => setCity(event.target.value)}
                    maxLength={150}
                    autoComplete="address-level2"
                    required
                    disabled={loading}
                  />
                </div>

                <div className="ml-register-field">
                  <label htmlFor="businessName">
                    Business or shop name{" "}
                    <span className="ml-register-optional">
                      (Optional)
                    </span>
                  </label>
                  <input
                    id="businessName"
                    type="text"
                    placeholder="Your business name"
                    value={businessName}
                    onChange={(event) =>
                      setBusinessName(event.target.value)
                    }
                    maxLength={150}
                    disabled={loading}
                  />
                </div>

                <div className="ml-register-field">
                  <label htmlFor="sellingExperience">
                    Selling experience{" "}
                    <span className="ml-register-optional">
                      (Optional)
                    </span>
                  </label>
                  <textarea
                    id="sellingExperience"
                    placeholder="Tell us about your previous selling experience..."
                    value={sellingExperience}
                    onChange={(event) =>
                      setSellingExperience(event.target.value)
                    }
                    maxLength={2000}
                    rows={3}
                    disabled={loading}
                  />
                </div>

                <div className="ml-register-field">
                  <label htmlFor="applicationReason">
                    Why do you want to become a reseller?{" "}
                    <span className="ml-register-optional">
                      (Optional)
                    </span>
                  </label>
                  <textarea
                    id="applicationReason"
                    placeholder="Tell us why you want to join..."
                    value={applicationReason}
                    onChange={(event) =>
                      setApplicationReason(event.target.value)
                    }
                    maxLength={2000}
                    rows={3}
                    disabled={loading}
                  />
                </div>

                <div className="ml-register-notice">
                  Your reseller application will be reviewed by the
                  MercaLoop team. You can use your customer account while
                  your application is pending.
                </div>
              </div>
            )}

            {errorMessage && (
              <div className="ml-register-error" role="alert">
                {errorMessage}
              </div>
            )}

            {successMessage && (
              <div className="ml-register-success" role="status">
                {successMessage}
              </div>
            )}

            <button
              type="submit"
              className="ml-register-submit"
              disabled={loading}
            >
              {loading
                ? "Creating your account..."
                : accountType === "reseller"
                  ? "Create account & apply"
                  : "Create customer account"}

              {!loading && <span aria-hidden="true">→</span>}
            </button>

            <p className="ml-register-terms">
              By creating an account, you agree to use MercaLoop
              responsibly and follow its platform policies.
            </p>
          </form>

          <p className="ml-register-login">
            Already have an account? <a href="/login">Sign in</a>
          </p>
        </div>
      </section>
    </main>
  );
}

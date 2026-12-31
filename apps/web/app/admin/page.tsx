"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import "./admin.css";
import CatalogueManagement from "./catalogue-management";
import CatalogueBulkImport from "./catalogue-bulk-import";
import AdminWithdrawals from "../../components/admin-withdrawals";
import AdminCustomerSupport from "../../components/admin-customer-support";
import "./catalogue.css";
import { adminSupabase } from "../../src/lib/supabase";

import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Package,
  Store,
  ShoppingCart,
  Wallet,
  ArrowDownToLine,
  HandCoins,
  CreditCard,
  RotateCcw,
  ClipboardList,
  Settings,
  UserRound,
  BadgeCheck,
  BriefcaseBusiness,
  ShoppingBag,
  CircleUserRound,
  LockKeyhole,
  CheckCircle2,
  Clock3,
  CircleHelp,
  MessageCircle,
  Plus,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  type LucideIcon,
} from "lucide-react";

const dashboardIconMap: Record<string, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  "shield-check": ShieldCheck,
  package: Package,
  store: Store,
  "shopping-cart": ShoppingCart,
  wallet: Wallet,
  "arrow-down-to-line": ArrowDownToLine,
  "hand-coins": HandCoins,
  "credit-card": CreditCard,
  "rotate-ccw": RotateCcw,
  "clipboard-list": ClipboardList,
  settings: Settings,
  "user-round": UserRound,
  "badge-check": BadgeCheck,
  "briefcase-business": BriefcaseBusiness,
  "shopping-bag": ShoppingBag,
  "circle-user": CircleUserRound,
  "lock-keyhole": LockKeyhole,
  "check-circle": CheckCircle2,
  clock: Clock3,
  "message-circle": MessageCircle,
  plus: Plus,
  "chevron-down": ChevronDown,
  "chevron-right": ChevronRight,
  refresh: RefreshCw,
};

function DashboardIcon({
  name,
  size = 18,
}: {
  name: string;
  size?: number;
}) {
  const Icon = dashboardIconMap[name] ?? CircleHelp;

  return (
    <Icon
      size={size}
      strokeWidth={1.8}
      aria-hidden="true"
    />
  );
}

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

const sections = [
  {
    group: "OVERVIEW",
    items: [
      { id: "overview", label: "Dashboard", icon: "layout-dashboard" },
    ],
  },
  {
    group: "PEOPLE",
    items: [
      { id: "users", label: "Users & Resellers", icon: "users" },
      { id: "staff", label: "Staff & Permissions", icon: "shield-check" },
      { id: "support", label: "Customer Support", icon: "message-circle" },
    ],
  },
  {
    group: "MARKETPLACE",
    items: [
      { id: "products", label: "Products & Categories", icon: "package" },
      { id: "partners", label: "Partner Stores", icon: "store" },
      { id: "orders", label: "Customer Orders", icon: "shopping-cart" },
    ],
  },
  {
    group: "FINANCE",
    items: [
      { id: "wallet", label: "Wallet & Deposits", icon: "wallet" },
      { id: "withdrawals", label: "Withdrawals", icon: "arrow-down-to-line" },
      { id: "settlements", label: "Reseller Settlements", icon: "hand-coins" },
      { id: "payments", label: "Partner Payments", icon: "$" },
      { id: "refunds", label: "Customer Refunds", icon: "rotate-ccw" },
    ],
  },
  {
    group: "SYSTEM",
    items: [
      { id: "audit", label: "Audit Logs", icon: "clipboard-list" },
      { id: "settings", label: "Settings", icon: "settings" },
    ],
  },
];

type MarketplaceSummary = {
  totalUsers: number;
  activeResellers: number;
  pendingOrders: number;
  pendingDeposits: number;
};

type Application = {
  id: string;
  userId?: string;
  mercaloopUid?: string;
  displayName?: string | null;
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
  country?: string | null;
  city?: string | null;
  businessName?: string | null;
  sellingExperience?: string | null;
  applicationReason?: string | null;
  status: string;
  reviewReason?: string | null;
  createdAt?: string | null;
};

type CustomerOrder = {
  id: string;
  orderNumber: string;
  status: string;
  subtotalUsdt?: string | number;
  deliveryChargeUsdt?: string | number;
  totalUsdt?: string | number;
  currency?: string;
  createdAt?: string | null;
  paidAt?: string | null;
  dispatchedAt?: string | null;
  courierName?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  dispatchNote?: string | null;
  inTransitAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  delivery?: {
    recipientName?: string | null;
    recipientPhone?: string | null;
    countryName?: string | null;
    streetAddress?: string | null;
    addressLine2?: string | null;
    city?: string | null;
    stateProvince?: string | null;
    postalCode?: string | null;
    deliveryInstructions?: string | null;
  } | null;
  payment?: {
    method?: string | null;
    status?: string | null;
  } | null;
  items?: Array<{
    productName?: string | null;
    variantName?: string | null;
    sku?: string | null;
    destinationCountry?: string | null;
    quantity?: number;
    unitPriceUsdt?: string | number;
    lineTotalUsdt?: string | number;
  }>;
};
type DepositStatus = "pending" | "approved" | "rejected" | "all";

type Deposit = {
  id: string;
  requestNumber?: string | null;
  resellerUserId?: string | null;
  mercaloopUid?: string | null;
  displayName?: string | null;
  walletAccountId?: string | null;
  amountUsdt?: string | number | null;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  paymentAsset?: string | null;
  paymentAmount?: string | number | null;
  paymentNetwork?: string | null;
  receivingAddress?: string | null;
  localAmount?: string | number | null;
  localCurrency?: string | null;
  exchangeRateUsdt?: string | number | null;
  proofStoragePath?: string | null;
  status: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  reviewReason?: string | null;
  ledgerTransactionId?: string | null;
  createdAt?: string | null;
};

type DepositAsset = "USDT" | "BTC" | "ETH";

type DepositNetwork =
  | "TRC20"
  | "BEP20"
  | "BITCOIN"
  | "ETHEREUM";

type DepositAddress = {
  id: string;
  paymentAsset: DepositAsset;
  paymentNetwork: DepositNetwork;
  walletAddress: string;
};

function formatDate(value?: string | null) {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString();
}

function displayValue(value?: string | number | null) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  return String(value);
}

export default function AdminDashboard() {
  const router = useRouter();

  const [authReady, setAuthReady] = useState(false);
  const [marketplaceSummary, setMarketplaceSummary] =
    useState<MarketplaceSummary | null>(null);
  const [loadingMarketplaceSummary, setLoadingMarketplaceSummary] =
    useState(false);
  const [marketplaceSummaryError, setMarketplaceSummaryError] =
    useState("");
  const [authError, setAuthError] = useState("");
  const [activeSection, setActiveSection] = useState("overview");

  const [applications, setApplications] = useState<Application[]>([]);
  const [applicationStatus, setApplicationStatus] = useState("pending");
  const [loadingApplications, setLoadingApplications] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [applicationError, setApplicationError] = useState("");
  const [applicationMessage, setApplicationMessage] = useState("");

  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [depositStatus, setDepositStatus] =
    useState<DepositStatus>("pending");
  const [loadingDeposits, setLoadingDeposits] = useState(false);
  const [depositActionId, setDepositActionId] = useState<string | null>(null);
  const [depositError, setDepositError] = useState("");
  const [depositMessage, setDepositMessage] = useState("");
  const [openingProofId, setOpeningProofId] = useState<string | null>(null);

  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [loadingCustomerOrders, setLoadingCustomerOrders] = useState(false);
  const [customerOrderError, setCustomerOrderError] = useState("");
  const [customerOrderMessage, setCustomerOrderMessage] = useState("");
  const [customerOrderActionId, setCustomerOrderActionId] = useState<string | null>(null);
  const [openingCustomerOrderProofId, setOpeningCustomerOrderProofId] = useState<string | null>(null);
  const [depositAddresses, setDepositAddresses] = useState<DepositAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressError, setAddressError] = useState("");
  const [addressMessage, setAddressMessage] = useState("");

  const [addressAsset, setAddressAsset] = useState<DepositAsset>("USDT");
  const [addressNetwork, setAddressNetwork] =
    useState<DepositNetwork>("TRC20");
  const [walletAddress, setWalletAddress] = useState("");
  const [addressReason, setAddressReason] = useState("");

  const [bankUid, setBankUid] = useState("");
  const [bankLocalAmount, setBankLocalAmount] = useState("");
  const [bankCurrency, setBankCurrency] = useState("PKR");
  const [bankReference, setBankReference] = useState("");
  const [bankProofFile, setBankProofFile] = useState<File | null>(null);
  const [savingBankDeposit, setSavingBankDeposit] = useState(false);

  const [showBankForm, setShowBankForm] = useState(false);

  const currentItem = sections
    .flatMap((section) => section.items)
    .find((item) => item.id === activeSection);

  const stats = [
    {
      label: "Total Users",
      value: marketplaceSummary
        ? marketplaceSummary.totalUsers.toLocaleString()
        : loadingMarketplaceSummary ? "..." : "-",
      icon: "users",
    },
    {
      label: "Active Resellers",
      value: marketplaceSummary
        ? marketplaceSummary.activeResellers.toLocaleString()
        : loadingMarketplaceSummary ? "..." : "-",
      icon: "badge-check",
    },
    {
      label: "Pending Orders",
      value: marketplaceSummary
        ? marketplaceSummary.pendingOrders.toLocaleString()
        : loadingMarketplaceSummary ? "..." : "-",
      icon: "shopping-cart",
    },
    {
      label: "Pending Deposits",
      value: marketplaceSummary
        ? marketplaceSummary.pendingDeposits.toLocaleString()
        : loadingMarketplaceSummary ? "..." : "-",
      icon: "wallet",
    },
  ];

// Verify admin access without signing out on temporary API/network failures.
  useEffect(() => {
    let mounted = true;
    const checkingTokens = new Set<string>();
    const verifiedTokens = new Set<string>();

    async function rejectAdminSession() {
      await adminSupabase.auth.signOut();

      if (!mounted) return;

      setAuthReady(false);
      router.replace("/admin/login");
    }

    async function verifyAdminSession(accessToken: string) {
      if (!mounted || !accessToken) return;
      if (verifiedTokens.has(accessToken) || checkingTokens.has(accessToken)) return;

      checkingTokens.add(accessToken);

      try {
        const response = await fetch(`${API_URL}/auth/admin-access`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          cache: "no-store",
        });

        if (response.status === 401 || response.status === 403) {
          await rejectAdminSession();
          return;
        }

        if (!response.ok) {
          throw new Error(
            `Administrator verification is temporarily unavailable (HTTP ${response.status}).`
          );
        }

        const result = await response.json();

        if (result?.isAdmin !== true) {
          await rejectAdminSession();
          return;
        }

        verifiedTokens.add(accessToken);

        if (mounted) {
          setAuthError("");
          setAuthReady(true);
        }
      } catch (error) {
        if (mounted) {
          setAuthError(
            error instanceof Error
              ? error.message
              : "Unable to contact the administrator verification service. Please try again."
          );
        }
      } finally {
        checkingTokens.delete(accessToken);
      }
    }

    const {
      data: { subscription },
    } = adminSupabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      if (event === "SIGNED_OUT" || !session?.access_token) {
        setAuthReady(false);
        router.replace("/admin/login");
        return;
      }

      if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        void verifyAdminSession(session.access_token);
      }
    });

    void adminSupabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;

      if (error || !data.session?.access_token) {
        setAuthReady(false);
        router.replace("/admin/login");
        return;
      }

      void verifyAdminSession(data.session.access_token);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [router]);

  const getAccessToken = useCallback(async () => {
    const { data: sessionData, error: sessionError } =
      await adminSupabase.auth.getSession();

    if (sessionError || !sessionData.session?.access_token) {
      throw new Error("Your administrator session has expired. Please log in again.");
    }

    return sessionData.session.access_token;
  }, []);

  useEffect(() => {
    if (!authReady || activeSection !== "overview") return;

    let mounted = true;

    async function loadMarketplaceSummary() {
      setLoadingMarketplaceSummary(true);
      setMarketplaceSummaryError("");

      try {
        const token = await getAccessToken();

        const response = await fetch(
          `${API_URL}/admin/users/dashboard-summary`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
          },
        );

        if (!response.ok) {
          throw new Error(
            `Unable to load marketplace summary (HTTP ${response.status}).`,
          );
        }

        const result = await response.json();

        if (!mounted) return;

        setMarketplaceSummary({
          totalUsers: Number(result.totalUsers ?? 0),
          activeResellers: Number(result.activeResellers ?? 0),
          pendingOrders: Number(result.pendingOrders ?? 0),
          pendingDeposits: Number(result.pendingDeposits ?? 0),
        });
      } catch (error) {
        if (mounted) {
          setMarketplaceSummaryError(
            error instanceof Error
              ? error.message
              : "Unable to load marketplace summary.",
          );
        }
      } finally {
        if (mounted) {
          setLoadingMarketplaceSummary(false);
        }
      }
    }

    void loadMarketplaceSummary();

    return () => {
      mounted = false;
    };
  }, [authReady, activeSection, getAccessToken]);

  async function handleAdminLogout() {
    const { error } = await adminSupabase.auth.signOut();

    if (error) {
      window.alert(`Unable to sign out: ${error.message}`);
      return;
    }

    router.replace("/admin/login");
    router.refresh();
  }

  const loadApplications = useCallback(async () => {
    setLoadingApplications(true);
    setApplicationError("");
    setApplicationMessage("");

    try {
      const token = await getAccessToken();

      const response = await fetch(
        `${API_URL}/admin/reseller-applications?status=${encodeURIComponent(applicationStatus)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to load reseller applications.",
        );
      }

      const rows = Array.isArray(result)
        ? result
        : result.applications || result.items || result.data || [];

      setApplications(Array.isArray(rows) ? rows : []);
    } catch (error) {
      setApplications([]);
      setApplicationError(
        error instanceof Error
          ? error.message
          : "Unable to load reseller applications.",
      );
    } finally {
      setLoadingApplications(false);
    }
  }, [applicationStatus, getAccessToken]);

  const loadDeposits = useCallback(async () => {
    setLoadingDeposits(true);
    setDepositError("");
    setDepositMessage("");

    try {
      const token = await getAccessToken();

      const query =
        depositStatus === "all"
          ? ""
          : `?status=${encodeURIComponent(depositStatus)}`;

      const response = await fetch(
        `${API_URL}/wallet/deposits/admin${query}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to load deposit requests.",
        );
      }

      const rows = Array.isArray(result)
        ? result
        : result.deposits || result.items || result.data || [];

      setDeposits(Array.isArray(rows) ? rows : []);
    } catch (error) {
      setDeposits([]);
      setDepositError(
        error instanceof Error
          ? error.message
          : "Unable to load deposit requests.",
      );
    } finally {
      setLoadingDeposits(false);
    }
  }, [depositStatus, getAccessToken]);

  const loadCustomerOrders = useCallback(async () => {
    setLoadingCustomerOrders(true);
    setCustomerOrderError("");
    setCustomerOrderMessage("");

    try {
      const token = await getAccessToken();

      const response = await fetch(`${API_URL}/customer-orders/admin`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to load customer orders.",
        );
      }

      const rows = Array.isArray(result)
        ? result
        : result.orders || result.items || result.data || [];

      setCustomerOrders(Array.isArray(rows) ? rows : []);
    } catch (error) {
      setCustomerOrders([]);
      setCustomerOrderError(
        error instanceof Error
          ? error.message
          : "Unable to load customer orders.",
      );
    } finally {
      setLoadingCustomerOrders(false);
    }
  }, [getAccessToken]);
  const loadDepositAddresses = useCallback(async () => {
    setLoadingAddresses(true);
    setAddressError("");

    try {
      const token = await getAccessToken();

      const response = await fetch(
        `${API_URL}/wallet/deposits/addresses`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to load receiving addresses.",
        );
      }

      const rows = Array.isArray(result)
        ? result
        : result.addresses || result.items || result.data || [];

      setDepositAddresses(Array.isArray(rows) ? rows : []);
    } catch (error) {
      setDepositAddresses([]);
      setAddressError(
        error instanceof Error
          ? error.message
          : "Unable to load receiving addresses.",
      );
    } finally {
      setLoadingAddresses(false);
    }
  }, [getAccessToken]);

  useEffect(() => {
    if (!authReady) return;

    if (activeSection === "users") {
      void loadApplications();
    }
  }, [authReady, activeSection, loadApplications]);

  useEffect(() => {
    if (!authReady) return;

    if (activeSection === "wallet") {
      void loadDeposits();
      void loadDepositAddresses();
    }
  }, [authReady, activeSection, loadDeposits, loadDepositAddresses]);

  useEffect(() => {
    if (!authReady) return;

    if (activeSection === "orders") {
      void loadCustomerOrders();
    }
  }, [authReady, activeSection, loadCustomerOrders]);
  async function reviewApplication(
    applicationId: string,
    decision: "approved" | "rejected",
  ) {
    const reason = window.prompt(
      `Enter the reason for ${decision === "approved" ? "approving" : "rejecting"} this application:`,
    );

    if (reason === null) return;

    if (!reason.trim()) {
      setApplicationError("A review reason is required.");
      return;
    }

    setReviewingId(applicationId);
    setApplicationError("");
    setApplicationMessage("");

    try {
      const token = await getAccessToken();

      const response = await fetch(
        `${API_URL}/admin/reseller-applications/${encodeURIComponent(applicationId)}/review`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            reason: reason.trim(),
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Application review failed.");
      }

      setApplicationMessage(`Application ${decision} successfully.`);

      await loadApplications();
    } catch (error) {
      setApplicationError(
        error instanceof Error
          ? error.message
          : "Application review failed.",
      );
    } finally {
      setReviewingId(null);
    }
  }

  function applicationName(application: Application) {
    return (
      application.displayName ||
      application.fullName ||
      application.businessName ||
      application.mercaloopUid ||
      application.userId ||
      "Unnamed applicant"
    );
  }

  async function saveDepositAddress(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setAddressError("");
    setAddressMessage("");

    const cleanAddress = walletAddress.trim();
    const cleanReason = addressReason.trim();

    if (!cleanAddress) {
      setAddressError("Enter the real receiving wallet address.");
      return;
    }

    if (cleanAddress.length > 500) {
      setAddressError("The wallet address cannot exceed 500 characters.");
      return;
    }

    if (!cleanReason) {
      setAddressError("A reason is required for the address change.");
      return;
    }

    const existingAddress = depositAddresses.find(
      (address) =>
        address.paymentAsset === addressAsset &&
        address.paymentNetwork === addressNetwork,
    );

    if (
      existingAddress &&
      !window.confirm(
        `An active ${addressAsset} ${addressNetwork} address already exists. Adding this address will deactivate the previous one. Continue?`,
      )
    ) {
      return;
    }

    setSavingAddress(true);

    try {
      const token = await getAccessToken();

      const response = await fetch(
        `${API_URL}/wallet/deposits/admin/addresses`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            paymentAsset: addressAsset,
            paymentNetwork: addressNetwork,
            walletAddress: cleanAddress,
            reason: cleanReason,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to save receiving address.",
        );
      }

      setWalletAddress("");
      setAddressReason("");

      setAddressMessage(
        `${addressAsset} ${addressNetwork} receiving address saved successfully.`,
      );

      await loadDepositAddresses();
    } catch (error) {
      setAddressError(
        error instanceof Error
          ? error.message
          : "Unable to save receiving address.",
      );
    } finally {
      setSavingAddress(false);
    }
  }

  function changeAddressAsset(value: DepositAsset) {
    setAddressAsset(value);

    if (value === "USDT") {
      setAddressNetwork("TRC20");
    } else if (value === "BTC") {
      setAddressNetwork("BITCOIN");
    } else {
      setAddressNetwork("ETHEREUM");
    }
  }


  async function createBankDeposit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setDepositError("");
    setDepositMessage("");

    if (!/^[1-9]\d{4}$/.test(bankUid.trim())) {
      setDepositError("Enter a valid five-digit MercaLoop UID.");
      return;
    }

    if (!bankLocalAmount.trim() || Number(bankLocalAmount) <= 0) {
      setDepositError("Enter a valid bank transfer amount.");
      return;
    }

    if (!/^[A-Za-z]{3}$/.test(bankCurrency.trim())) {
      setDepositError("Enter a valid three-letter currency code.");
      return;
    }

    if (!bankProofFile) {
      setDepositError("Select the bank payment proof file.");
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ];

    if (!allowedTypes.includes(bankProofFile.type)) {
      setDepositError("Upload a JPG, PNG, WEBP or PDF file.");
      return;
    }

    if (bankProofFile.size > 5 * 1024 * 1024) {
      setDepositError("The proof file must be 5 MB or smaller.");
      return;
    }

    setSavingBankDeposit(true);

    try {
      const { data: sessionData, error: sessionError } =
        await adminSupabase.auth.getSession();

      if (sessionError) {
        throw sessionError;
      }

      const session = sessionData.session;

      if (!session) {
        throw new Error("Your admin session has expired. Please log in again.");
      }

      const safeFilename = bankProofFile.name
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(-100);

      const storagePath =
        `${session.user.id}/${crypto.randomUUID()}-${safeFilename}`;

      const { error: uploadError } = await adminSupabase.storage
        .from("deposit-proofs")
        .upload(storagePath, bankProofFile, {
          upsert: false,
          contentType: bankProofFile.type,
        });

      if (uploadError) {
        throw new Error(
          uploadError.message || "Unable to upload bank payment proof.",
        );
      }

      const response = await fetch(
        `${API_URL}/wallet/deposits/admin/bank-transfer`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mercaloopUid: bankUid.trim(),
            localAmount: bankLocalAmount.trim(),
            localCurrency: bankCurrency.trim().toUpperCase(),
            paymentReference: bankReference.trim() || undefined,
            proofStoragePath: storagePath,
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to record bank deposit.",
        );
      }

      setBankUid("");
      setBankLocalAmount("");
      setBankCurrency("PKR");
      setBankReference("");
      setBankProofFile(null);
      setShowBankForm(false);
      setDepositStatus("pending");
      setDepositMessage(
        "Bank deposit recorded as pending. Review and approve it after verifying the payment.",
      );
    } catch (error) {
      setDepositError(
        error instanceof Error
          ? error.message
          : "Unable to record bank deposit.",
      );
    } finally {
      setSavingBankDeposit(false);
    }
  }


  async function openDepositProof(deposit: Deposit) {
    if (!deposit.proofStoragePath) {
      setDepositError("No payment proof is attached to this deposit.");
      return;
    }

    setDepositError("");

    // Open synchronously so the browser does not block the new tab.
    const proofWindow = window.open("about:blank", "_blank");

    if (!proofWindow) {
      setDepositError(
        "Your browser blocked the proof window. Allow pop-ups and try again.",
      );
      return;
    }

    proofWindow.opener = null;
    setOpeningProofId(deposit.id);

    try {
      const token = await getAccessToken();

      const response = await fetch(
        `${API_URL}/wallet/deposits/admin/${encodeURIComponent(deposit.id)}/proof`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const result = await response.json();

      if (!response.ok || !result.signedUrl) {
        throw new Error(
          result.message || "Unable to open payment proof.",
        );
      }

      proofWindow.location.href = result.signedUrl;
    } catch (error) {
      proofWindow.close();

      setDepositError(
        error instanceof Error
          ? error.message
          : "Unable to open payment proof.",
      );
    } finally {
      setOpeningProofId(null);
    }
  }

  async function reviewDeposit(
    deposit: Deposit,
    decision: "approved" | "rejected",
  ) {
    if (deposit.status !== "pending") {
      setDepositError("Only pending deposits can be reviewed.");
      return;
    }

    let reason = "";
    let approvedAmountUsdt: string | undefined;
    let exchangeRateUsdt: string | undefined;

    if (decision === "approved") {
      if (deposit.paymentMethod === "crypto") {
        const amount = window.prompt(
          `Enter the verified USDT amount to credit to reseller ${deposit.mercaloopUid || ""}.\n\nSubmitted crypto amount: ${displayValue(deposit.paymentAmount)} ${deposit.paymentAsset || ""}\n\nDo not enter the submitted amount unless you have verified the transaction.`,
        );

        if (amount === null) return;

        if (!amount.trim() || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
          setDepositError("Enter a valid approved USDT amount.");
          return;
        }

        approvedAmountUsdt = amount.trim();
      } else if (deposit.paymentMethod === "bank_transfer") {
        const rate = window.prompt(
          `Enter the verified exchange rate for this bank deposit.\n\nBank amount: ${displayValue(deposit.localAmount)} ${deposit.localCurrency || ""}\n\nThe backend calculates the USDT credit using the recorded local amount and this exchange rate.`,
        );

        if (rate === null) return;

        if (!rate.trim() || !Number.isFinite(Number(rate)) || Number(rate) <= 0) {
          setDepositError("Enter a valid USDT exchange rate.");
          return;
        }

        exchangeRateUsdt = rate.trim();
      } else {
        setDepositError("This deposit has an unsupported payment method.");
        return;
      }
    }

    const enteredReason = window.prompt(
      `Enter the reason for ${decision === "approved" ? "approving" : "rejecting"} this deposit:`,
    );

    if (enteredReason === null) return;

    reason = enteredReason.trim();

    if (!reason) {
      setDepositError("A review reason is required.");
      return;
    }

    setDepositActionId(deposit.id);
    setDepositError("");
    setDepositMessage("");

    try {
      const token = await getAccessToken();

      const response = await fetch(
        `${API_URL}/wallet/deposits/admin/${encodeURIComponent(deposit.id)}/review`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            reason,
            ...(approvedAmountUsdt
              ? { approvedAmountUsdt }
              : {}),
            ...(exchangeRateUsdt
              ? { exchangeRateUsdt }
              : {}),
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Deposit review failed.",
        );
      }

      setDepositMessage(
        decision === "approved"
          ? "Deposit approved. The wallet credit was processed through the deposit ledger."
          : "Deposit rejected successfully. No wallet credit was issued.",
      );

      await loadDeposits();
    } catch (error) {
      setDepositError(
        error instanceof Error
          ? error.message
          : "Deposit review failed.",
      );
    } finally {
      setDepositActionId(null);
    }
  }

  async function openCustomerOrderProof(order: CustomerOrder) {
    const proofWindow = window.open("about:blank", "_blank");

    if (!proofWindow) {
      setCustomerOrderError(
        "Your browser blocked the proof window. Allow pop-ups and try again.",
      );
      return;
    }

    proofWindow.opener = null;
    setOpeningCustomerOrderProofId(order.id);
    setCustomerOrderError("");

    try {
      const token = await getAccessToken();

      const response = await fetch(
        `${API_URL}/customer-orders/admin/${encodeURIComponent(order.id)}/proof`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok || !result.signedUrl) {
        throw new Error(result.message || "Unable to open payment proof.");
      }

      proofWindow.location.href = result.signedUrl;
    } catch (error) {
      proofWindow.close();
      setCustomerOrderError(
        error instanceof Error
          ? error.message
          : "Unable to open payment proof.",
      );
    } finally {
      setOpeningCustomerOrderProofId(null);
    }
  }

  async function reviewCustomerOrderPayment(
    order: CustomerOrder,
    decision: "approve" | "reject",
  ) {
    if (order.payment?.status !== "pending") {
      setCustomerOrderError("Only orders with pending payments can be reviewed.");
      return;
    }

    if (decision === "approve") {
      const confirmed = window.confirm(
        `Approve payment for order ${order.orderNumber}?\n\nThis will post the payment settlement to the ledger and mark the payment as verified.`,
      );

      if (!confirmed) return;
    }

    const reason = window.prompt(
      decision === "approve"
        ? "Enter an optional payment verification note:"
        : "Enter the reason for rejecting this payment:",
    );

    if (reason === null) return;

    if (decision === "reject" && !reason.trim()) {
      setCustomerOrderError("A reason is required when rejecting a payment.");
      return;
    }

    setCustomerOrderActionId(order.id);
    setCustomerOrderError("");
    setCustomerOrderMessage("");

    try {
      const token = await getAccessToken();

      const response = await fetch(
        `${API_URL}/customer-orders/admin/${encodeURIComponent(order.id)}/payment-review`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            ...(reason.trim() ? { reason: reason.trim() } : {}),
          }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Customer order payment review failed.");
      }

      setCustomerOrderMessage(
        decision === "approve"
          ? "Payment approved. The settlement was processed through the ledger."
          : "Payment rejected. The order was cancelled and reserved stock was released.",
      );

      await loadCustomerOrders();
    } catch (error) {
      setCustomerOrderError(
        error instanceof Error
          ? error.message
          : "Customer order payment review failed.",
      );
    } finally {
      setCustomerOrderActionId(null);
    }
  }
  async function markOrderDelivered(order: CustomerOrder) {
    if (!["paid", "dispatched", "in_transit"].includes(String(order.status))) {
      setCustomerOrderError("Only paid orders can be marked as delivered.");
      return;
    }

    const confirmed = window.confirm(
      `Confirm that order ${order.orderNumber} has been delivered directly to the customer?\n\nThis will NOT release reseller payment. The customer must confirm receipt first.`,
    );

    if (!confirmed) return;

    setCustomerOrderActionId(order.id);
    setCustomerOrderError("");
    setCustomerOrderMessage("");

    try {
      const token = await getAccessToken();
      const response = await fetch(
        `${API_URL}/customer-orders/admin/${encodeURIComponent(order.id)}/mark-delivered`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        },
      );

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Unable to update delivery status.");
      }

      setCustomerOrderMessage(
        "Order marked as delivered. Reseller payment remains held until the customer confirms receipt.",
      );
      await loadCustomerOrders();
    } catch (error) {
      setCustomerOrderError(
        error instanceof Error ? error.message : "Unable to mark the order as delivered.",
      );
    } finally {
      setCustomerOrderActionId(null);
    }
  }
  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 9,
    border: "1px solid var(--ml-border, #d9dee7)",
    background: "var(--ml-input-bg, #fff)",
    color: "inherit",
    font: "inherit",
    boxSizing: "border-box",
  };

  const fieldLabelStyle: React.CSSProperties = {
    display: "block",
    fontWeight: 600,
    fontSize: 13,
    marginBottom: 7,
  };

  if (!authReady) {
    return (
      <div className="ml-dashboard ml-admin-dashboard">
        <main className="ml-dashboard-main">
          <div className="ml-dashboard-content">
            <p>{authError || "Verifying administrator access..."}</p>
            {authError && (
              <button type="button" onClick={() => window.location.reload()}>
                Try again
              </button>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="ml-dashboard ml-admin-dashboard">
      <aside className="ml-dashboard-sidebar">
        <Link href="/admin" className="ml-dashboard-brand">
          <span className="ml-brand-symbol">M</span>
          <span>
            <strong>MercaLoop</strong>
            <small>ADMINISTRATION</small>
          </span>
        </Link>

        <div className="ml-admin-sidebar-scroll">
          {sections.map((section) => (
            <div className="ml-admin-nav-section" key={section.group}>
              <div className="ml-sidebar-label">{section.group}</div>
              <nav className="ml-dashboard-nav">
                {section.items.map((item) => (
                  <button
                    key={item.id}
                    className={`ml-nav-main ${activeSection === item.id ? "active" : ""}`}
                    onClick={() => setActiveSection(item.id)}
                  >
                    <span className="ml-icon"><DashboardIcon name={item.icon} /></span>
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>
          ))}
        </div>

        <div className="ml-sidebar-bottom">
          <div className="ml-sidebar-help">
            <div className="ml-help-icon">!</div>
            <strong>Admin workspace</strong>
            <p>Manage marketplace operations and review platform activity.</p>
            <span className="ml-help-note">
              All financial actions require permission.
            </span>
          </div>

          <button
            className="ml-sidebar-signout"
            onClick={() => void handleAdminLogout()}
          >
            <span>OUT</span> Admin logout
          </button>
        </div>
      </aside>

      <main className="ml-dashboard-main">
        <header className="ml-dashboard-topbar">
          <div>
            <span className="ml-topbar-eyebrow">
              MERCALOOP CONTROL CENTER
            </span>
            <h1>{currentItem?.label || "Admin Dashboard"}</h1>
          </div>

          <div className="ml-topbar-user">
            <div className="ml-user-avatar">A</div>
            <div>
              <strong>Administrator</strong>
              <span>Admin workspace</span>
            </div>
          </div>
        </header>

        <div className="ml-dashboard-content">
          {activeSection === "overview" ? (
            <>
              <section className="ml-admin-welcome">
                <div>
                  <span className="ml-welcome-tag">
                    MARKETPLACE MANAGEMENT
                  </span>
                  <h2>
                    Welcome to your <span>control center.</span>
                  </h2>
                  <p>
                    Monitor marketplace operations, manage users and review
                    important administrative tasks from one place.
                  </p>
                </div>
                <div className="ml-admin-decoration">M</div>
              </section>

              <div className="ml-section-heading">
                <div>
                  <span className="ml-section-eyebrow">
                    PLATFORM OVERVIEW
                  </span>
                  <h2>Marketplace summary</h2>
                </div>
                <span className="ml-live-status">
                  <i /> {marketplaceSummaryError ? "Live data unavailable" : marketplaceSummary ? "Live database counts" : "Loading live data"}
                </span>
              </div>

              <section className="ml-dashboard-stats">
                {stats.map((stat) => (
                  <article className="ml-stat-card" key={stat.label}>
                    <div className="ml-stat-icon lime"><DashboardIcon name={stat.icon} size={20} /></div>
                    <span className="ml-stat-label">{stat.label}</span>
                    <strong className="ml-stat-value">{stat.value}</strong>
                    <small>{marketplaceSummaryError ? "Unable to load count" : marketplaceSummary ? "Current database count" : "Loading database count"}</small>
                  </article>
                ))}
              </section>

              <div className="ml-section-heading">
                <div>
                  <span className="ml-section-eyebrow">ACTION CENTER</span>
                  <h2>Operational queues</h2>
                </div>
              </div>

              <section className="ml-admin-queue-grid">
                {[
                  ["Deposit reviews", "Review crypto and bank deposit requests.", "wallet"],
                  ["Withdrawal requests", "Review and process customer withdrawals.", "withdrawals"],
                  ["Customer orders", "Manage orders and partner assignments.", "orders"],
                  ["Reseller settlements", "Review reseller payment settlements.", "settlements"],
                  ["Partner payments", "Review partner compensation requests.", "payments"],
                  ["Customer refunds", "Review and approve refund requests.", "refunds"],
                ].map(([title, description, id]) => (
                  <button
                    className="ml-admin-queue-card"
                    key={id}
                    onClick={() => setActiveSection(id)}
                  >
                    <span className="ml-admin-queue-icon"><DashboardIcon name="arrow-down-to-line" /></span>
                    <span className="ml-admin-queue-copy">
                      <strong>{title}</strong>
                      <small>{description}</small>
                    </span>
                    <span className="ml-admin-queue-arrow">{'>'}</span>
                  </button>
                ))}
              </section>
            </>
          ) : activeSection === "users" ? (
            <section>
              <div className="ml-section-heading">
                <div>
                  <span className="ml-section-eyebrow">
                    USER MANAGEMENT
                  </span>
                  <h2>Reseller applications</h2>
                </div>

                <button
                  className="ml-nav-main"
                  onClick={() => void loadApplications()}
                  disabled={loadingApplications}
                >
                  {loadingApplications ? "Loading..." : "Refresh Refresh"}
                </button>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "20px 0" }}>
                {["pending", "approved", "rejected"].map((status) => (
                  <button
                    key={status}
                    className={`ml-nav-main ${applicationStatus === status ? "active" : ""}`}
                    onClick={() => setApplicationStatus(status)}
                  >
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </button>
                ))}
              </div>

              {applicationError && (
                <p role="alert" style={{ color: "#b42318", margin: "12px 0" }}>
                  {applicationError}
                </p>
              )}

              {applicationMessage && (
                <p role="status" style={{ color: "#287a43", margin: "12px 0" }}>
                  {applicationMessage}
                </p>
              )}

              {loadingApplications ? (
                <p>Loading reseller applications...</p>
              ) : applications.length === 0 ? (
                <div className="ml-admin-placeholder">
                  <div className="ml-admin-placeholder-icon"><DashboardIcon name="users" size={26} /></div>
                  <h2>No {applicationStatus} applications</h2>
                  <p>There are currently no applications in this category.</p>
                </div>
              ) : (
                <div style={{ display: "grid", gap: 16 }}>
                  {applications.map((application) => (
                    <article
                      key={application.id}
                      className="ml-stat-card"
                      style={{ textAlign: "left", padding: 22 }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                        <div>
                          <strong style={{ fontSize: 18 }}>
                            {applicationName(application)}
                          </strong>
                          <p style={{ margin: "6px 0", opacity: 0.7 }}>
                            {application.mercaloopUid || application.userId || application.id}
                          </p>
                        </div>
                        <span className="ml-coming-label">
                          {application.status}
                        </span>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginTop: 18 }}>
                        <div><small>Email</small><p>{application.email || "-"}</p></div>
                        <div><small>Phone</small><p>{application.phone || "-"}</p></div>
                        <div><small>Country</small><p>{application.country || "-"}</p></div>
                        <div><small>City</small><p>{application.city || "-"}</p></div>
                        <div><small>Business</small><p>{application.businessName || "-"}</p></div>
                        <div><small>Experience</small><p>{application.sellingExperience || "-"}</p></div>
                      </div>

                      {application.applicationReason && (
                        <div style={{ marginTop: 14 }}>
                          <small>Application reason</small>
                          <p>{application.applicationReason}</p>
                        </div>
                      )}

                      {application.reviewReason && (
                        <div style={{ marginTop: 14 }}>
                          <small>Review reason</small>
                          <p>{application.reviewReason}</p>
                        </div>
                      )}

                      {application.status === "pending" && (
                        <div style={{ display: "flex", gap: 10, marginTop: 20, flexWrap: "wrap" }}>
                          <button
                            className="ml-nav-main active"
                            disabled={reviewingId === application.id}
                            onClick={() => void reviewApplication(application.id, "approved")}
                          >
                            {reviewingId === application.id ? "Processing..." : "Approve"}
                          </button>
                          <button
                            className="ml-nav-main"
                            disabled={reviewingId === application.id}
                            onClick={() => void reviewApplication(application.id, "rejected")}
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : activeSection === "orders" ? (
            <section>
              <div className="ml-section-heading">
                <div>
                  <span className="ml-section-eyebrow">ORDER MANAGEMENT</span>
                  <h2>Customer orders</h2>
                  <p style={{ marginTop: 7, opacity: 0.7 }}>
                    Review customer payments, delivery information and order fulfilment.
                  </p>
                </div>

                <button
                  className="ml-nav-main"
                  onClick={() => void loadCustomerOrders()}
                  disabled={loadingCustomerOrders}
                >
                  {loadingCustomerOrders ? "Loading..." : "Refresh Refresh"}
                </button>
              </div>

              <div style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                margin: "18px 0 22px",
              }}>
                <span className="ml-coming-label">
                  {customerOrders.length} recent orders
                </span>
                <span className="ml-coming-label">
                  {customerOrders.filter((order) => order.payment?.status === "pending").length} awaiting payment review
                </span>
              </div>

              {customerOrderError && (
                <p role="alert" style={{ color: "#b42318", margin: "12px 0" }}>
                  {customerOrderError}
                </p>
              )}

              {customerOrderMessage && (
                <p role="status" style={{ color: "#287a43", margin: "12px 0" }}>
                  {customerOrderMessage}
                </p>
              )}

              {loadingCustomerOrders ? (
                <p>Loading customer orders...</p>
              ) : customerOrders.length === 0 ? (
                <div className="ml-admin-placeholder">
                  <div className="ml-admin-placeholder-icon"><DashboardIcon name="shopping-cart" size={26} /></div>
                  <h2>No customer orders found</h2>
                  <p>New customer orders will appear here.</p>
                </div>
              ) : (
                <div style={{ display: "grid", gap: 18 }}>
                  {customerOrders.map((order) => (
                    <article
                      key={order.id}
                      className="ml-stat-card"
                      style={{ textAlign: "left", padding: 22 }}
                    >
                      <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 12,
                        flexWrap: "wrap",
                      }}>
                        <div>
                          <span className="ml-section-eyebrow">ORDER NUMBER</span>
                          <h3 style={{ fontSize: 19, margin: "7px 0" }}>
                            {order.orderNumber}
                          </h3>
                          <p style={{ margin: 0, opacity: 0.65, fontSize: 13 }}>
                            {formatDate(order.createdAt)}
                          </p>
                        </div>

                        <div style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 7,
                          alignItems: "flex-start",
                        }}>
                          <span className="ml-coming-label">
                            Order: {order.status}
                          </span>
                          <span className="ml-coming-label">
                            Payment: {order.payment?.status || "Unavailable"}
                          </span>
                        </div>
                      </div>

                      <div style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                        gap: 14,
                        marginTop: 20,
                      }}>
                        <div>
                          <small>Payment method</small>
                          <p>{displayValue(order.payment?.method)}</p>
                        </div>
                        <div>
                          <small>Subtotal</small>
                          <p>{displayValue(order.subtotalUsdt)} USDT</p>
                        </div>
                        <div>
                          <small>Delivery charge</small>
                          <p>{displayValue(order.deliveryChargeUsdt)} USDT</p>
                        </div>
                        <div>
                          <small>Order total</small>
                          <p style={{ fontWeight: 700 }}>
                            {displayValue(order.totalUsdt)} {order.currency || "USDT"}
                          </p>
                        </div>
                      </div>

                      <div style={{ marginTop: 20 }}>
                        <strong>Ordered products</strong>
                        {(order.items || []).map((item, index) => (
                          <div
                            key={`${order.id}-item-${index}`}
                            style={{
                              padding: "12px 0",
                              borderBottom: "1px solid var(--ml-border, #e5e7eb)",
                            }}
                          >
                            <strong>{item.productName || "Product"}</strong>
                            <p style={{ margin: "5px 0", opacity: 0.7, fontSize: 13 }}>
                              {item.variantName || ""}
                              {item.sku ? `  |  SKU ${item.sku}` : ""}
                            </p>
                            <p style={{ margin: 0, fontSize: 13 }}>
                              Quantity: {displayValue(item.quantity)}
                              {"  |  "}Destination: {item.destinationCountry || "-"}
                              {"  |  "}Unit price: {displayValue(item.unitPriceUsdt)} USDT
                              {"  |  "}Line total: {displayValue(item.lineTotalUsdt)} USDT
                            </p>
                          </div>
                        ))}
                      </div>

                      {order.delivery && (
                        <div style={{ marginTop: 20 }}>
                          <strong>Delivery details</strong>
                          <div style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                            gap: 12,
                            marginTop: 10,
                          }}>
                            <div>
                              <small>Recipient</small>
                              <p>{displayValue(order.delivery.recipientName)}</p>
                            </div>
                            <div>
                              <small>Phone</small>
                              <p>{displayValue(order.delivery.recipientPhone)}</p>
                            </div>
                            <div>
                              <small>Country</small>
                              <p>{displayValue(order.delivery.countryName)}</p>
                            </div>
                            <div>
                              <small>City</small>
                              <p>{displayValue(order.delivery.city)}</p>
                            </div>
                            <div>
                              <small>State / Province</small>
                              <p>{displayValue(order.delivery.stateProvince)}</p>
                            </div>
                            <div>
                              <small>Postal code</small>
                              <p>{displayValue(order.delivery.postalCode)}</p>
                            </div>
                          </div>
                          <p style={{ marginTop: 8 }}>
                            {displayValue(order.delivery.streetAddress)}
                            {order.delivery.addressLine2
                              ? `, ${order.delivery.addressLine2}`
                              : ""}
                          </p>
                          {order.delivery.deliveryInstructions && (
                            <p style={{ fontSize: 13, opacity: 0.75 }}>
                              Instructions: {order.delivery.deliveryInstructions}
                            </p>
                          )}
                        </div>
                      )}

                                            <div style={{
                        display: "flex",
                        gap: 10,
                        flexWrap: "wrap",
                        marginTop: 20,
                      }}>
                        <button
                          type="button"
                          className="ml-nav-main"
                          onClick={() => void openCustomerOrderProof(order)}
                          disabled={openingCustomerOrderProofId === order.id}
                        >
                          {openingCustomerOrderProofId === order.id
                            ? "Opening proof..."
                            : "Open payment proof"}
                        </button>

                        {["paid", "dispatched", "in_transit"].includes(String(order.status)) && (
                          <button
                            type="button"
                            className="ml-nav-main active"
                            disabled={customerOrderActionId === order.id}
                            onClick={() => void markOrderDelivered(order)}
                          >
                            {customerOrderActionId === order.id
                              ? "Updating delivery..."
                              : "Order Delivered to Customer"}
                          </button>
                        )}

                        {order.status === "delivered" && (
                          <span style={{ alignSelf: "center", fontWeight: 600 }}>
                            Delivered - Awaiting customer confirmation
                          </span>
                        )}

                        {order.status === "completed" && (
                          <span style={{ alignSelf: "center", fontWeight: 600 }}>
                            Customer confirmed - Reseller payment released
                          </span>
                        )}

                        {order.payment?.status === "pending" && (
                          <>
                            <button
                              type="button"
                              className="ml-nav-main active"
                              disabled={customerOrderActionId === order.id}
                              onClick={() => void reviewCustomerOrderPayment(order, "approve")}
                            >
                              {customerOrderActionId === order.id
                                ? "Processing..."
                                : "Verify & approve payment"}
                            </button>
                            <button
                              type="button"
                              className="ml-nav-main"
                              disabled={customerOrderActionId === order.id}
                              onClick={() => void reviewCustomerOrderPayment(order, "reject")}
                            >
                              Reject payment
                            </button>
                          </>
                        )}
                      </div>

                      <p style={{ fontSize: 12, opacity: 0.6, marginTop: 10 }}>
                        Payment proof opens through a secure temporary link. Approving a payment posts its settlement to the ledger; rejecting it cancels the order and releases reserved stock.
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>          ) : activeSection === "wallet" ? (
            <section>
              <div className="ml-section-heading">
                <div>
                  <span className="ml-section-eyebrow">
                    FINANCIAL OPERATIONS
                  </span>
                  <h2>Wallet & Deposits</h2>
                  <p style={{ opacity: 0.7, marginTop: 6 }}>
                    Verify incoming reseller payments and approve wallet deposits.
                  </p>
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    className="ml-nav-main"
                    onClick={() => setShowBankForm((current) => !current)}
                  >
                    {showBankForm ? "Close bank form" : "+ Record bank transfer"}
                  </button>

                  <button
                    className="ml-nav-main"
                    onClick={() => {
                      void loadDeposits();
                      void loadDepositAddresses();
                    }}
                    disabled={loadingDeposits || loadingAddresses}
                  >
                    {loadingDeposits || loadingAddresses ? "Loading..." : "Refresh Refresh"}
                  </button>
                </div>
              </div>

              <article
                className="ml-stat-card"
                style={{
                  textAlign: "left",
                  padding: 22,
                  margin: "20px 0",
                }}
              >
                <div>
                  <span className="ml-section-eyebrow">
                    CRYPTO CONFIGURATION
                  </span>
                  <h3 style={{ marginTop: 6 }}>Receiving wallet addresses</h3>
                  <p style={{ opacity: 0.7, fontSize: 13, lineHeight: 1.6 }}>
                    Configure the official MercaLoop-controlled wallet addresses
                    that resellers will use when submitting crypto deposits.
                    Only enter addresses controlled by MercaLoop.
                  </p>
                </div>

                {addressError && (
                  <p role="alert" style={{ color: "#b42318", margin: "12px 0" }}>
                    {addressError}
                  </p>
                )}

                {addressMessage && (
                  <p role="status" style={{ color: "#287a43", margin: "12px 0" }}>
                    {addressMessage}
                  </p>
                )}

                <form
                  onSubmit={(event) => void saveDepositAddress(event)}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                    gap: 16,
                    marginTop: 18,
                  }}
                >
                  <label>
                    <span style={fieldLabelStyle}>Payment asset *</span>
                    <select
                      style={inputStyle}
                      value={addressAsset}
                      onChange={(event) =>
                        changeAddressAsset(event.target.value as DepositAsset)
                      }
                      disabled={savingAddress}
                    >
                      <option value="USDT">USDT</option>
                      <option value="BTC">BTC</option>
                      <option value="ETH">ETH</option>
                    </select>
                  </label>

                  <label>
                    <span style={fieldLabelStyle}>Network *</span>
                    <select
                      style={inputStyle}
                      value={addressNetwork}
                      onChange={(event) =>
                        setAddressNetwork(event.target.value as DepositNetwork)
                      }
                      disabled={savingAddress || addressAsset !== "USDT"}
                    >
                      {addressAsset === "USDT" ? (
                        <>
                          <option value="TRC20">TRC20</option>
                          <option value="BEP20">BEP20</option>
                        </>
                      ) : addressAsset === "BTC" ? (
                        <option value="BITCOIN">Bitcoin</option>
                      ) : (
                        <option value="ETHEREUM">Ethereum</option>
                      )}
                    </select>
                  </label>

                  <label style={{ gridColumn: "1 / -1" }}>
                    <span style={fieldLabelStyle}>Official receiving wallet address *</span>
                    <input
                      style={inputStyle}
                      value={walletAddress}
                      onChange={(event) => setWalletAddress(event.target.value)}
                      placeholder="Enter the actual MercaLoop-controlled wallet address"
                      maxLength={500}
                      required
                      disabled={savingAddress}
                    />
                  </label>

                  <label style={{ gridColumn: "1 / -1" }}>
                    <span style={fieldLabelStyle}>Reason for configuration *</span>
                    <input
                      style={inputStyle}
                      value={addressReason}
                      onChange={(event) => setAddressReason(event.target.value)}
                      placeholder="e.g. Initial official USDT TRC20 receiving wallet"
                      maxLength={1000}
                      required
                      disabled={savingAddress}
                    />
                  </label>

                  <div style={{ gridColumn: "1 / -1" }}>
                    <button
                      className="ml-nav-main active"
                      type="submit"
                      disabled={savingAddress}
                    >
                      {savingAddress ? "Saving address..." : "Save receiving address"}
                    </button>
                  </div>
                </form>

                <div
                  style={{
                    marginTop: 18,
                    padding: 13,
                    borderRadius: 9,
                    background: "rgba(180, 120, 20, 0.08)",
                    border: "1px solid rgba(180, 120, 20, 0.2)",
                    fontSize: 13,
                    lineHeight: 1.6,
                  }}
                >
                  <strong>Important:</strong> Saving a new address for an
                  asset/network replaces the previously active address for
                  that same combination. The previous address is deactivated,
                  not deleted. Verify the asset and network carefully before
                  saving.
                </div>

                <div style={{ marginTop: 26 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      flexWrap: "wrap",
                    }}
                  >
                    <h3 style={{ margin: 0 }}>Currently active addresses</h3>
                    <button
                      className="ml-nav-main"
                      type="button"
                      onClick={() => void loadDepositAddresses()}
                      disabled={loadingAddresses}
                    >
                      {loadingAddresses ? "Loading..." : "Refresh Refresh addresses"}
                    </button>
                  </div>

                  {loadingAddresses ? (
                    <p style={{ marginTop: 16 }}>Loading receiving addresses...</p>
                  ) : depositAddresses.length === 0 ? (
                    <div
                      style={{
                        padding: 18,
                        marginTop: 14,
                        borderRadius: 10,
                        border: "1px dashed var(--ml-border, #d9dee7)",
                      }}
                    >
                      <strong>No active receiving addresses configured</strong>
                      <p style={{ opacity: 0.7, fontSize: 13, marginBottom: 0 }}>
                        Resellers will not be able to submit crypto deposits
                        for a network until its official receiving address
                        has been configured.
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
                      {depositAddresses.map((address) => (
                        <div
                          key={address.id}
                          style={{
                            padding: 16,
                            border: "1px solid var(--ml-border, #d9dee7)",
                            borderRadius: 10,
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                            gap: 12,
                          }}
                        >
                          <div>
                            <small>Asset</small>
                            <p style={{ margin: "5px 0", fontWeight: 700 }}>
                              {address.paymentAsset}
                            </p>
                          </div>

                          <div>
                            <small>Network</small>
                            <p style={{ margin: "5px 0", fontWeight: 600 }}>
                              {address.paymentNetwork}
                            </p>
                          </div>

                          <div style={{ gridColumn: "1 / -1" }}>
                            <small>Active receiving address</small>
                            <p
                              style={{
                                margin: "5px 0",
                                overflowWrap: "anywhere",
                                fontSize: 13,
                                fontWeight: 600,
                              }}
                            >
                              {address.walletAddress}
                            </p>
                          </div>

                          <div>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "5px 10px",
                                borderRadius: 20,
                                background: "rgba(37, 112, 72, 0.1)",
                                color: "#287a43",
                                fontSize: 12,
                                fontWeight: 700,
                              }}
                            >
                              ACTIVE
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </article>

              <div
                style={{
                  padding: 16,
                  borderRadius: 12,
                  background: "rgba(37, 112, 72, 0.07)",
                  border: "1px solid rgba(37, 112, 72, 0.2)",
                  margin: "18px 0",
                }}
              >
                <strong>Deposit approval rules</strong>
                <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: 1.6 }}>
                  Crypto: enter the final verified USDT amount.
                  Bank transfer: enter the verified USDT exchange rate.
                  Wallet credits are posted by the backend deposit ledger only after approval.
                </p>
              </div>

              {showBankForm && (
                <article
                  className="ml-stat-card"
                  style={{
                    textAlign: "left",
                    padding: 22,
                    marginBottom: 22,
                  }}
                >
                  <h3 style={{ marginTop: 0 }}>Record a bank transfer</h3>
                  <p style={{ opacity: 0.7, fontSize: 13 }}>
                    Record the reseller's payment after receiving their bank transfer proof.
                    This creates a pending deposit request; it does not credit the wallet yet.
                  </p>

                  <form
                    onSubmit={(event) => void createBankDeposit(event)}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                      gap: 16,
                      marginTop: 18,
                    }}
                  >
                    <label>
                      <span style={fieldLabelStyle}>MercaLoop UID *</span>
                      <input
                        style={inputStyle}
                        value={bankUid}
                        onChange={(event) => setBankUid(event.target.value)}
                        placeholder="e.g. 97847"
                        maxLength={5}
                        inputMode="numeric"
                        required
                      />
                    </label>

                    <label>
                      <span style={fieldLabelStyle}>Amount received *</span>
                      <input
                        style={inputStyle}
                        value={bankLocalAmount}
                        onChange={(event) => setBankLocalAmount(event.target.value)}
                        placeholder="e.g. 25000"
                        type="number"
                        min="0.01"
                        step="any"
                        required
                      />
                    </label>

                    <label>
                      <span style={fieldLabelStyle}>Local currency *</span>
                      <input
                        style={inputStyle}
                        value={bankCurrency}
                        onChange={(event) => setBankCurrency(event.target.value.toUpperCase())}
                        placeholder="PKR"
                        maxLength={3}
                        required
                      />
                    </label>

                    <label>
                      <span style={fieldLabelStyle}>Bank payment reference</span>
                      <input
                        style={inputStyle}
                        value={bankReference}
                        onChange={(event) => setBankReference(event.target.value)}
                        placeholder="Bank transaction reference"
                        maxLength={200}
                      />
                    </label>


<label style={{ gridColumn: "1 / -1" }}>
  <span style={fieldLabelStyle}>Bank payment proof *</span>
  <input
    style={inputStyle}
    type="file"
    accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
    onChange={(event) =>
      setBankProofFile(event.target.files?.[0] || null)
    }
    required
  />
  <small style={{ display: "block", marginTop: 6, opacity: 0.65 }}>
    JPG, PNG, WEBP or PDF. Maximum size: 5 MB.
    {bankProofFile ? ` Selected: ${bankProofFile.name}` : ""}
  </small>
</label>


                    <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button
                        className="ml-nav-main active"
                        type="submit"
                        disabled={savingBankDeposit}
                      >
                        {savingBankDeposit ? "Recording..." : "Record pending deposit"}
                      </button>

                      <button
                        className="ml-nav-main"
                        type="button"
                        onClick={() => setShowBankForm(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                </article>
              )}

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  flexWrap: "wrap",
                  margin: "20px 0",
                }}
              >
                {(["pending", "approved", "rejected", "all"] as DepositStatus[]).map((status) => (
                  <button
                    key={status}
                    className={`ml-nav-main ${depositStatus === status ? "active" : ""}`}
                    onClick={() => setDepositStatus(status)}
                  >
                    {status === "all"
                      ? "All deposits"
                      : status.charAt(0).toUpperCase() + status.slice(1)}
                  </button>
                ))}
              </div>

              {depositError && (
                <p role="alert" style={{ color: "#b42318", margin: "12px 0" }}>
                  {depositError}
                </p>
              )}

              {depositMessage && (
                <p role="status" style={{ color: "#287a43", margin: "12px 0" }}>
                  {depositMessage}
                </p>
              )}

              {loadingDeposits ? (
                <p>Loading deposit requests...</p>
              ) : deposits.length === 0 ? (
                <div className="ml-admin-placeholder">
                  <div className="ml-admin-placeholder-icon"><DashboardIcon name="wallet" size={26} /></div>
                  <h2>No {depositStatus === "all" ? "" : depositStatus + " "}deposits found</h2>
                  <p>
                    Deposit requests submitted by resellers or recorded by admins will appear here.
                  </p>
                </div>
              ) : (
                <div style={{ display: "grid", gap: 16 }}>
                  {deposits.map((deposit) => (
                    <article
                      key={deposit.id}
                      className="ml-stat-card"
                      style={{
                        textAlign: "left",
                        padding: 22,
                        overflowWrap: "anywhere",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 12,
                          flexWrap: "wrap",
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: 18 }}>
                            {deposit.displayName || "Reseller"}
                          </strong>
                          <p style={{ margin: "6px 0", opacity: 0.7 }}>
                            MercaLoop UID: {deposit.mercaloopUid || "-"}
                          </p>
                          <small>
                            Request: {deposit.requestNumber || deposit.id}
                          </small>
                        </div>

                        <span className="ml-coming-label">
                          {deposit.status}
                        </span>
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                          gap: 14,
                          marginTop: 20,
                        }}
                      >
                        <div>
                          <small>Payment method</small>
                          <p style={{ margin: "5px 0", fontWeight: 600 }}>
                            {deposit.paymentMethod === "crypto"
                              ? "USDT Crypto"
                              : deposit.paymentMethod === "bank_transfer"
                                ? "Bank transfer"
                                : displayValue(deposit.paymentMethod)}
                          </p>
                        </div>

                        {deposit.paymentMethod === "crypto" ? (
                          <>
                            <div>
                              <small>Submitted crypto amount</small>
                              <p style={{ margin: "5px 0", fontWeight: 600 }}>
                                {displayValue(deposit.paymentAmount)} {deposit.paymentAsset || ""}
                              </p>
                            </div>
                            <div>
                              <small>Network</small>
                              <p style={{ margin: "5px 0" }}>
                                {displayValue(deposit.paymentNetwork)}
                              </p>
                            </div>
                            <div>
                              <small>Receiving address</small>
                              <p style={{ margin: "5px 0", fontSize: 12 }}>
                                {displayValue(deposit.receivingAddress)}
                              </p>
                            </div>
                            <div>
                              <small>Blockchain transaction ID</small>
                              <p style={{ margin: "5px 0", fontSize: 12 }}>
                                {displayValue(deposit.paymentReference)}
                              </p>
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <small>Bank amount received</small>
                              <p style={{ margin: "5px 0", fontWeight: 600 }}>
                                {displayValue(deposit.localAmount)} {deposit.localCurrency || ""}
                              </p>
                            </div>
                            <div>
                              <small>Bank payment reference</small>
                              <p style={{ margin: "5px 0" }}>
                                {displayValue(deposit.paymentReference)}
                              </p>
                            </div>
                            <div>
                              <small>Recorded exchange rate</small>
                              <p style={{ margin: "5px 0" }}>
                                {displayValue(deposit.exchangeRateUsdt)}
                              </p>
                            </div>
                          </>
                        )}

                        <div>
                          <small>Approved USDT amount</small>
                          <p style={{ margin: "5px 0", fontWeight: 600 }}>
                            {displayValue(deposit.amountUsdt)} USDT
                          </p>
                        </div>

                        <div>
                          <small>Submitted</small>
                          <p style={{ margin: "5px 0" }}>
                            {formatDate(deposit.createdAt)}
                          </p>
                        </div>
                      </div>


{deposit.proofStoragePath && (
  <div style={{ marginTop: 16 }}>
    <button
      type="button"
      className="ml-nav-main"
      onClick={() => openDepositProof(deposit)}
      disabled={openingProofId === deposit.id}
    >
      {openingProofId === deposit.id
        ? "Opening payment proof..."
        : "Open payment proof"}
    </button>
    <p style={{ fontSize: 12, opacity: 0.65, marginTop: 6 }}>
      Secure private link. Expires after 120 seconds.
    </p>
  </div>
)}


                      {deposit.reviewReason && (
                        <div style={{ marginTop: 14 }}>
                          <small>Review reason</small>
                          <p style={{ margin: "5px 0" }}>
                            {deposit.reviewReason}
                          </p>
                        </div>
                      )}

                      {deposit.ledgerTransactionId && (
                        <div style={{ marginTop: 12 }}>
                          <small>Ledger transaction ID</small>
                          <p style={{ margin: "5px 0", fontSize: 12 }}>
                            {deposit.ledgerTransactionId}
                          </p>
                        </div>
                      )}

                      {deposit.status === "pending" && (
                        <div
                          style={{
                            display: "flex",
                            gap: 10,
                            marginTop: 20,
                            flexWrap: "wrap",
                          }}
                        >
                          <button
                            className="ml-nav-main active"
                            disabled={depositActionId === deposit.id}
                            onClick={() => void reviewDeposit(deposit, "approved")}
                          >
                            {depositActionId === deposit.id
                              ? "Processing..."
                              : "Verify & approve"}
                          </button>

                          <button
                            className="ml-nav-main"
                            disabled={depositActionId === deposit.id}
                            onClick={() => void reviewDeposit(deposit, "rejected")}
                          >
                            Reject deposit
                          </button>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : activeSection === "products" ? (
  <>
    <CatalogueBulkImport getAccessToken={getAccessToken} />
    <CatalogueManagement getAccessToken={getAccessToken} />
  </>
) : activeSection === "support" ? (
  <AdminCustomerSupport getAccessToken={getAccessToken} />
) : activeSection === "withdrawals" ? (
  <AdminWithdrawals getAccessToken={getAccessToken} />
) : (
  <section className="ml-admin-placeholder">
              <span className="ml-section-eyebrow">ADMINISTRATION</span>
              <div className="ml-admin-placeholder-icon"><DashboardIcon name="layout-dashboard" size={26} /></div>
              <h2>{currentItem?.label}</h2>
              <p>
                This section will be connected to its backend functionality
                as we build the admin modules.
              </p>
              <span className="ml-coming-label">MODULE IN DEVELOPMENT</span>
            </section>
          )}

          <footer className="ml-dashboard-footer">
            <span>(c) 2026 MercaLoop. All rights reserved.</span>
            <span>Admin Control Center</span>
          </footer>
        </div>
      </main>
    </div>
  );
}


"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "../../src/lib/supabase";
import "./dashboard.css";
import ResellerWithdrawals from "../../components/reseller-withdrawals";
import DashboardMessaging from "../../components/dashboard-messaging";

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
  Eye,
  EyeOff,
  Clock3,
  CircleHelp,
  Plus,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  MessageCircle,
  Home,
  LogOut,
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
  plus: Plus,
  "chevron-down": ChevronDown,
  "chevron-right": ChevronRight,
  refresh: RefreshCw,
  "message-circle": MessageCircle,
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

type Profile = {
  uid?: string;
  displayName?: string | null;
  phone?: string | null;
  status?: string | null;
  createdAt?: string | null;
};

type ResellerApplication = {
  id?: string;
  status?: string;
  city?: string | null;
  businessName?: string | null;
  reviewedAt?: string | null;
  reviewReason?: string | null;
  createdAt?: string | null;
};

type Country = {
  id: string;
  name: string;
  iso2Code: string;
  iso3Code: string;
};

type ProfileResponse = {
  exists: boolean;
  profile: Profile | null;
  roles: string[];
  resellerAccess?: boolean;
  resellerApplication: ResellerApplication | null;
};

type WalletResponse = {
  walletId: string;
  userId: string;
  currency: string;
  status: string;
  balance: string;
};

type DepositAsset = "USDT" | "BTC" | "ETH";
type DepositNetwork = "TRC20" | "BEP20" | "BITCOIN" | "ETHEREUM";

type DepositAddress = {
  id: string;
  paymentAsset: DepositAsset;
  paymentNetwork: DepositNetwork;
  walletAddress: string;
};

type DepositRequest = {
  id: string;
  requestNumber?: string | null;
  amountUsdt?: string | null;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  paymentAsset?: DepositAsset | null;
  paymentAmount?: string | null;
  paymentNetwork?: DepositNetwork | null;
  receivingAddress?: string | null;
  status: string;
  reviewReason?: string | null;
  createdAt?: string | null;
  reviewedAt?: string | null;
};

type EntitlementPurchaseItem = {
  id: string;
  productVariantId: string;
  countryId: string;
  quantity: number;
  unitPriceUsdt: string;
  lineTotalUsdt: string;
  costUsdt?: string | null;
};

type EntitlementPurchase = {
  id: string;
  purchaseNumber: string;
  status: string;
  totalAmountUsdt: string;
  createdAt: string;
  completedAt?: string | null;
  items: EntitlementPurchaseItem[];
};
type EntitlementCatalogueProduct = {
  productId: string;
  productName: string;
  productSlug: string;
  productDescription: string | null;
  categoryName: string;
  productVariantId: string;
  variantName: string;
  sku: string;
  attributes: Record<string, unknown> | null;
  countryId: string;
  countryName: string;
  countryCode: string;
  unitPriceUsdt: string;
  imageUrl: string | null;
  imageAltText: string | null;
};
type ShopResponse = {
  id: string;
  name: string;
  slug: string;
  status: string;
  storefrontConfig?: Record<string, unknown> | null;
};
type ShopProductOption = {
  productVariantId: string;
  countryId: string;
  productId: string;
  productName: string;
  productDescription: string | null;
  variantName: string;
  sku: string;
  countryName: string;
  countryCode: string;
  availableQuantity: number;
  imageUrl: string | null;
  selected: boolean;
  sellingPriceUsdt: string | null;
};
type CustomerOrderItem = {
  id: string;
  productName: string;
  variantName: string | null;
  sku: string | null;
  destinationCountry: string;
  quantity: number;
  unitPriceUsdt: string;
  lineTotalUsdt: string;
  costUsdt?: string | null;
};

type CustomerOrder = {
  id: string;
  orderNumber: string;
  status: string;
  subtotalUsdt: string;
  deliveryChargeUsdt: string;
  totalUsdt: string;
  currency: string;
  delivery: {
    recipientName: string;
    recipientPhone: string;
    countryName: string;
    streetAddress: string;
    addressLine2: string | null;
    city: string;
    stateProvince: string | null;
    postalCode: string | null;
    deliveryInstructions: string | null;
  };
  payment: {
    method: string;
    status: string;
  } | null;
  items: CustomerOrderItem[];
  paidAt: string | null;
  dispatchedAt: string | null;
  courierName: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  dispatchNote: string | null;
  inTransitAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
};
type DashboardPageKey =
  | "overview"
  | "account-details"
  | "account-security"
  | "reseller-status"
  | "reseller-entitlements"
  | "reseller-shop"
  | "orders"
  | "activity"
  | "sales-tools"
  | "wallet-overview"
  | "wallet-deposit"
  | "wallet-deposit-history"
  | "wallet-withdraw"
  | "wallet-withdraw-history"
  | "customer-support"
  | "product-chats";

type NavigationGroup = {
  id: string;
  label: string;
  icon: string;
  children: {
    id: DashboardPageKey;
    label: string;
  }[];
};

const API_URL = process.env.NEXT_PUBLIC_API_URL;

const navigationGroups: NavigationGroup[] = [
  {
    id: "account",
    label: "My Account",
    icon: "user-round",
    children: [
      { id: "account-details", label: "Personal Details" },
      { id: "account-security", label: "Account Security" },
    ],
  },
  {
    id: "reseller",
    label: "Reseller Access",
    icon: "shopping-cart",
    children: [
      { id: "reseller-status", label: "Application Status" },
      { id: "reseller-entitlements", label: "Entitlements" },
      { id: "reseller-shop", label: "My Shop" },
      { id: "sales-tools", label: "Sales Tools" },
    ],
  },
  {
    id: "activity",
    label: "Orders & Activity",
    icon: "shopping-cart",
    children: [
      { id: "orders", label: "My Orders" },
      { id: "activity", label: "Sales & Activity" },
    ],
  },
  {
    id: "messages",
    label: "Messages",
    icon: "message-circle",
    children: [
      { id: "customer-support", label: "Customer Support" },
      { id: "product-chats", label: "Product Chats" },
    ],
  },
  {
    id: "wallet",
    label: "Wallet",
    icon: "wallet",
    children: [
      { id: "wallet-overview", label: "Wallet Overview" },
      { id: "wallet-deposit", label: "Deposit" },
      { id: "wallet-deposit-history", label: "Deposit History" },
      { id: "wallet-withdraw", label: "Withdraw" },
      { id: "wallet-withdraw-history", label: "Withdrawal History" },
    ],
  },
];

const networkOptions: {
  asset: DepositAsset;
  network: DepositNetwork;
  label: string;
}[] = [
  { asset: "USDT", network: "TRC20", label: "USDT - TRC20" },
  { asset: "USDT", network: "BEP20", label: "USDT - BEP20" },
  { asset: "BTC", network: "BITCOIN", label: "Bitcoin - BTC" },
  { asset: "ETH", network: "ETHEREUM", label: "Ethereum - ETH" },
];

function getApiError(body: unknown, fallback: string): string {
  if (
    body &&
    typeof body === "object" &&
    "message" in body
  ) {
    const message = (body as { message?: unknown }).message;

    if (typeof message === "string") {
      return message;
    }

    if (
      Array.isArray(message) &&
      message.every((item) => typeof item === "string")
    ) {
      return message.join(", ");
    }
  }

  return fallback;
}

function formatDecimal(value?: string | null): string {
  if (!value) return "-";
  if (!/^-?\d+(\.\d+)?$/.test(value)) return value;

  return value.replace(/(\.\d*?[1-9])0+$|\.0+$/, "$1");
}

function formatDepositStatus(status?: string | null): string {
  if (!status) return "Unknown";

  return status
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function DashboardPage() {
  const router = useRouter();
  const proofInputRef = useRef<HTMLInputElement>(null);

  const [data, setData] = useState<ProfileResponse | null>(null);
  const [profileEditName, setProfileEditName] = useState("");
  const [profileEditPhone, setProfileEditPhone] = useState("");
  const [profileEditSaving, setProfileEditSaving] = useState(false);
  const [profileEditError, setProfileEditError] = useState("");
  const [profileEditSuccess, setProfileEditSuccess] = useState("");

  useEffect(() => {
    setProfileEditName(data?.profile?.displayName ?? "");
    setProfileEditPhone(data?.profile?.phone ?? "");
  }, [data?.profile?.displayName, data?.profile?.phone]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);

  const [securityPassword, setSecurityPassword] = useState("");
  const [securityConfirmPassword, setSecurityConfirmPassword] = useState("");
  const [securityPasswordVisible, setSecurityPasswordVisible] = useState(false);
  const [securityConfirmVisible, setSecurityConfirmVisible] = useState(false);
  const [securitySubmitting, setSecuritySubmitting] = useState(false);
  const [securityError, setSecurityError] = useState("");
  const [securitySuccess, setSecuritySuccess] = useState("");

  const [activePage, setActivePage] =
    useState<DashboardPageKey>("overview");

  const [expandedGroup, setExpandedGroup] = useState<string>("");

  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState("");

  const [depositAddresses, setDepositAddresses] = useState<DepositAddress[]>([]);
  const [depositRequests, setDepositRequests] = useState<DepositRequest[]>([]);
  const [depositLoading, setDepositLoading] = useState(false);
  const [depositError, setDepositError] = useState("");
  const [depositSuccess, setDepositSuccess] = useState("");
  const [entitlementPurchases, setEntitlementPurchases] =
    useState<EntitlementPurchase[]>([]);
  const [entitlementLoading, setEntitlementLoading] = useState(false);
  const [entitlementError, setEntitlementError] = useState("");
  const [entitlementCatalogue, setEntitlementCatalogue] =
    useState<EntitlementCatalogueProduct[]>([]);
  const [entitlementCatalogueLoading, setEntitlementCatalogueLoading] =
    useState(false);
  const [entitlementCatalogueError, setEntitlementCatalogueError] =
    useState("");
  const [entitlementQuantities, setEntitlementQuantities] =
    useState<Record<string, string>>({});
  const [entitlementPurchaseSubmitting, setEntitlementPurchaseSubmitting] =
    useState("");
  const [entitlementPurchaseMessage, setEntitlementPurchaseMessage] =
    useState("");
  const [entitlementPurchaseError, setEntitlementPurchaseError] =
    useState("");
  // MERCALOOP CUSTOMER RESELLER APPLICATION
  const [resellerCountries, setResellerCountries] = useState<Country[]>([]);
  const [resellerCountriesLoading, setResellerCountriesLoading] = useState(false);
  const [resellerCountriesError, setResellerCountriesError] = useState("");
  const [resellerApplicationOpen, setResellerApplicationOpen] = useState(false);
  const [resellerCountryId, setResellerCountryId] = useState("");
  const [resellerCity, setResellerCity] = useState("");
  const [resellerBusinessName, setResellerBusinessName] = useState("");
  const [resellerSellingExperience, setResellerSellingExperience] = useState("");
  const [resellerApplicationReason, setResellerApplicationReason] = useState("");
  const [resellerApplicationSubmitting, setResellerApplicationSubmitting] = useState(false);
  const [resellerApplicationError, setResellerApplicationError] = useState("");

  const [shop, setShop] = useState<ShopResponse | null>(null);
  const [shopName, setShopName] = useState("");
  const [shopSlug, setShopSlug] = useState("");
  const [shopDescription, setShopDescription] = useState("");
  const [shopLogoUrl, setShopLogoUrl] = useState("");
  const [shopLoading, setShopLoading] = useState(false);
  const [shopSaving, setShopSaving] = useState(false);
  const [shopError, setShopError] = useState("");
  const [shopSuccess, setShopSuccess] = useState("");
  const [shopProducts, setShopProducts] = useState<ShopProductOption[]>([]);
  const [shopProductsLoading, setShopProductsLoading] = useState(false);
  const [shopProductsError, setShopProductsError] = useState("");
  const [shopProductsSuccess, setShopProductsSuccess] = useState("");
  const [shopProductPrices, setShopProductPrices] = useState<Record<string, string>>({});
  const [shopProductSavingKey, setShopProductSavingKey] = useState("");
  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [resellerOrders, setResellerOrders] = useState<CustomerOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const [salesPeriod, setSalesPeriod] = useState("all");
  const [salesStatus, setSalesStatus] = useState("all");

  const [orderActionId, setOrderActionId] = useState("");
  const [orderActionMessage, setOrderActionMessage] = useState("");

  const [selectedNetwork, setSelectedNetwork] =
    useState<DepositNetwork>("TRC20");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [depositSubmitting, setDepositSubmitting] = useState(false);

  async function handleProfileSave() {
    setProfileEditError("");
    setProfileEditSuccess("");

    const name = profileEditName.trim();
    const phone = profileEditPhone.trim();

    if (!name) {
      setProfileEditError("Please enter your full name.");
      return;
    }

    if (name.length > 120) {
      setProfileEditError("Full name cannot exceed 120 characters.");
      return;
    }

    if (phone) {
      const digits = phone.replace(/\D/g, "");
      if (
        !/^[+0-9()\s.-]+$/.test(phone) ||
        digits.length < 7 ||
        digits.length > 20
      ) {
        setProfileEditError("Please enter a valid international phone number.");
        return;
      }
    }

    if (!API_URL) {
      setProfileEditError("API address is not configured.");
      return;
    }

    setProfileEditSaving(true);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const session = sessionData.session;
      if (!session) {
        router.replace("/login");
        return;
      }

      const response = await fetch(`${API_URL}/auth/me`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ displayName: name, phone }),
        cache: "no-store",
      });

      const result = (await response.json()) as {
        success?: boolean;
        profile?: Profile;
        message?: unknown;
      };

      if (!response.ok || !result.profile) {
        throw new Error(
          getApiError(result, "Unable to save your profile. Please try again."),
        );
      }

      setData((current) =>
        current
          ? { ...current, profile: result.profile ?? current.profile }
          : current,
      );
      setProfileEditName(result.profile.displayName ?? "");
      setProfileEditPhone(result.profile.phone ?? "");
      setProfileEditSuccess("Your personal details have been updated.");
    } catch (error) {
      setProfileEditError(
        error instanceof Error
          ? error.message
          : "Unable to save your profile. Please try again.",
      );
    } finally {
      setProfileEditSaving(false);
    }
  }

  const selectedOption = networkOptions.find(
    (option) => option.network === selectedNetwork,
  );

  const selectedAddress = depositAddresses.find(
    (address) =>
      address.paymentNetwork === selectedNetwork &&
      address.paymentAsset === selectedOption?.asset,
  );

  const pageTitles: Record<DashboardPageKey, string> = {
    overview: "Dashboard Overview",
    "account-details": "Personal Details",
    "account-security": "Account Security",
    "reseller-status": "Reseller Application",
    "reseller-entitlements": "My Entitlements",
    "reseller-shop": "My Shop",
    orders: "My Orders",
    activity: "Sales & Activity",
    "sales-tools": "Sales Tools",
    "wallet-overview": "Wallet Overview",
    "wallet-deposit": "Deposit Funds",
    "wallet-deposit-history": "Deposit History",
    "wallet-withdraw": "Withdraw Funds",
    "wallet-withdraw-history": "Withdrawal History",
    "customer-support": "Customer Support",
    "product-chats": "Product Chats",
  };

  async function loadDepositData(accessToken: string) {
    if (!API_URL) return;

    setDepositLoading(true);
    setDepositError("");

    try {
      const headers = {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      };

      const [addressesResponse, requestsResponse] = await Promise.all([
        fetch(`${API_URL}/wallet/deposits/addresses`, {
          method: "GET",
          headers,
          cache: "no-store",
        }),
        fetch(`${API_URL}/wallet/deposits/mine`, {
          method: "GET",
          headers,
          cache: "no-store",
        }),
      ]);

      if (
        addressesResponse.status === 401 ||
        requestsResponse.status === 401
      ) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      if (!addressesResponse.ok) {
        const body = await addressesResponse.json().catch(() => null);
        throw new Error(
          getApiError(body, "Unable to load deposit addresses."),
        );
      }

      if (!requestsResponse.ok) {
        const body = await requestsResponse.json().catch(() => null);
        throw new Error(
          getApiError(body, "Unable to load deposit history."),
        );
      }

      const addresses =
        (await addressesResponse.json()) as DepositAddress[];

      const requests =
        (await requestsResponse.json()) as DepositRequest[];

      setDepositAddresses(Array.isArray(addresses) ? addresses : []);
      setDepositRequests(Array.isArray(requests) ? requests : []);
    } catch (err) {
      setDepositError(
        err instanceof Error
          ? err.message
          : "Unable to load deposit information.",
      );
    } finally {
      setDepositLoading(false);
    }
  }

  async function refreshDepositData() {
    const { data: sessionData } = await supabase.auth.getSession();

    if (sessionData.session) {
      await loadDepositData(sessionData.session.access_token);
    }
  }

  async function loadEntitlementPurchases(accessToken: string) {
    if (!API_URL) return;

    setEntitlementLoading(true);
    setEntitlementError("");

    try {
      const response = await fetch(
        `${API_URL}/entitlements/purchases/mine`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          cache: "no-store",
        },
      );

      if (response.status === 401) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          getApiError(body, "Unable to load entitlement purchases."),
        );
      }

      const result = await response.json();
      setEntitlementPurchases(Array.isArray(result) ? result : []);
    } catch (err) {
      setEntitlementError(
        err instanceof Error
          ? err.message
          : "Unable to load entitlement purchases.",
      );
    } finally {
      setEntitlementLoading(false);
    }
  }

  async function refreshEntitlementPurchases() {
    const { data: sessionData } = await supabase.auth.getSession();

    if (sessionData.session) {
      await loadEntitlementPurchases(sessionData.session.access_token);
    }
  }
  async function loadEntitlementCatalogue(accessToken: string) {
    if (!API_URL) {
      setEntitlementCatalogueError("API address is not configured.");
      return;
    }

    setEntitlementCatalogueLoading(true);
    setEntitlementCatalogueError("");

    try {
      const response = await fetch(`${API_URL}/entitlements/catalogue`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      });

      if (response.status === 401) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          getApiError(result, "Unable to load the purchase catalogue."),
        );
      }

      const products = Array.isArray(result?.products)
        ? result.products
        : [];

      setEntitlementCatalogue(products);
    } catch (err) {
      setEntitlementCatalogueError(
        err instanceof Error
          ? err.message
          : "Unable to load the purchase catalogue.",
      );
    } finally {
      setEntitlementCatalogueLoading(false);
    }
  }

  async function refreshEntitlementCatalogue() {
    const { data: sessionData } = await supabase.auth.getSession();

    if (sessionData.session) {
      await loadEntitlementCatalogue(sessionData.session.access_token);
    }
  }

  async function purchaseEntitlement(item: EntitlementCatalogueProduct) {
    if (!API_URL) {
      setEntitlementPurchaseError("API address is not configured.");
      return;
    }

    const key = `${item.productVariantId}:${item.countryId}`;
    const quantity = Number(entitlementQuantities[key] ?? "1");

    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      setEntitlementPurchaseError("Enter a valid quantity of at least 1.");
      return;
    }

    setEntitlementPurchaseSubmitting(key);
    setEntitlementPurchaseError("");
    setEntitlementPurchaseMessage("");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !sessionData.session) {
        throw new Error("Your session has expired. Please log in again.");
      }

      const accessToken = sessionData.session.access_token;

      const response = await fetch(`${API_URL}/entitlements/purchases`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          items: [
            {
              productVariantId: item.productVariantId,
              countryId: item.countryId,
              quantity,
            },
          ],
        }),
      });

      if (response.status === 401) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          getApiError(result, "Unable to complete this purchase."),
        );
      }

      setEntitlementPurchaseMessage(
        "Purchase completed successfully. Your entitlement stock has been updated.",
      );

      setEntitlementQuantities((current) => ({
        ...current,
        [key]: "1",
      }));

      await loadEntitlementPurchases(accessToken);
      await loadMyShop(accessToken);
      await loadEntitlementCatalogue(accessToken);
    } catch (err) {
      setEntitlementPurchaseError(
        err instanceof Error
          ? err.message
          : "Unable to complete this purchase.",
      );
    } finally {
      setEntitlementPurchaseSubmitting("");
    }
  }
  async function runOrderFulfilmentAction(orderId: string) {
    setOrderActionId(orderId);
    setOrderActionMessage("");
    setOrdersError("");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const session = sessionData.session;
      if (!session) {
        router.replace("/login");
        return;
      }

      const response = await fetch(
        `${API_URL}/customer-orders/${encodeURIComponent(orderId)}/confirm-delivery`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
        },
      );

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(
          getApiError(result, "Unable to confirm delivery."),
        );
      }

      setOrderActionMessage("Delivery confirmed successfully. Reseller payment has been released.");
      await loadOrders(
        session.access_token,
        data?.resellerAccess === true,
      );
    } catch (error) {
      setOrdersError(
        error instanceof Error ? error.message : "Unable to confirm delivery.",
      );
    } finally {
      setOrderActionId("");
    }
  }
  async function loadOrders(accessToken: string, resellerAccess: boolean) {
    setOrdersLoading(true);
    setOrdersError("");

    try {
      const headers = {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      };

      const customerResponse = await fetch(
        `${API_URL}/customer-orders/my-orders`,
        {
          method: "GET",
          headers,
          cache: "no-store",
        },
      );

      if (!customerResponse.ok) {
        const body = await customerResponse.json().catch(() => null);
        throw new Error(
          getApiError(body, "Unable to load your customer orders."),
        );
      }

      const customerResult =
        (await customerResponse.json()) as CustomerOrder[];

      let resellerResult: CustomerOrder[] = [];

      if (resellerAccess) {
        const resellerResponse = await fetch(
          `${API_URL}/customer-orders/reseller/my-orders`,
          {
            method: "GET",
            headers,
            cache: "no-store",
          },
        );

        if (!resellerResponse.ok) {
          const body = await resellerResponse.json().catch(() => null);
          throw new Error(
            getApiError(body, "Unable to load your reseller orders."),
          );
        }

        resellerResult =
          (await resellerResponse.json()) as CustomerOrder[];
      }

      setCustomerOrders(customerResult);
      setResellerOrders(resellerResult);
    } catch (err) {
      setOrdersError(
        err instanceof Error ? err.message : "Unable to load your orders.",
      );
    } finally {
      setOrdersLoading(false);
    }
  }
  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      try {
        const { data: sessionData, error: sessionError } =
          await supabase.auth.getSession();

        if (sessionError) {
          throw sessionError;
        }

        const session = sessionData.session;

        if (!session) {
          router.replace("/login");
          return;
        }

        if (!API_URL) {
          throw new Error("API address is not configured.");
        }

        const response = await fetch(`${API_URL}/auth/me`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          cache: "no-store",
        });

        if (response.status === 401) {
          await supabase.auth.signOut();
          router.replace("/login");
          return;
        }

        if (!response.ok) {
          throw new Error("Unable to load your account information.");
        }

        const result = (await response.json()) as ProfileResponse;

        if (!active) return;

        setData(result);
        await loadOrders(session.access_token, result.resellerAccess === true);

        if (result.resellerAccess === true) {
          setWalletLoading(true);
          setWalletError("");

          try {
            const walletResponse = await fetch(`${API_URL}/wallet`, {
              method: "GET",
              headers: {
                Authorization: `Bearer ${session.access_token}`,
                "Content-Type": "application/json",
              },
              cache: "no-store",
            });

            if (walletResponse.status === 401) {
              await supabase.auth.signOut();

              if (active) {
                router.replace("/login");
              }

              return;
            }

            if (!walletResponse.ok) {
              const errorBody = await walletResponse.json().catch(() => null);

              throw new Error(
                getApiError(
                  errorBody,
                  "Unable to load your reseller wallet.",
                ),
              );
            }

            const walletResult =
              (await walletResponse.json()) as WalletResponse;

            if (active) {
              setWallet(walletResult);
            }
          } catch (walletErr) {
            if (active) {
              setWalletError(
                walletErr instanceof Error
                  ? walletErr.message
                  : "Unable to load your wallet. Please try again.",
              );
            }
          } finally {
            if (active) {
              setWalletLoading(false);
            }
          }

          if (active) {
            await loadDepositData(session.access_token);
            if (active) {
              await loadEntitlementPurchases(session.access_token)
              await loadEntitlementCatalogue(session.access_token);
              await loadMyShop(session.access_token);
            }
          }
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong. Please try again.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadDashboard();

    return () => {
      active = false;
    };


  }, [router]);

  async function loadResellerCountries() {
    if (resellerCountries.length > 0 || resellerCountriesLoading) return;

    setResellerCountriesLoading(true);
    setResellerCountriesError("");

    try {
      const response = await fetch(
        `${API_URL || "http://localhost:4000"}/countries`,
        { cache: "no-store" },
      );

      if (!response.ok) {
        throw new Error("Countries could not be loaded. Please try again.");
      }

      const countries: Country[] = await response.json();
      setResellerCountries(countries);
    } catch (error) {
      setResellerCountriesError(
        error instanceof Error
          ? error.message
          : "Countries could not be loaded.",
      );
    } finally {
      setResellerCountriesLoading(false);
    }
  }

  async function openResellerApplication() {
    setResellerApplicationError("");
    setResellerApplicationOpen(true);
    await loadResellerCountries();
  }

  async function submitResellerApplication(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setResellerApplicationError("");

    if (!resellerCountryId || !resellerCity.trim()) {
      setResellerApplicationError(
        "Please select your country and enter your city.",
      );
      return;
    }

    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession();

    if (sessionError || !sessionData.session) {
      setResellerApplicationError("Your session has expired. Please sign in again.");
      return;
    }

    setResellerApplicationSubmitting(true);

    try {
      const response = await fetch(
        `${API_URL || "http://localhost:4000"}/auth/reseller-application`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${sessionData.session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            countryId: resellerCountryId,
            city: resellerCity.trim(),
            ...(resellerBusinessName.trim()
              ? { businessName: resellerBusinessName.trim() }
              : {}),
            ...(resellerSellingExperience.trim()
              ? { sellingExperience: resellerSellingExperience.trim() }
              : {}),
            ...(resellerApplicationReason.trim()
              ? { applicationReason: resellerApplicationReason.trim() }
              : {}),
          }),
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          getApiError(result, "Your application could not be submitted."),
        );
      }

      setData(result as ProfileResponse);
      setResellerApplicationOpen(false);
      setResellerCountryId("");
      setResellerCity("");
      setResellerBusinessName("");
      setResellerSellingExperience("");
      setResellerApplicationReason("");
    } catch (error) {
      setResellerApplicationError(
        error instanceof Error
          ? error.message
          : "Your application could not be submitted.",
      );
    } finally {
      setResellerApplicationSubmitting(false);
    }
  }

  async function loadMyShop(accessToken: string) {
    if (!API_URL) return;

    setShopLoading(true);
    setShopError("");

    try {
      const response = await fetch(`${API_URL}/shops/mine`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      });

      if (response.status === 401) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(getApiError(body, "Unable to load your shop."));
      }

      const result = (await response.json()) as ShopResponse;
      const config = result.storefrontConfig ?? {};

      setShop(result);
      setShopName(result.name ?? "");
      setShopSlug(result.slug ?? "");
      setShopDescription(
        typeof config.description === "string" ? config.description : "",
      );
      setShopLogoUrl(
        typeof config.logoUrl === "string" ? config.logoUrl : "",
      );
      await loadMyShopProducts(accessToken);
    } catch (err) {
      setShopError(
        err instanceof Error ? err.message : "Unable to load your shop.",
      );
    } finally {
      setShopLoading(false);
    }
  }

  async function loadMyShopProducts(accessToken: string) {
    if (!API_URL) return;

    setShopProductsLoading(true);
    setShopProductsError("");

    try {
      const response = await fetch(`${API_URL}/shops/mine/products`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      });

      if (response.status === 401) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(getApiError(body, "Unable to load your products."));
      }

      const result = (await response.json()) as ShopProductOption[];
      setShopProducts(result);

      const prices: Record<string, string> = {};
      for (const item of result) {
        const key = `${item.productVariantId}:${item.countryId}`;
        prices[key] = item.sellingPriceUsdt ?? "";
      }
      setShopProductPrices(prices);
    } catch (err) {
      setShopProductsError(
        err instanceof Error ? err.message : "Unable to load your products.",
      );
    } finally {
      setShopProductsLoading(false);
    }
  }
  async function refreshMyShop() {
    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) {
      await loadMyShop(sessionData.session.access_token);
    }
  }

  async function saveMyShop() {
    if (!API_URL) {
      setShopError("API address is not configured.");
      return;
    }

    setShopSaving(true);
    setShopError("");
    setShopSuccess("");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const session = sessionData.session;
      if (!session) {
        router.replace("/login");
        return;
      }

      const response = await fetch(`${API_URL}/shops/mine`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: shopName,
          slug: shopSlug,
          description: shopDescription,
          logoUrl: shopLogoUrl,
        }),
        cache: "no-store",
      });

      if (response.status === 401) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          getApiError(body, "Unable to save your shop settings."),
        );
      }

      const result = (await response.json()) as ShopResponse;
      setShop(result);
      setShopName(result.name ?? "");
      setShopSlug(result.slug ?? "");
      setShopSuccess("Your shop settings have been saved.");
    } catch (err) {
      setShopError(
        err instanceof Error ? err.message : "Unable to save your shop settings.",
      );
    } finally {
      setShopSaving(false);
    }
  }

  async function saveMyShopProduct(item: ShopProductOption) {
    if (!API_URL) {
      setShopProductsError("API address is not configured.");
      return;
    }

    const key = `${item.productVariantId}:${item.countryId}`;
    const sellingPriceUsdt = (shopProductPrices[key] ?? "").trim();

    if (!sellingPriceUsdt || !/^\d{1,12}(?:\.\d{1,8})?$/.test(sellingPriceUsdt) || Number(sellingPriceUsdt) <= 0) {
      setShopProductsError("Enter a valid selling price greater than zero, with up to 8 decimal places.");
      return;
    }

    setShopProductSavingKey(key);
    setShopProductsError("");
    setShopProductsSuccess("");

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const session = sessionData.session;
      if (!session) {
        router.replace("/login");
        return;
      }

      const response = await fetch(`${API_URL}/shops/mine/products`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          productVariantId: item.productVariantId,
          countryId: item.countryId,
          sellingPriceUsdt,
        }),
        cache: "no-store",
      });

      if (response.status === 401) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(getApiError(body, "Unable to save this product."));
      }

      setShopProductsSuccess(`${item.productName} selling price saved.`);
      await loadMyShopProducts(session.access_token);
    } catch (err) {
      setShopProductsError(
        err instanceof Error ? err.message : "Unable to save this product.",
      );
    } finally {
      setShopProductSavingKey("");
    }
  }
  async function handlePasswordChange(event: { preventDefault: () => void }) {
    event.preventDefault();

    setSecurityError("");
    setSecuritySuccess("");

    if (securityPassword.length < 8) {
      setSecurityError("Your new password must contain at least 8 characters.");
      return;
    }

    if (securityPassword !== securityConfirmPassword) {
      setSecurityError("The password confirmation does not match.");
      return;
    }

    setSecuritySubmitting(true);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      if (!sessionData.session) {
        throw new Error("Your session has expired. Please log in again.");
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: securityPassword,
      });

      if (updateError) throw updateError;

      setSecurityPassword("");
      setSecurityConfirmPassword("");
      setSecurityPasswordVisible(false);
      setSecurityConfirmVisible(false);
      setSecuritySuccess("Your password has been updated successfully.");
    } catch (err) {
      setSecurityError(
        err instanceof Error
          ? err.message
          : "Unable to update your password. Please try again.",
      );
    } finally {
      setSecuritySubmitting(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);

    const { error: signOutError } = await supabase.auth.signOut();

    if (signOutError) {
      setError("Unable to sign out. Please try again.");
      setSigningOut(false);
      return;
    }

    router.replace("/login");
  }

  function formatDate(value?: string | null) {
    if (!value) return "Not available";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Not available";

    return date.toLocaleDateString("en", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  function formatWalletBalance(value: string) {
    return formatDecimal(value);
  }

  function selectPage(page: DashboardPageKey, group?: string) {
    setActivePage(page);

    if (group) {
      setExpandedGroup(group);
    }

    setDepositError("");
    setDepositSuccess("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  function toggleGroup(group: string) {
    setExpandedGroup((current) => current === group ? "" : group);
  }

  async function handleCopyAddress() {
    if (!selectedAddress?.walletAddress) return;

    try {
      await navigator.clipboard.writeText(selectedAddress.walletAddress);
      setDepositSuccess("Receiving address copied.");
      setDepositError("");
    } catch {
      setDepositError(
        "Unable to copy the address. Please select and copy it manually.",
      );
    }
  }

  async function handleDepositSubmit(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setDepositError("");
    setDepositSuccess("");

    if (!selectedOption || !selectedAddress) {
      setDepositError(
        "There is no active receiving address for this payment network.",
      );
      return;
    }

    const cleanAmount = paymentAmount.trim();

    if (!/^\d+(\.\d+)?$/.test(cleanAmount) || Number(cleanAmount) <= 0) {
      setDepositError("Enter a valid payment amount greater than zero.");
      return;
    }

    if (!paymentReference.trim()) {
      setDepositError("Enter your transaction ID (TXID).");
      return;
    }

    if (!proofFile) {
      setDepositError("Please upload your payment proof.");
      return;
    }

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ];

    if (!allowedTypes.includes(proofFile.type)) {
      setDepositError("Upload a JPG, PNG, WEBP or PDF file.");
      return;
    }

    if (proofFile.size > 5 * 1024 * 1024) {
      setDepositError("Your proof file must be 5 MB or smaller.");
      return;
    }

    if (!API_URL) {
      setDepositError("API address is not configured.");
      return;
    }

    setDepositSubmitting(true);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) {
        throw sessionError;
      }

      const session = sessionData.session;

      if (!session) {
        router.replace("/login");
        return;
      }

      const safeFilename = proofFile.name
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(-100);

      const storagePath =
        `${session.user.id}/${crypto.randomUUID()}-${safeFilename}`;

      const { error: uploadError } = await supabase.storage
        .from("deposit-proofs")
        .upload(storagePath, proofFile, {
          upsert: false,
          contentType: proofFile.type,
        });

      if (uploadError) {
        throw new Error(
          uploadError.message ||
            "Unable to upload your payment proof.",
        );
      }

      const response = await fetch(`${API_URL}/wallet/deposits/crypto`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          paymentAsset: selectedOption.asset,
          paymentNetwork: selectedOption.network,
          paymentAmount: cleanAmount,
          paymentReference: paymentReference.trim(),
          proofStoragePath: storagePath,
          idempotencyKey: crypto.randomUUID(),
        }),
      });

      if (response.status === 401) {
        await supabase.auth.signOut();
        router.replace("/login");
        return;
      }

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          getApiError(body, "Unable to submit your deposit request."),
        );
      }

      setPaymentAmount("");
      setPaymentReference("");
      setProofFile(null);

      if (proofInputRef.current) {
        proofInputRef.current.value = "";
      }

      setDepositSuccess(
        "Your deposit request has been submitted. It will be credited to your wallet after admin verification and approval.",
      );

      await loadDepositData(session.access_token);
    } catch (err) {
      setDepositError(
        err instanceof Error
          ? err.message
          : "Something went wrong while submitting your deposit.",
      );
    } finally {
      setDepositSubmitting(false);
    }
  }

  function renderDepositHistory() {
    if (depositLoading) {
      return (
        <p className="ml-deposit-muted">
          Loading your deposit history...
        </p>
      );
    }

    if (depositRequests.length === 0) {
      return (
        <p className="ml-deposit-muted">
          You haven't submitted any deposit requests yet.
        </p>
      );
    }

    return (
      <div className="ml-deposit-history-list">
        {depositRequests.map((request) => {
          const statusClass =
            request.status?.toLowerCase() || "unknown";

          return (
            <article
              className="ml-deposit-history-card"
              key={request.id}
            >
              <div className="ml-deposit-history-top">
                <div>
                  <strong>
                    {request.paymentAsset || "Crypto"}{" "}
                    {formatDecimal(request.paymentAmount)}{" "}
                    {request.paymentNetwork
                      ? `(${request.paymentNetwork})`
                      : ""}
                  </strong>
                  <span>
                    {request.requestNumber ||
                      `Deposit ${request.id.slice(0, 8)}`}
                  </span>
                </div>

                <span className={`ml-deposit-status ${statusClass}`}>
                  {formatDepositStatus(request.status)}
                </span>
              </div>

              <div className="ml-deposit-history-details">
                <div>
                  <span>Submitted</span>
                  <strong>{formatDate(request.createdAt)}</strong>
                </div>

                <div>
                  <span>Transaction ID</span>
                  <strong className="ml-deposit-txid">
                    {request.paymentReference || "-"}
                  </strong>
                </div>

                {request.amountUsdt && (
                  <div>
                    <span>USDT credited</span>
                    <strong>
                      {formatDecimal(request.amountUsdt)} USDT
                    </strong>
                  </div>
                )}

                {request.reviewedAt && (
                  <div>
                    <span>Reviewed</span>
                    <strong>{formatDate(request.reviewedAt)}</strong>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  function renderWalletBalance() {
    if (walletLoading) {
      return <p>Loading your secure USDT wallet...</p>;
    }

    if (walletError) {
      return <p>{walletError}</p>;
    }

    if (!wallet) {
      return <p>Your wallet information is not available.</p>;
    }

    return (
      <>
        <div className="ml-detail-list">
          <div>
            <span>Available balance</span>
            <strong>
              {formatWalletBalance(wallet.balance)} {wallet.currency}
            </strong>
          </div>
          <div>
            <span>Wallet status</span>
            <strong>
              {wallet.status.charAt(0).toUpperCase() +
                wallet.status.slice(1)}
            </strong>
          </div>
          <div>
            <span>Currency</span>
            <strong>{wallet.currency}</strong>
          </div>
        </div>
        <span className="ml-coming-label">
          LIVE LEDGER BALANCE
        </span>
      </>
    );
  }

  function renderDepositForm() {
    return (
      <div className="ml-deposit-section">
        <div className="ml-deposit-heading">
          <div>
            <span className="ml-section-eyebrow">ADD FUNDS</span>
            <h2>Deposit to your wallet</h2>
            <p>
              Send crypto to a MercaLoop receiving address and submit
              your transaction for verification.
            </p>
          </div>
          <span className="ml-panel-icon"><Plus size={18} strokeWidth={1.8} aria-hidden="true" /></span>
        </div>

        {depositError && (
          <div className="ml-deposit-message error" role="alert">
            {depositError}
          </div>
        )}

        {depositSuccess && (
          <div className="ml-deposit-message success" role="status">
            {depositSuccess}
          </div>
        )}

        {depositLoading && depositAddresses.length === 0 ? (
          <p className="ml-deposit-muted">
            Loading deposit options...
          </p>
        ) : (
          <form
            className="ml-deposit-form"
            onSubmit={handleDepositSubmit}
          >
            <div className="ml-deposit-field">
              <label htmlFor="deposit-network">Payment method</label>
              <select
                id="deposit-network"
                value={selectedNetwork}
                onChange={(event) => {
                  setSelectedNetwork(
                    event.target.value as DepositNetwork,
                  );
                  setDepositError("");
                  setDepositSuccess("");
                }}
                disabled={depositSubmitting}
              >
                {networkOptions.map((option) => (
                  <option
                    key={option.network}
                    value={option.network}
                  >
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="ml-deposit-address">
              <div className="ml-deposit-address-heading">
                <strong>
                  {selectedOption?.label || "Receiving address"}
                </strong>
                <span>
                  {selectedAddress ? "ACTIVE ADDRESS" : "NOT AVAILABLE"}
                </span>
              </div>

              {selectedAddress ? (
                <>
                  <div className="ml-deposit-address-value">
                    <code>{selectedAddress.walletAddress}</code>
                    <button
                      type="button"
                      onClick={handleCopyAddress}
                      disabled={depositSubmitting}
                    >
                      Copy address
                    </button>
                  </div>
                  <p>
                    Send only {selectedOption?.asset} using the selected
                    network. Sending another asset or using a different
                    network may result in loss of funds.
                  </p>
                </>
              ) : (
                <p>
                  No receiving address is currently available for this
                  payment method. Please choose another network or contact
                  support.
                </p>
              )}
            </div>

            <div className="ml-deposit-field">
              <label htmlFor="deposit-amount">
                Amount sent ({selectedOption?.asset || "Crypto"})
              </label>
              <input
                id="deposit-amount"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                placeholder="Enter the amount you sent"
                value={paymentAmount}
                onChange={(event) =>
                  setPaymentAmount(event.target.value)
                }
                disabled={depositSubmitting}
                required
              />
            </div>

            <div className="ml-deposit-field">
              <label htmlFor="deposit-reference">
                Transaction ID (TXID)
              </label>
              <input
                id="deposit-reference"
                type="text"
                placeholder="Paste your blockchain transaction ID"
                value={paymentReference}
                onChange={(event) =>
                  setPaymentReference(event.target.value)
                }
                disabled={depositSubmitting}
                required
              />
            </div>

            <div className="ml-deposit-field">
              <label htmlFor="deposit-proof">Payment proof</label>
              <input
                ref={proofInputRef}
                id="deposit-proof"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                onChange={(event) =>
                  setProofFile(event.target.files?.[0] || null)
                }
                disabled={depositSubmitting}
                required
              />
              <small>
                JPG, PNG, WEBP or PDF. Maximum file size: 5 MB.
              </small>
              {proofFile && (
                <span className="ml-deposit-file-name">
                  Selected: {proofFile.name}
                </span>
              )}
            </div>

            <div className="ml-deposit-notice">
              <strong>Important</strong>
              <p>
                Your deposit will remain pending until our admin team
                checks your transaction and proof. For BTC and ETH
                payments, the admin will manually determine the USDT
                amount to credit. Your wallet will only be credited
                after approval.
              </p>
            </div>

            <button
              className="ml-deposit-submit"
              type="submit"
              disabled={
                depositSubmitting ||
                !selectedAddress ||
                !selectedOption
              }
            >
              {depositSubmitting
                ? "Submitting deposit..."
                : "Submit deposit for review"}
            </button>
          </form>
        )}
      </div>
    );
  }

  function renderComingSoon(title: string, description: string) {
    return (
      <article className="ml-coming-card">
        <span className="ml-coming-icon"><DashboardIcon name="shopping-bag" /></span>
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
          <span className="ml-coming-label">COMING SOON</span>
        </div>
      </article>
    );
  }

  if (loading) {
    return (
      <main className="ml-dashboard-loading">
        <div className="ml-loading-mark">M</div>
        <p>Preparing your MercaLoop dashboard...</p>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="ml-dashboard-error">
        <div className="ml-error-card">
          <div className="ml-error-mark">!</div>
          <h1>We couldn't load your dashboard</h1>
          <p>{error || "Please sign in again to continue."}</p>
          <button onClick={() => window.location.reload()}>
            Try again
          </button>
          <Link href="/login">Back to login</Link>
        </div>
      </main>
    );
  }

  if (!data.exists || !data.profile) {
    return (
      <main className="ml-dashboard-error">
        <div className="ml-error-card">
          <h1>Account profile not found</h1>
          <p>
            Your login is active, but we couldn't find your MercaLoop
            profile. Please contact support for help.
          </p>
          <button onClick={handleSignOut}>Sign out</button>
        </div>
      </main>
    );
  }

  const profile = data.profile;
  const application = data.resellerApplication;
  const isReseller = data.resellerAccess === true;
  const applicationStatus = application?.status?.toLowerCase();

  const displayName = profile.displayName?.trim() || "MercaLoop Member";

  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  const statusLabel = isReseller
    ? "Reseller approved"
    : applicationStatus === "pending"
      ? "Application pending"
      : applicationStatus === "rejected"
        ? "Application rejected"
        : "Customer account";

  const isWalletPage = activePage.startsWith("wallet-");

  const salesFilteredOrders = resellerOrders.filter((order) => {
    const matchesStatus =
      salesStatus === "all" || order.status === salesStatus;

    const ageDays =
      (Date.now() - new Date(order.createdAt).getTime()) / 86400000;

    const matchesPeriod =
      salesPeriod === "all" ||
      (salesPeriod === "7" && ageDays <= 7) ||
      (salesPeriod === "30" && ageDays <= 30);

    return matchesStatus && matchesPeriod;
  });

  const salesCompletedOrders = salesFilteredOrders.filter(
    (order) => order.status === "completed",
  );

  const salesProductRevenue = salesCompletedOrders.reduce(
    (total, order) => total + Number(order.subtotalUsdt || 0),
    0,
  );

  const salesPayoutTotal = salesCompletedOrders.reduce(
    (total, order) => total + Number(order.totalUsdt || 0),
    0,
  );

  const salesCostItems = salesCompletedOrders.flatMap((order) => order.items);
  const salesCostsComplete = salesCostItems.every(
    (item) => item.costUsdt !== null && item.costUsdt !== undefined,
  );

  const salesProductCost = salesCostItems.reduce(
    (total, item) => total + Number(item.costUsdt || 0),
    0,
  );

  const salesGrossProfit = salesProductRevenue - salesProductCost;

  const salesProductRows = Object.values(
    salesCompletedOrders.reduce<
      Record<
        string,
        {
          name: string;
          sku: string;
          quantity: number;
          revenue: number;
          cost: number;
          costComplete: boolean;
        }
      >
    >((rows, order) => {
      for (const item of order.items) {
        const key = item.sku || item.productName;
        if (!rows[key]) {
          rows[key] = {
            name: item.productName,
            sku: item.sku || "-",
            quantity: 0,
            revenue: 0,
            cost: 0,
            costComplete: true,
          };
        }

        rows[key].quantity += item.quantity;
        rows[key].revenue += Number(item.lineTotalUsdt || 0);

        if (item.costUsdt == null) {
          rows[key].costComplete = false;
        } else {
          rows[key].cost += Number(item.costUsdt);
        }
      }

      return rows;
    }, {}),
  ).sort((a, b) => b.revenue - a.revenue);


  return (
    <main className="ml-dashboard">
      <aside className="ml-dashboard-sidebar">


        <div className="ml-sidebar-header">
  <Link href="/" className="ml-dashboard-brand">
    <span className="ml-brand-symbol">M</span>
    <span>
      <strong>MercaLoop</strong>
      <small>GLOBAL MARKETPLACE</small>
    </span>
  </Link>

  <div className="ml-sidebar-header-actions">
    <Link
      href="/"
      className="ml-dashboard-home-link"
      aria-label="Go to MercaLoop homepage"
      title="Go to homepage"
    >
      <Home size={19} strokeWidth={1.9} />
    </Link>

    <button
      className="ml-sidebar-signout"
      onClick={handleSignOut}
      disabled={signingOut}
    >
      <span className="ml-signout-icon">
        <LogOut size={18} strokeWidth={1.8} aria-hidden="true" />
      </span>
      {signingOut ? "Signing out..." : "Sign out"}
    </button>
  </div>
</div>

<div className="ml-sidebar-label">WORKSPACE</div>

        <nav className="ml-dashboard-nav" aria-label="Dashboard navigation">
          <button
            type="button"
            className={`ml-nav-main ${activePage === "overview" ? "active" : ""}`}
            onClick={() => selectPage("overview")}
          >
            <span className="ml-icon"><LayoutDashboard size={18} strokeWidth={1.8} aria-hidden="true" /></span>
            Overview
          </button>

          {navigationGroups.map((group) => {
            const isExpanded = expandedGroup === group.id;
            const isActiveGroup = group.children.some(
              (child) => child.id === activePage,
            );

            return (
              <div
                className={`ml-nav-group ${isActiveGroup ? "active-group" : ""}`}
                key={group.id}
              >
                <button
                  type="button"
                  className={`ml-nav-main ${isActiveGroup ? "active" : ""}`}
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isExpanded}
                >
                  <span className="ml-icon"><DashboardIcon name={group.icon} /></span>
                  {group.label}
                  <span className="ml-nav-chevron">
                    {isExpanded ? <DashboardIcon name="chevron-down" size={15} /> : <DashboardIcon name="chevron-right" size={15} />}
                  </span>
                </button>

                {isExpanded && (
                  <div className="ml-nav-submenu">
                    {group.children.map((child) => (
                      <button
                        type="button"
                        key={child.id}
                        className={
                          activePage === child.id ? "active" : ""
                        }
                        onClick={() => selectPage(child.id, group.id)}
                      >
                        <span className="ml-nav-submenu-dot" />
                        {child.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="ml-sidebar-bottom">
          <div className="ml-sidebar-help">
            <span className="ml-help-icon">?</span>
            <strong>Need assistance?</strong>
            <p>We're here to help you get started.</p>
            <span className="ml-help-note">
              Support information coming soon
            </span>
          </div>
        </div>
      </aside>

      <section className="ml-dashboard-main">
        <header className="ml-dashboard-topbar">
          <div>
            <span className="ml-topbar-eyebrow">YOUR WORKSPACE</span>
            <h1>{pageTitles[activePage]}</h1>
          </div>

          <div className="ml-topbar-actions">
            <Link
              href="/"
              className="ml-topbar-home-link"
              aria-label="Go to MercaLoop homepage"
              title="Go to homepage"
            >
              <Home size={19} strokeWidth={1.9} />
            </Link>

            <button
              type="button"
              className="ml-topbar-signout"
              onClick={handleSignOut}
              disabled={signingOut}
            >
              <LogOut size={18} strokeWidth={1.8} aria-hidden="true" />
              {signingOut ? "Signing out..." : "Sign out"}
            </button>
          </div>
          <div className="ml-topbar-user">
            <div className="ml-user-avatar">{initials || "M"}</div>
            <div>
              <strong>{displayName}</strong>
              <span>UID: {profile.uid || "Not assigned"}</span>
            </div>
          </div>
        </header>

        <div className="ml-dashboard-content">
          {activePage === "overview" && (
            <>
              <section className="ml-welcome-banner">
                <div className="ml-welcome-copy">
                  <span className="ml-welcome-tag">
                    WELCOME TO MERCALOOP
                  </span>
                  <h2>
                    Discover more.
                    <br />
                    <span>Sell smarter.</span>
                  </h2>
                  <p>
                    Your marketplace journey starts here. Manage your
                    account and explore the opportunities available to you.
                  </p>
                </div>

                <div className="ml-welcome-decoration" aria-hidden="true">
                  <div className="ml-decoration-ring ml-ring-one" />
                  <div className="ml-decoration-ring ml-ring-two" />
                  <div className="ml-decoration-center">M</div>
                  <span className="ml-decoration-dot dot-one" />
                  <span className="ml-decoration-dot dot-two" />
                  <span className="ml-decoration-dot dot-three" />
                </div>
              </section>

              <div className="ml-section-heading">
                <div>
                  <span className="ml-section-eyebrow">ACCOUNT SUMMARY</span>
                  <h2>Your overview</h2>
                </div>
                <span className="ml-live-status">
                  <i /> Account connected
                </span>
              </div>

              <section className="ml-dashboard-stats">
                <article className="ml-stat-card">
                  <span className="ml-stat-icon lime"><DashboardIcon name="user-round" size={20} /></span>
                  <span className="ml-stat-label">MercaLoop UID</span>
                  <strong className="ml-stat-value">
                    {profile.uid || "Pending"}
                  </strong>
                  <small>Your unique account ID</small>
                </article>

                <article className="ml-stat-card">
                  <span className="ml-stat-icon dark"><DashboardIcon name="check-circle" size={20} /></span>
                  <span className="ml-stat-label">Account status</span>
                  <strong className="ml-stat-value">
                    {profile.status || "Active"}
                  </strong>
                  <small>Your profile status</small>
                </article>

                <article className="ml-stat-card">
                  <span className="ml-stat-icon soft"><DashboardIcon name="shopping-cart" size={20} /></span>
                  <span className="ml-stat-label">Account type</span>
                  <strong className="ml-stat-value">
                    {isReseller ? "Reseller" : "Customer"}
                  </strong>
                  <small>
                    {isReseller
                      ? "Reseller access is active"
                      : "Customer access is active"}
                  </small>
                </article>
              </section>

              {isReseller && (
                <section className="ml-dashboard-panel">
                  <div className="ml-panel-heading">
                    <div>
                      <span className="ml-section-eyebrow">
                        FINANCIAL SUMMARY
                      </span>
                      <h2>Your wallet</h2>
                    </div>
                    <span className="ml-panel-icon"><DashboardIcon name="wallet" /></span>
                  </div>

                  {renderWalletBalance()}

                  <button
                    className="ml-deposit-submit"
                    type="button"
                    onClick={() => selectPage("wallet-overview", "wallet")}
                  >
                    Open wallet
                  </button>
                </section>
              )}

              <section className="ml-dashboard-panel">
                <div className="ml-panel-heading">
                  <div>
                    <span className="ml-section-eyebrow">YOUR ACCOUNT</span>
                    <h2>Account information</h2>
                  </div>
                  <span className="ml-panel-icon"><DashboardIcon name="user-round" /></span>
                </div>

                <div className="ml-account-identity">
                  <div className="ml-account-avatar">{initials || "M"}</div>
                  <div>
                    <strong>{displayName}</strong>
                    <span>{statusLabel}</span>
                  </div>
                </div>

                <div className="ml-detail-list">
                  <div>
                    <span>MercaLoop UID</span>
                    <strong>{profile.uid || "Not assigned"}</strong>
                  </div>
                  <div>
                    <span>Phone number</span>
                    <strong>{profile.phone || "Not provided"}</strong>
                  </div>
                  <div>
                    <span>Member since</span>
                    <strong>{formatDate(profile.createdAt)}</strong>
                  </div>
                  <div>
                    <span>Account roles</span>
                    <strong>
                      {data.roles?.length
                        ? data.roles.join(", ")
                        : "Customer"}
                    </strong>
                  </div>
                </div>
              </section>
            </>
          )}

          {activePage === "account-details" && (
            <section className="ml-dashboard-panel">
              <div className="ml-panel-heading">
                <div>
                  <span className="ml-section-eyebrow">PERSONAL DETAILS</span>
                  <h2>My account</h2>
                </div>
                <span className="ml-panel-icon"><DashboardIcon name="user-round" /></span>
              </div>

              <div className="ml-account-identity">
                <div className="ml-account-avatar">{initials || "M"}</div>
                <div>
                  <strong>{displayName}</strong>
                  <span>{statusLabel}</span>
                </div>
              </div>

              <div className="ml-detail-list">
                <div>
                  <span>MercaLoop UID</span>
                  <strong>{profile.uid || "Not assigned"}</strong>
                </div>
                <div>
                  <span>Full name</span>
                  <strong>{displayName}</strong>
                </div>
                <div>
                  <span>Phone number</span>
                  <strong>{profile.phone || "Not provided"}</strong>
                </div>
                <div>
                  <span>Member since</span>
                  <strong>{formatDate(profile.createdAt)}</strong>
                </div>
                <div>
                  <span>Account roles</span>
                  <strong>
                    {data.roles?.length
                      ? data.roles.join(", ")
                      : "Customer"}
                  </strong>
                </div>
              </div>
              <div className="ml-profile-edit-card">
                <div className="ml-profile-edit-heading">
                  <div>
                    <span className="ml-section-eyebrow">EDIT YOUR INFORMATION</span>
                    <h3>Update personal details</h3>
                    <p>Keep your contact information accurate and up to date.</p>
                  </div>
                </div>

                <div className="ml-profile-edit-readonly">
                  <div>
                    <span>MercaLoop UID</span>
                    <strong>{profile.uid || "Not assigned"}</strong>
                  </div>
                  <div>
                    <span>Member since</span>
                    <strong>{formatDate(profile.createdAt)}</strong>
                  </div>
                </div>

                <div className="ml-profile-edit-fields">
                  <label>
                    <span>Full name</span>
                    <input
                      type="text"
                      value={profileEditName}
                      onChange={(event) => {
                        setProfileEditName(event.target.value);
                        setProfileEditError("");
                        setProfileEditSuccess("");
                      }}
                      maxLength={120}
                      autoComplete="name"
                      placeholder="Enter your full name"
                      disabled={profileEditSaving}
                    />
                  </label>

                  <label>
                    <span>Phone number</span>
                    <input
                      type="tel"
                      value={profileEditPhone}
                      onChange={(event) => {
                        setProfileEditPhone(event.target.value);
                        setProfileEditError("");
                        setProfileEditSuccess("");
                      }}
                      maxLength={40}
                      autoComplete="tel"
                      placeholder="+1 202 555 0123"
                      disabled={profileEditSaving}
                    />
                    <small>Include your country code, for example +1 or +92.</small>
                  </label>
                </div>

                {profileEditError && (
                  <div className="ml-profile-edit-message ml-profile-edit-error" role="alert">
                    {profileEditError}
                  </div>
                )}

                {profileEditSuccess && (
                  <div className="ml-profile-edit-message ml-profile-edit-success" role="status">
                    {profileEditSuccess}
                  </div>
                )}

                <div className="ml-profile-edit-actions">
                  <button
                    type="button"
                    className="ml-profile-edit-save"
                    onClick={handleProfileSave}
                    disabled={profileEditSaving}
                  >
                    {profileEditSaving ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </div>
            </section>
          )}

          {activePage === "account-security" && (
            <section className="ml-dashboard-panel">
              <div className="ml-panel-heading">
                <div>
                  <span className="ml-section-eyebrow">ACCOUNT PROTECTION</span>
                  <h2>Account security</h2>
                </div>
                <span className="ml-panel-icon"><DashboardIcon name="lock-keyhole" /></span>
              </div>

              <div className="ml-security-layout">
                <div className="ml-security-status">
                  <span className="ml-security-status-icon">
                    <ShieldCheck size={23} />
                  </span>
                  <div>
                    <strong>Password protection</strong>
                    <p>Manage your account password using your authenticated session.</p>
                  </div>
                </div>

                <div className="ml-security-card">
                  <div className="ml-security-card-heading">
                    <span className="ml-security-card-icon">
                      <LockKeyhole size={20} />
                    </span>
                    <div>
                      <h3>Change password</h3>
                      <p>Choose a strong password that you do not use on other websites.</p>
                    </div>
                  </div>

                  <form className="ml-security-form" onSubmit={handlePasswordChange}>
                    <div className="ml-security-field">
                      <label htmlFor="security-new-password">New password</label>
                      <div className="ml-security-password-input">
                        <input
                          id="security-new-password"
                          type={securityPasswordVisible ? "text" : "password"}
                          value={securityPassword}
                          onChange={(event) => {
                            setSecurityPassword(event.target.value);
                            setSecurityError("");
                            setSecuritySuccess("");
                          }}
                          placeholder="Enter your new password"
                          minLength={8}
                          maxLength={128}
                          autoComplete="new-password"
                          required
                          disabled={securitySubmitting}
                        />
                        <button
                          type="button"
                          className="ml-security-visibility"
                          onClick={() => setSecurityPasswordVisible((value) => !value)}
                          aria-label={securityPasswordVisible ? "Hide password" : "Show password"}
                        >
                          {securityPasswordVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                      <small>Use at least 8 characters.</small>
                    </div>

                    <div className="ml-security-field">
                      <label htmlFor="security-confirm-password">Confirm new password</label>
                      <div className="ml-security-password-input">
                        <input
                          id="security-confirm-password"
                          type={securityConfirmVisible ? "text" : "password"}
                          value={securityConfirmPassword}
                          onChange={(event) => {
                            setSecurityConfirmPassword(event.target.value);
                            setSecurityError("");
                            setSecuritySuccess("");
                          }}
                          placeholder="Enter your new password again"
                          minLength={8}
                          maxLength={128}
                          autoComplete="new-password"
                          required
                          disabled={securitySubmitting}
                        />
                        <button
                          type="button"
                          className="ml-security-visibility"
                          onClick={() => setSecurityConfirmVisible((value) => !value)}
                          aria-label={securityConfirmVisible ? "Hide confirmation" : "Show confirmation"}
                        >
                          {securityConfirmVisible ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>

                    {securityError && (
                      <div className="ml-security-message error" role="alert">
                        {securityError}
                      </div>
                    )}

                    {securitySuccess && (
                      <div className="ml-security-message success" role="status">
                        <CheckCircle2 size={17} />
                        {securitySuccess}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="ml-security-submit"
                      disabled={
                        securitySubmitting ||
                        !securityPassword ||
                        !securityConfirmPassword
                      }
                    >
                      {securitySubmitting ? "Updating password..." : "Update password"}
                    </button>
                  </form>
                </div>

                <div className="ml-security-note">
                  <ShieldCheck size={19} />
                  <div>
                    <strong>Protect your account</strong>
                    <p>Never share your password. Use a unique password and keep it private.</p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {activePage === "reseller-status" && (
            <section className="ml-dashboard-panel">
              <div className="ml-panel-heading">
                <div>
                  <span className="ml-section-eyebrow">GROW WITH MERCALOOP</span>
                  <h2>Reseller application</h2>
                </div>
                <span className="ml-panel-icon"><DashboardIcon name="shopping-cart" /></span>
              </div>

              {isReseller ? (
                <div className="ml-application-state approved">
                  <span className="ml-state-symbol"><DashboardIcon name="check-circle" size={21} /></span>
                  <h3>You're approved!</h3>
                  <p>
                    Your reseller access is active. You can now use
                    reseller features as they become available.
                  </p>
                </div>
              ) : applicationStatus === "pending" ? (
                <div className="ml-application-state pending">
                  <span className="ml-state-symbol"><DashboardIcon name="clock" size={21} /></span>
                  <h3>Application under review</h3>
                  <p>
                    Your reseller application has been received.
                    Our admin team will review it before enabling
                    reseller access.
                  </p>
                  <div className="ml-application-meta">
                    <span>Application submitted</span>
                    <strong>{formatDate(application?.createdAt)}</strong>
                  </div>
                  {application?.city && (
                    <div className="ml-application-meta">
                      <span>Business city</span>
                      <strong>{application.city}</strong>
                    </div>
                  )}
                </div>
              ) : applicationStatus === "rejected" ? (
                <div className="ml-application-state rejected">
                  <span className="ml-state-symbol">!</span>
                  <h3>Application not approved</h3>
                  <p>
                    Your reseller application was not approved.
                    Please review the information below.
                  </p>
                  {application?.reviewReason && (
                    <div className="ml-review-reason">
                      <strong>Admin feedback</strong>
                      <p>{application.reviewReason}</p>
                    </div>
                  )}
                  <div className="ml-application-meta">
                    <span>Reviewed on</span>
                    <strong>{formatDate(application?.reviewedAt)}</strong>
                  </div>
                </div>
              ) : (
                <div className="ml-application-state">
                  <span className="ml-state-symbol"><DashboardIcon name="shopping-bag" size={21} /></span>
                  <h3>Become a reseller</h3>
                  <p>
                    Reseller access is not active on your account.
                    Your customer account is ready to use.
                  </p>
                  <span className="ml-coming-label">
                    Reseller application link coming soon
                  </span>
                </div>
              )}

              <div className="ml-feature-lock">
                <span>SO</span>
                <div>
                  <strong>Reseller tools</strong>
                  <small>
                    {isReseller
                      ? "Additional reseller features are being developed."
                      : "Available after reseller approval and feature launch."}
                  </small>
                </div>
                {!isReseller && (
                  <span className="ml-lock-label">LOCKED</span>
                )}
              </div>
            </section>
          )}

          {activePage === "reseller-entitlements" && (
            <section className="ml-dashboard-panel">
              <div className="ml-panel-heading">
                <div>
                  <span className="ml-section-eyebrow">RESELLER ACCOUNT</span>
                  <h2>My entitlements</h2>
                </div>
                <span className="ml-panel-icon"><DashboardIcon name="shopping-cart" /></span>
              </div>

                            {isReseller && (
                <div className="ml-entitlement-catalogue">
                  <div className="ml-entitlement-catalogue-heading">
                    <div>
                      <span className="ml-section-eyebrow">AVAILABLE PRODUCTS</span>
                      <h3>Purchase entitlements</h3>
                      <p>
                        Choose a product, destination and quantity. Purchases
                        are paid from your reseller wallet.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="ml-secondary-button"
                      onClick={refreshEntitlementCatalogue}
                      disabled={entitlementCatalogueLoading}
                    >
                      {entitlementCatalogueLoading ? "Refreshing..." : "Refresh catalogue"}
                    </button>
                  </div>

                  {entitlementPurchaseMessage && (
                    <div className="ml-entitlement-success">
                      {entitlementPurchaseMessage}
                    </div>
                  )}

                  {entitlementPurchaseError && (
                    <div className="ml-entitlement-error">
                      {entitlementPurchaseError}
                    </div>
                  )}

                  {entitlementCatalogueError && (
                    <div className="ml-entitlement-error">
                      <p>{entitlementCatalogueError}</p>
                      <button
                        type="button"
                        className="ml-primary-button"
                        onClick={refreshEntitlementCatalogue}
                      >
                        Try again
                      </button>
                    </div>
                  )}

                  {entitlementCatalogueLoading ? (
                    <p className="ml-deposit-muted">
                      Loading available products and prices...
                    </p>
                  ) : entitlementCatalogue.length === 0 &&
                    !entitlementCatalogueError ? (
                    <div className="ml-coming-card">
                      <div>
                        <h3>No products available</h3>
                        <p>
                          There are currently no active products with
                          available destination-country prices.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="ml-entitlement-catalogue-grid">
                      {entitlementCatalogue.map((item) => {
                        const key =
                          `${item.productVariantId}:${item.countryId}`;
                        const quantity = entitlementQuantities[key] ?? "1";
                        const estimatedTotal =
                          Number(item.unitPriceUsdt) *
                          Math.max(0, Number(quantity) || 0);

                        return (
                          <article
                            className="ml-entitlement-product-card"
                            key={key}
                          >
                            {item.imageUrl ? (
                              <img
                                className="ml-entitlement-product-image"
                                src={item.imageUrl}
                                alt={item.imageAltText || item.productName}
                              />
                            ) : (
                              <div className="ml-entitlement-product-placeholder">
                                PRODUCT
                              </div>
                            )}

                            <div className="ml-entitlement-product-info">
                              <span className="ml-section-eyebrow">
                                {item.categoryName}
                              </span>
                              <h4>{item.productName}</h4>
                              <p className="ml-entitlement-variant">
                                {item.variantName}
                              </p>
                              <p className="ml-entitlement-sku">
                                SKU: {item.sku}
                              </p>

                              <div className="ml-entitlement-product-meta">
                                <span>Destination</span>
                                <strong>
                                  {item.countryName} ({item.countryCode})
                                </strong>
                              </div>

                              <div className="ml-entitlement-product-meta">
                                <span>Unit price</span>
                                <strong>
                                  {formatDecimal(item.unitPriceUsdt)} USDT
                                </strong>
                              </div>

                              <label className="ml-entitlement-quantity-label">
                                Quantity
                                <input
                                  type="number"
                                  min="1"
                                  max="1000000"
                                  step="1"
                                  value={quantity}
                                  onChange={(event) =>
                                    setEntitlementQuantities((current) => ({
                                      ...current,
                                      [key]: event.target.value,
                                    }))
                                  }
                                />
                              </label>

                              <div className="ml-entitlement-estimate">
                                <span>Estimated total</span>
                                <strong>
                                  {Number.isFinite(estimatedTotal)
                                    ? estimatedTotal.toFixed(8)
                                    : "0.00000000"} USDT
                                </strong>
                              </div>

                              <button
                                type="button"
                                className="ml-primary-button ml-entitlement-buy-button"
                                disabled={
                                  entitlementPurchaseSubmitting !== "" ||
                                  !Number.isSafeInteger(Number(quantity)) ||
                                  Number(quantity) < 1 ||
                                  Number(quantity) > 1000000
                                }
                                onClick={() => purchaseEntitlement(item)}
                              >
                                {entitlementPurchaseSubmitting === key
                                  ? "Processing purchase..."
                                  : "Purchase entitlement"}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              {!isReseller ? (
                <p className="ml-deposit-muted">
                  Reseller access is required to use entitlements.
                </p>
              ) : entitlementLoading ? (
                <p className="ml-deposit-muted">
                  Loading your purchase history...
                </p>
              ) : entitlementError ? (
                <div className="ml-coming-card">
                  <div>
                    <h3>Unable to load entitlements</h3>
                    <p>{entitlementError}</p>
                    <button
                      type="button"
                      className="ml-primary-button"
                      onClick={refreshEntitlementPurchases}
                    >
                      Try again
                    </button>
                  </div>
                </div>
              ) : entitlementPurchases.length === 0 ? (
                <div className="ml-coming-card">
                  <div>
                    <h3>No purchases yet</h3>
                    <p>
                      Your completed entitlement purchases will appear here.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="ml-entitlement-list">
                  {entitlementPurchases.map((purchase) => (
                    <article className="ml-entitlement-card" key={purchase.id}>
                      <div className="ml-entitlement-card-heading">
                        <div>
                          <span className="ml-section-eyebrow">PURCHASE</span>
                          <h3>{purchase.purchaseNumber}</h3>
                          <p>
                            {purchase.createdAt
                              ? new Date(purchase.createdAt).toLocaleString()
                              : "Date unavailable"}
                          </p>
                        </div>
                        <span className="ml-entitlement-status">
                          {formatDepositStatus(purchase.status)}
                        </span>
                      </div>

                      <div className="ml-entitlement-total">
                        <span>Total paid</span>
                        <strong>
                          {formatDecimal(purchase.totalAmountUsdt)} USDT
                        </strong>
                      </div>

                      <div className="ml-entitlement-items">
                        <h4>Purchased items</h4>
                        {purchase.items.map((item) => (
                          <div className="ml-entitlement-item" key={item.id}>
                            <div>
                              <strong>Product reference</strong>
                              <span>{item.productVariantId.slice(0, 8)}...</span>
                            </div>
                            <div>
                              <strong>Quantity</strong>
                              <span>{item.quantity.toLocaleString()}</span>
                            </div>
                            <div>
                              <strong>Unit price</strong>
                              <span>{formatDecimal(item.unitPriceUsdt)} USDT</span>
                            </div>
                            <div>
                              <strong>Line total</strong>
                              <span>{formatDecimal(item.lineTotalUsdt)} USDT</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {activePage === "reseller-shop" && (
            <section className="ml-dashboard-panel">
              <div className="ml-panel-heading">
                <div>
                  <span className="ml-section-eyebrow">YOUR STORE</span>
                  <h2>My shop</h2>
                  <p className="ml-deposit-muted">
                    Manage your reseller storefront settings.
                  </p>
                </div>
                <span className="ml-panel-icon"><DashboardIcon name="shopping-cart" /></span>
              </div>

              {!isReseller ? (
                <div className="ml-customer-reseller-application">
                  {data?.resellerApplication?.status?.toLowerCase() === "pending" ? (
                    <div className="ml-customer-application-pending">
                      <span className="ml-customer-application-eyebrow">
                        APPLICATION SUBMITTED
                      </span>
                      <h3>Your reseller application is under review</h3>
                      <p>
                        Thank you for your interest in selling with MercaLoop.
                        Our team will review your application and update its status
                        in your dashboard.
                      </p>
                      <div className="ml-customer-application-status">
                        <span>Application status</span>
                        <strong>Pending review</strong>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="ml-customer-application-intro">
                        <span className="ml-customer-application-eyebrow">
                          GROW WITH MERCALOOP
                        </span>
                        <h3>Become a MercaLoop reseller</h3>
                        <p>
                          Interested in selling products through your own
                          MercaLoop shop? Apply for reseller access. Our team
                          will review your details.
                        </p>
                        {!resellerApplicationOpen && (
                          <button
                            type="button"
                            className="ml-customer-application-button"
                            onClick={openResellerApplication}
                          >
                            Apply for reseller access
                          </button>
                        )}
                      </div>

                      {resellerApplicationOpen && (
                        <form
                          className="ml-customer-application-form"
                          onSubmit={submitResellerApplication}
                        >
                          <div className="ml-customer-application-field">
                            <label htmlFor="ml-reseller-country">Country *</label>
                            <select
                              id="ml-reseller-country"
                              value={resellerCountryId}
                              onChange={(event) =>
                                setResellerCountryId(event.target.value)
                              }
                              required
                              disabled={resellerCountriesLoading}
                            >
                              <option value="">
                                {resellerCountriesLoading
                                  ? "Loading countries..."
                                  : "Select your country"}
                              </option>
                              {resellerCountries.map((country) => (
                                <option key={country.id} value={country.id}>
                                  {country.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          {resellerCountriesError && (
                            <p className="ml-customer-application-error">
                              {resellerCountriesError}
                            </p>
                          )}

                          <div className="ml-customer-application-field">
                            <label htmlFor="ml-reseller-city">City *</label>
                            <input
                              id="ml-reseller-city"
                              value={resellerCity}
                              onChange={(event) =>
                                setResellerCity(event.target.value)
                              }
                              placeholder="Enter your city"
                              maxLength={100}
                              required
                            />
                          </div>

                          <div className="ml-customer-application-field">
                            <label htmlFor="ml-reseller-business">
                              Business or shop name (optional)
                            </label>
                            <input
                              id="ml-reseller-business"
                              value={resellerBusinessName}
                              onChange={(event) =>
                                setResellerBusinessName(event.target.value)
                              }
                              placeholder="Your business or proposed shop name"
                              maxLength={120}
                            />
                          </div>

                          <div className="ml-customer-application-field">
                            <label htmlFor="ml-reseller-experience">
                              Selling experience (optional)
                            </label>
                            <textarea
                              id="ml-reseller-experience"
                              value={resellerSellingExperience}
                              onChange={(event) =>
                                setResellerSellingExperience(event.target.value)
                              }
                              placeholder="Tell us about your selling experience"
                              rows={3}
                              maxLength={2000}
                            />
                          </div>

                          <div className="ml-customer-application-field">
                            <label htmlFor="ml-reseller-reason">
                              Why would you like to become a reseller? (optional)
                            </label>
                            <textarea
                              id="ml-reseller-reason"
                              value={resellerApplicationReason}
                              onChange={(event) =>
                                setResellerApplicationReason(event.target.value)
                              }
                              placeholder="Tell us how you plan to use MercaLoop"
                              rows={3}
                              maxLength={2000}
                            />
                          </div>

                          {resellerApplicationError && (
                            <p className="ml-customer-application-error">
                              {resellerApplicationError}
                            </p>
                          )}

                          <div className="ml-customer-application-actions">
                            <button
                              type="button"
                              className="ml-customer-application-cancel"
                              onClick={() => setResellerApplicationOpen(false)}
                              disabled={resellerApplicationSubmitting}
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="ml-customer-application-button"
                              disabled={resellerApplicationSubmitting}
                            >
                              {resellerApplicationSubmitting
                                ? "Submitting..."
                                : "Submit application"}
                            </button>
                          </div>
                        </form>
                      )}
                    </>
                  )}
                </div>
              ) : shopLoading ? (
                <p className="ml-deposit-muted">Loading your shop...</p>
              ) : shop ? (
                <div className="ml-shop-content">
                  {shopError && (
                    <div className="ml-shop-message ml-shop-error">
                      {shopError}
                      <button type="button" onClick={refreshMyShop}>
                        Retry
                      </button>
                    </div>
                  )}

                  <div className="ml-shop-status">
                    <span>Shop status</span>
                    <strong>{shop.status}</strong>
                  </div>

                  <div className="ml-shop-form">
                    <div className="ml-shop-field">
                      <label htmlFor="ml-shop-name">Shop name</label>
                      <input
                        id="ml-shop-name"
                        value={shopName}
                        onChange={(event) => setShopName(event.target.value)}
                        maxLength={80}
                        placeholder="Enter your shop name"
                      />
                    </div>

                    <div className="ml-shop-field">
                      <label htmlFor="ml-shop-slug">Shop URL slug</label>
                      <input
                        id="ml-shop-slug"
                        value={shopSlug}
                        onChange={(event) =>
                          setShopSlug(
                            event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                          )
                        }
                        maxLength={60}
                        placeholder="my-shop"
                      />
                      <small>Lowercase letters, numbers and hyphens only.</small>
                    </div>

                    <div className="ml-shop-field">
                      <label htmlFor="ml-shop-description">Description</label>
                      <textarea
                        id="ml-shop-description"
                        value={shopDescription}
                        onChange={(event) => setShopDescription(event.target.value)}
                        maxLength={1000}
                        rows={5}
                        placeholder="Tell customers about your shop."
                      />
                    </div>

                    <div className="ml-shop-field">
                      <label htmlFor="ml-shop-logo">Logo image URL</label>
                      <input
                        id="ml-shop-logo"
                        type="url"
                        value={shopLogoUrl}
                        onChange={(event) => setShopLogoUrl(event.target.value)}
                        maxLength={2048}
                        placeholder="https://example.com/logo.png"
                      />
                    </div>

                    {shopLogoUrl && (
                      <div className="ml-shop-logo-preview">
                        <span>Logo preview</span>
                        <img
                          src={shopLogoUrl}
                          alt="Shop logo preview"
                          onError={(event) => {
                            event.currentTarget.style.display = "none";
                          }}
                        />
                      </div>
                    )}

                    {shopSuccess && (
                      <p className="ml-shop-success">{shopSuccess}</p>
                    )}

                    <button
                      type="button"
                      className="ml-shop-save"
                      onClick={saveMyShop}
                      disabled={shopSaving}
                    >
                      {shopSaving ? "Saving..." : "Save shop settings"}
                    </button>
                  </div>

                  <section className="ml-shop-products">
                    <div className="ml-shop-products-heading">
                      <div>
                        <h3>Choose products for your shop</h3>
                        <p>Only products with available reseller stock are shown.</p>
                      </div>
                      <button type="button" className="ml-shop-refresh" onClick={refreshMyShop} disabled={shopProductsLoading}>
                        {shopProductsLoading ? "Refreshing..." : "Refresh products"}
                      </button>
                    </div>

                    {shopProductsError && (
                      <div className="ml-shop-message ml-shop-error">
                        {shopProductsError}
                        <button type="button" onClick={refreshMyShop}>Retry</button>
                      </div>
                    )}

                    {shopProductsSuccess && (
                      <p className="ml-shop-success">{shopProductsSuccess}</p>
                    )}

                    {shopProductsLoading ? (
                      <p className="ml-deposit-muted">Loading available products...</p>
                    ) : shopProducts.length === 0 ? (
                      <div className="ml-shop-products-empty">
                        <strong>No available products yet</strong>
                        <p>Purchase reseller product entitlements to make products available here.</p>
                      </div>
                    ) : (
                      <div className="ml-shop-products-grid">
                        {shopProducts.map((item) => {
                          const key = `${item.productVariantId}:${item.countryId}`;
                          const saving = shopProductSavingKey === key;

                          return (
                            <article className="ml-shop-product-card" key={key}>
                              {item.imageUrl ? (
                                <img className="ml-shop-product-image" src={item.imageUrl} alt={item.productName} />
                              ) : (
                                <div className="ml-shop-product-image ml-shop-product-placeholder">Product image</div>
                              )}

                              <div className="ml-shop-product-details">
                                <h4>{item.productName}</h4>
                                <p>{item.variantName}</p>
                                <small>SKU: {item.sku}</small>
                                <small>Destination: {item.countryName} ({item.countryCode})</small>
                                <small>Available stock: {item.availableQuantity}</small>

                                <label htmlFor={`shop-price-${key}`}>Selling price (USDT)</label>
                                <input
                                  id={`shop-price-${key}`}
                                  type="number"
                                  min="0.00000001"
                                  step="0.00000001"
                                  value={shopProductPrices[key] ?? ""}
                                  onChange={(event) =>
                                    setShopProductPrices((current) => ({
                                      ...current,
                                      [key]: event.target.value,
                                    }))
                                  }
                                  placeholder="Enter selling price"
                                />

                                <div className="ml-shop-product-actions">
                                  <span className={item.selected ? "is-listed" : "is-unlisted"}>
                                    {item.selected ? "Listed in shop" : "Not listed"}
                                  </span>
                                  <button type="button" onClick={() => saveMyShopProduct(item)} disabled={saving}>
                                    {saving ? "Saving..." : item.selected ? "Update price" : "Add to shop"}
                                  </button>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              ) : (
                <div className="ml-shop-message ml-shop-error">
                  {shopError || "Your shop could not be loaded."}
                  <button type="button" onClick={refreshMyShop}>Retry</button>
                </div>
              )}
            </section>
          )}

          {activePage === "orders" && (
            <section className="ml-dashboard-panel">
              <div className="ml-panel-heading">
                <div>
                  <span className="ml-section-eyebrow">ORDER MANAGEMENT</span>
                  <h2>My orders</h2>
                </div>
                <span className="ml-panel-icon"><DashboardIcon name="shopping-cart" /></span>
              </div>

              {orderActionMessage && (
  <div className="ml-orders-message" role="status">{orderActionMessage}</div>
)}
{ordersError && (
  <div className="ml-orders-message ml-orders-error">{ordersError}</div>
)}

{ordersLoading && (
  <div className="ml-orders-message">Loading your orders...</div>
)}

{!ordersLoading && !ordersError && (
  <>
    <div className="ml-orders-section">
      <div className="ml-orders-section-heading">
        <h3>Orders you placed</h3>
        <span>{customerOrders.length} orders</span>
      </div>

      {customerOrders.length === 0 ? (
        <div className="ml-orders-empty">You have not placed any orders yet.</div>
      ) : (
        <div className="ml-orders-list">
          {customerOrders.map((order) => (
            <article className="ml-order-card" key={order.id}>
              <div className="ml-order-top">
                <div>
                  <span className="ml-order-label">ORDER NUMBER</span>
                  <h3>{order.orderNumber}</h3>
                  <span className="ml-order-date">{new Date(order.createdAt).toLocaleString()}</span>
                </div>
                <span className="ml-order-status">{formatDepositStatus(order.status)}</span>
              </div>

              <div className="ml-order-items">
                {order.items.map((item) => (
                  <div className="ml-order-item" key={item.id}>
                    <div>
                      <strong>{item.productName}</strong>
                      {item.variantName && <span>{item.variantName}</span>}
                      <small>SKU: {item.sku || "-"} | Qty: {item.quantity} | {item.destinationCountry}</small>
                    </div>
                    <strong>{formatDecimal(item.lineTotalUsdt)} USDT</strong>
                  </div>
                ))}
              </div>

              <div className="ml-order-details">
                <div>
                  <span>Payment</span>
                  <strong>
                    {order.payment
                      ? `${formatDepositStatus(order.payment.method)} - ${formatDepositStatus(order.payment.status)}`
                      : "Not available"}
                  </strong>
                </div>
                <div>
                  <span>Delivery to</span>
                  <strong>{order.delivery.recipientName}</strong>
                  <small>{order.delivery.recipientPhone}</small>
                  <small>
                    {[
                      order.delivery.streetAddress,
                      order.delivery.addressLine2,
                      order.delivery.city,
                      order.delivery.stateProvince,
                      order.delivery.postalCode,
                      order.delivery.countryName,
                    ].filter(Boolean).join(", ")}
                  </small>
                </div>
              </div>

              <div className="ml-order-details" style={{ marginTop: 16 }}>
                <div>
                  <span>Delivery status</span>
                  <strong>
                    {order.status === "pending_payment_review"
                      ? "Payment under review"
                      : order.status === "paid"
                        ? "Payment confirmed - MercaLoop is arranging delivery."
                        : order.status === "delivered"
                          ? "Delivered to customer - Awaiting your confirmation."
                          : order.status === "completed"
                            ? "Delivery confirmed - Reseller payment released."
                            : order.status === "cancelled"
                              ? "Order cancelled"
                              : "Order being processed"}
                  </strong>
                </div>
              </div>

              {order.status === "delivered" && (
                <div style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="ml-nav-main active"
                    disabled={orderActionId === order.id}
                    onClick={() => void runOrderFulfilmentAction(order.id)}
                  >
                    {orderActionId === order.id ? "Processing..." : "Confirm delivery"}
                  </button>
                  <small style={{ display: "block", marginTop: 7 }}>
                    Confirm only after you have received your order. Confirmation releases the reseller payout.
                  </small>
                </div>
              )}
              <div className="ml-order-total">
                <span>Order total</span>
                <strong>{formatDecimal(order.totalUsdt)} USDT</strong>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>

    {data?.resellerAccess === true && (
      <div className="ml-orders-section">
        <div className="ml-orders-section-heading">
          <h3>Orders through your shop</h3>
          <span>{resellerOrders.length} orders</span>
        </div>

        {resellerOrders.length === 0 ? (
          <div className="ml-orders-empty">No customer orders have been placed through your shop yet.</div>
        ) : (
          <div className="ml-orders-list">
            {resellerOrders.map((order) => (
              <article className="ml-order-card" key={order.id}>
                <div className="ml-order-top">
                  <div>
                    <span className="ml-order-label">ORDER NUMBER</span>
                    <h3>{order.orderNumber}</h3>
                    <span className="ml-order-date">{new Date(order.createdAt).toLocaleString()}</span>
                  </div>
                  <span className="ml-order-status">{formatDepositStatus(order.status)}</span>
                </div>

                <div className="ml-order-items">
                  {order.items.map((item) => (
                    <div className="ml-order-item" key={item.id}>
                      <div>
                        <strong>{item.productName}</strong>
                        {item.variantName && <span>{item.variantName}</span>}
                        <small>SKU: {item.sku || "-"} | Qty: {item.quantity} | {item.destinationCountry}</small>
                      </div>
                      <strong>{formatDecimal(item.lineTotalUsdt)} USDT</strong>
                    </div>
                  ))}
                </div>

                <div className="ml-order-details">
                  <div>
                    <span>Payment</span>
                    <strong>
                      {order.payment
                        ? `${formatDepositStatus(order.payment.method)} - ${formatDepositStatus(order.payment.status)}`
                        : "Not available"}
                    </strong>
                  </div>
                  <div>
                    <span>Delivery to</span>
                    <strong>{order.delivery.recipientName}</strong>
                    <small>{order.delivery.recipientPhone}</small>
                    <small>
                      {[
                        order.delivery.streetAddress,
                        order.delivery.addressLine2,
                        order.delivery.city,
                        order.delivery.stateProvince,
                        order.delivery.postalCode,
                        order.delivery.countryName,
                      ].filter(Boolean).join(", ")}
                    </small>
                  </div>
                </div>

                <div className="ml-order-details" style={{ marginTop: 16 }}>
                  <div>
                    <span>Delivery and payout status</span>
                    <strong>
                      {order.status === "pending_payment_review"
                        ? "Customer payment is under review."
                        : order.status === "paid"
                          ? "Payment confirmed - MercaLoop is arranging delivery."
                          : order.status === "delivered"
                            ? "Delivered to customer - Awaiting customer confirmation."
                            : order.status === "completed"
                              ? "Customer confirmed delivery - Reseller payment released."
                              : order.status === "cancelled"
                                ? "Order cancelled"
                                : "Order being processed"}
                    </strong>
                  </div>
                </div>
              <div className="ml-order-total">
                  <span>Order total</span>
                  <strong>{formatDecimal(order.totalUsdt)} USDT</strong>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    )}
  </>
)}
            </section>
          )}

          {activePage === "sales-tools" && (
            <section className="ml-dashboard-panel ml-sales-tools">
              <div className="ml-panel-heading">
                <div>
                  <span className="ml-section-eyebrow">GROW WITH MERCALOOP</span>
                  <h2>Sales performance</h2>
                  <p>Track product sales, acquisition costs and completed payouts.</p>
                </div>
                <span className="ml-panel-icon">
                  <DashboardIcon name="chart-no-axes-combined" />
                </span>
              </div>

              {!data?.resellerAccess ? (
                <div className="ml-orders-empty">
                  Sales tools are available to approved resellers.
                </div>
              ) : (
                <>
                  <div className="ml-sales-filters">
                    <label>
                      <span>Reporting period</span>
                      <select
                        value={salesPeriod}
                        onChange={(event) => setSalesPeriod(event.target.value)}
                      >
                        <option value="all">Latest 100 orders</option>
                        <option value="7">Last 7 days</option>
                        <option value="30">Last 30 days</option>
                      </select>
                    </label>

                    <label>
                      <span>Order status</span>
                      <select
                        value={salesStatus}
                        onChange={(event) => setSalesStatus(event.target.value)}
                      >
                        <option value="all">All statuses</option>
                        <option value="pending_payment_review">Payment review</option>
                        <option value="paid">Paid</option>
                        <option value="dispatched">Dispatched</option>
                        <option value="delivered">Delivered</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </label>
                  </div>

                  <div className="ml-sales-scope-note">
                    Reports use the latest 100 orders returned by the marketplace.
                    Sales, costs and payouts below include completed orders only.
                  </div>

                  <div className="ml-activity-summary ml-sales-summary">
                    <article className="ml-activity-stat">
                      <span className="ml-activity-stat-icon"><ShoppingBag size={19} /></span>
                      <div>
                        <small>ORDERS</small>
                        <strong>{salesFilteredOrders.length}</strong>
                        <span>Matching selected filters</span>
                      </div>
                    </article>

                    <article className="ml-activity-stat">
                      <span className="ml-activity-stat-icon"><CheckCircle2 size={19} /></span>
                      <div>
                        <small>PRODUCT SALES</small>
                        <strong>{formatDecimal(salesProductRevenue.toFixed(2))}</strong>
                        <span>USDT, completed orders</span>
                      </div>
                    </article>

                    <article className="ml-activity-stat">
                      <span className="ml-activity-stat-icon"><Wallet size={19} /></span>
                      <div>
                        <small>RESELLER PAYOUTS</small>
                        <strong>{formatDecimal(salesPayoutTotal.toFixed(2))}</strong>
                        <span>USDT credited on completion</span>
                      </div>
                    </article>

                    <article className="ml-activity-stat">
                      <span className="ml-activity-stat-icon"><ShoppingBag size={19} /></span>
                      <div>
                        <small>PRODUCT COST</small>
                        <strong>
                          {salesCostsComplete
                            ? formatDecimal(salesProductCost.toFixed(2))
                            : "Incomplete"}
                        </strong>
                        <span>USDT, allocated stock cost</span>
                      </div>
                    </article>

                    <article className="ml-activity-stat ml-activity-stat-highlight">
                      <span className="ml-activity-stat-icon"><CheckCircle2 size={19} /></span>
                      <div>
                        <small>ESTIMATED GROSS PROFIT</small>
                        <strong>
                          {salesCostsComplete
                            ? formatDecimal(salesGrossProfit.toFixed(2))
                            : "Unavailable"}
                        </strong>
                        <span>Product sales minus product cost, USDT</span>
                      </div>
                    </article>
                  </div>

                  <div className="ml-activity-section ml-sales-products">
                    <div className="ml-activity-section-heading">
                      <div>
                        <span className="ml-section-eyebrow">PRODUCT PERFORMANCE</span>
                        <h3>Best-selling products</h3>
                      </div>
                      <span className="ml-activity-count">
                        {salesProductRows.length} products
                      </span>
                    </div>

                    {salesProductRows.length === 0 ? (
                      <div className="ml-orders-empty">
                        Completed product sales will appear here.
                      </div>
                    ) : (
                      <div className="ml-sales-table-wrap">
                        <table className="ml-sales-table">
                          <thead>
                            <tr>
                              <th>Product</th>
                              <th>SKU</th>
                              <th>Units sold</th>
                              <th>Sales (USDT)</th>
                              <th>Cost (USDT)</th>
                              <th>Gross profit (USDT)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {salesProductRows.map((product) => (
                              <tr key={product.sku + product.name}>
                                <td>{product.name}</td>
                                <td>{product.sku}</td>
                                <td>{product.quantity}</td>
                                <td>{formatDecimal(product.revenue.toFixed(2))}</td>
                                <td>
                                  {product.costComplete
                                    ? formatDecimal(product.cost.toFixed(2))
                                    : "Unavailable"}
                                </td>
                                <td>
                                  {product.costComplete
                                    ? formatDecimal((product.revenue - product.cost).toFixed(2))
                                    : "Unavailable"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}
            </section>
          )}
          {activePage === "activity" && (
            <section className="ml-dashboard-panel">
              <div className="ml-panel-heading">
                <div>
                  <span className="ml-section-eyebrow">MARKETPLACE RECORDS</span>
                  <h2>Sales & activity</h2>
                </div>
                <span className="ml-panel-icon"><DashboardIcon name="shopping-cart" /></span>
              </div>

              {!data?.resellerAccess ? (
                <div className="ml-orders-empty">
                  Sales and marketplace activity are available to approved resellers.
                </div>
              ) : (
                <div className="ml-activity-layout">
                  {ordersError && (
                    <div className="ml-activity-error" role="alert">
                      {ordersError}
                    </div>
                  )}

                  <div className="ml-activity-summary">
                    <article className="ml-activity-stat">
                      <span className="ml-activity-stat-icon"><ShoppingBag size={19} /></span>
                      <div>
                        <small>TOTAL ORDERS</small>
                        <strong>{resellerOrders.length}</strong>
                        <span>Orders through your shop</span>
                      </div>
                    </article>

                    <article className="ml-activity-stat">
                      <span className="ml-activity-stat-icon"><Clock3 size={19} /></span>
                      <div>
                        <small>IN PROGRESS</small>
                        <strong>
                          {resellerOrders.filter(
                            (order) => !["completed", "cancelled"].includes(order.status),
                          ).length}
                        </strong>
                        <span>Awaiting completion</span>
                      </div>
                    </article>

                    <article className="ml-activity-stat">
                      <span className="ml-activity-stat-icon"><CheckCircle2 size={19} /></span>
                      <div>
                        <small>COMPLETED ORDERS</small>
                        <strong>
                          {resellerOrders.filter((order) => order.status === "completed").length}
                        </strong>
                        <span>Customer confirmed delivery</span>
                      </div>
                    </article>

                    <article className="ml-activity-stat ml-activity-stat-highlight">
                      <span className="ml-activity-stat-icon"><Wallet size={19} /></span>
                      <div>
                        <small>COMPLETED SALES VALUE</small>
                        <strong>
                          {resellerOrders
                            .filter((order) => order.status === "completed")
                            .reduce(
                              (total, order) => total + (Number(order.subtotalUsdt) || 0),
                              0,
                            )
                            .toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}
                          <span className="ml-activity-currency"> USDT</span>
                        </strong>
                        <span>Product subtotal of completed orders</span>
                      </div>
                    </article>
                  </div>

                  <div className="ml-activity-section">
                    <div className="ml-activity-section-heading">
                      <div>
                        <span className="ml-section-eyebrow">YOUR MARKETPLACE</span>
                        <h3>Recent shop orders</h3>
                      </div>
                      <span className="ml-activity-count">
                        {resellerOrders.length} total
                      </span>
                    </div>

                    {ordersLoading ? (
                      <div className="ml-orders-empty">Loading your marketplace activity...</div>
                    ) : resellerOrders.length === 0 ? (
                      <div className="ml-orders-empty">
                        <ShoppingBag size={25} />
                        <strong>No marketplace orders yet</strong>
                        <span>
                          Customer orders placed through your shop will appear here.
                        </span>
                      </div>
                    ) : (
                      <div className="ml-activity-orders">
                        {[...resellerOrders]
                          .sort(
                            (a, b) =>
                              new Date(b.createdAt).getTime() -
                              new Date(a.createdAt).getTime(),
                          )
                          .slice(0, 10)
                          .map((order) => (
                            <article className="ml-activity-order" key={order.id}>
                              <div className="ml-activity-order-top">
                                <div>
                                  <small>ORDER REFERENCE</small>
                                  <strong>{order.orderNumber}</strong>
                                  <span>
                                    {new Date(order.createdAt).toLocaleString()}
                                  </span>
                                </div>
                                <span
                                  className={`ml-activity-status ml-activity-status-${order.status.replace(/[^a-z0-9-]/gi, "-")}`}
                                >
                                  {formatDepositStatus(order.status)}
                                </span>
                              </div>

                              <div className="ml-activity-order-products">
                                {order.items.map((item) => (
                                  <div className="ml-activity-product" key={item.id}>
                                    <div>
                                      <strong>{item.productName}</strong>
                                      <span>
                                        Qty: {item.quantity}
                                        {item.variantName ? ` - ${item.variantName}` : ""}
                                      </span>
                                    </div>
                                    <strong>{formatDecimal(item.lineTotalUsdt)} USDT</strong>
                                  </div>
                                ))}
                              </div>

                              <div className="ml-activity-order-footer">
                                <div>
                                  <small>PAYMENT</small>
                                  <strong>
                                    {order.payment
                                      ? formatDepositStatus(order.payment.status)
                                      : "Not available"}
                                  </strong>
                                </div>
                                <div>
                                  <small>DESTINATION</small>
                                  <strong>{order.delivery.countryName}</strong>
                                </div>
                                <div>
                                  <small>ORDER TOTAL</small>
                                  <strong>{formatDecimal(order.totalUsdt)} USDT</strong>
                                </div>
                              </div>
                            </article>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="ml-activity-footnote">
                    Sales value includes the product subtotal of completed orders only.
                    Cancelled and unfinished orders are excluded.
                  </div>
                </div>
              )}
            </section>
          )}

          {isWalletPage && (
            <>
              {!isReseller ? (
                <article className="ml-coming-card">
                  <span className="ml-coming-icon"><DashboardIcon name="shopping-bag" /></span>
                  <div>
                    <h3>Reseller wallet access</h3>
                    <p>
                      The MercaLoop wallet is available only to approved
                      resellers. Your customer account remains active
                      while reseller access is pending or unavailable.
                    </p>
                    <span className="ml-coming-label">
                      RESELLER ACCESS REQUIRED
                    </span>
                  </div>
                </article>
              ) : (
                <>
                  {activePage === "wallet-overview" && (
                    <section className="ml-dashboard-panel">
                      <div className="ml-panel-heading">
                        <div>
                          <span className="ml-section-eyebrow">
                            FINANCIAL OVERVIEW
                          </span>
                          <h2>Your USDT wallet</h2>
                        </div>
                        <span className="ml-panel-icon"><DashboardIcon name="wallet" /></span>
                      </div>

                      {walletLoading ? (
                        <p>Loading your secure USDT wallet...</p>
                      ) : walletError ? (
                        <p>{walletError}</p>
                      ) : wallet ? (
                        <>
                          <div className="ml-dashboard-stats">
                            <article className="ml-stat-card">
                              <span className="ml-stat-icon lime"><DashboardIcon name="wallet" size={20} /></span>
                              <span className="ml-stat-label">
                                Available balance
                              </span>
                              <strong className="ml-stat-value">
                                {formatWalletBalance(wallet.balance)}{" "}
                                {wallet.currency}
                              </strong>
                              <small>Current wallet balance</small>
                            </article>

                            <article className="ml-stat-card">
                              <span className="ml-stat-icon dark"><DashboardIcon name="check-circle" size={20} /></span>
                              <span className="ml-stat-label">
                                Wallet status
                              </span>
                              <strong className="ml-stat-value">
                                {wallet.status}
                              </strong>
                              <small>Wallet account status</small>
                            </article>

                            <article className="ml-stat-card">
                              <span className="ml-stat-icon soft"><DashboardIcon name="credit-card" size={20} /></span>
                              <span className="ml-stat-label">
                                Wallet currency
                              </span>
                              <strong className="ml-stat-value">
                                {wallet.currency}
                              </strong>
                              <small>Wallet base currency</small>
                            </article>
                          </div>

                          <div className="ml-detail-list">
                            <div>
                              <span>Wallet ID</span>
                              <strong>{wallet.walletId}</strong>
                            </div>
                          </div>
                        </>
                      ) : (
                        <p>Your wallet information is not available.</p>
                      )}

                      <div className="ml-coming-grid">
                        <button
                          className="ml-deposit-submit"
                          type="button"
                          onClick={() => selectPage("wallet-deposit", "wallet")}
                        >
                          Deposit funds
                        </button>
                        <button
                          className="ml-deposit-submit"
                          type="button"
                          onClick={() => selectPage("wallet-withdraw", "wallet")}
                        >
                          Withdraw funds
                        </button>
                      </div>
                    </section>
                  )}

                  {activePage === "wallet-deposit" && (
                    <>
                      {renderDepositForm()}
                    </>
                  )}

                  {activePage === "wallet-deposit-history" && (
                    <section className="ml-deposit-section">
                      <div className="ml-deposit-history-heading">
                        <div>
                          <span className="ml-section-eyebrow">
                            YOUR RECORDS
                          </span>
                          <h3>Deposit history</h3>
                        </div>
                        <button
                          type="button"
                          onClick={refreshDepositData}
                          disabled={depositLoading}
                        >
                          {depositLoading ? "Refreshing..." : "Refresh"}
                        </button>
                      </div>

                      {depositError && (
                        <div className="ml-deposit-message error" role="alert">
                          {depositError}
                        </div>
                      )}

                      {depositSuccess && (
                        <div className="ml-deposit-message success" role="status">
                          {depositSuccess}
                        </div>
                      )}

                      {renderDepositHistory()}
                    </section>
                  )}

                  {activePage === "wallet-withdraw" && (
                    <section className="ml-dashboard-panel">
                      <div className="ml-panel-heading">
                        <div>
                          <span className="ml-section-eyebrow">
                            WALLET PAYOUT
                          </span>
                          <h2>Withdraw funds</h2>
                        </div>
                        <span className="ml-panel-icon"><DashboardIcon name="arrow-down-to-line" /></span>
                      </div>

                      <ResellerWithdrawals apiUrl={API_URL ?? ""} mode="form" />
</section>
                  )}

                  {activePage === "wallet-withdraw-history" && (
                    <section className="ml-dashboard-panel">
                      <div className="ml-panel-heading">
                        <div>
                          <span className="ml-section-eyebrow">
                            YOUR RECORDS
                          </span>
                          <h2>Withdrawal history</h2>
                        </div>
                        <span className="ml-panel-icon"><DashboardIcon name="arrow-down-to-line" /></span>
                      </div>

                      <ResellerWithdrawals apiUrl={API_URL ?? ""} mode="history" />
</section>
                  )}
                </>
              )}
            </>
          )}

          {activePage === "customer-support" && (
            <DashboardMessaging key="customer-support" initialTab="support" />
          )}

          {activePage === "product-chats" && (
            <DashboardMessaging key="product-chats" initialTab="product_chat" />
          )}

          <footer className="ml-dashboard-footer">
            <span>(c) {new Date().getFullYear()} MercaLoop</span>
            <span>Discover More. Sell Smarter.</span>
          </footer>
        </div>
      </section>
    </main>
  );
}

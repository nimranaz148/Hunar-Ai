"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Plus,
  RefreshCw,
  Search,
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  MessageCircle,
  Share2,
  DollarSign,
  Package,
  X,
  Send,
  Eye,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { FormField } from "@/components/ui/FormField";
import {
  OrdersService,
  ShopSettingsService,
  BusinessService,
  ProductsService,
  type OrderResponse,
  type OrderMetricsResponse,
  type ShopSettingsResponse,
  type ProductResponse,
  apiErrorDetail,
} from "@/lib/api";
import { formatPKR, formatDate } from "@/lib/format";

export default function OrdersLogPage() {
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [metrics, setMetrics] = useState<OrderMetricsResponse | null>(null);
  const [shopSettings, setShopSettings] = useState<ShopSettingsResponse | null>(null);
  const [products, setProducts] = useState<ProductResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal: Log Order
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState<string>("");
  const [orderQuantity, setOrderQuantity] = useState<number>(1);
  const [orderAmount, setOrderAmount] = useState<number | "">("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [orderStatus, setOrderStatus] = useState<string>("confirmed");
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  // Modal: Share Confirmation Link
  const [shareTarget, setShareTarget] = useState<OrderResponse | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setIsRefreshing(true);
    else setIsLoading(true);
    setErrorMessage(null);

    try {
      const [ordersData, metricsData, settingsData, bizData] = await Promise.all([
        OrdersService.listMyOrdersApiV1OrdersGet({}),
        OrdersService.getMyOrderMetricsApiV1OrdersMetricsGet(),
        ShopSettingsService.getMyShopSettingsApiV1ShopSettingsMeGet().catch(() => null),
        BusinessService.getCurrentUserBusinessApiV1BusinessesGet().catch(() => null),
      ]);

      setOrders(ordersData || []);
      setMetrics(metricsData);
      setShopSettings(settingsData);

      if (bizData?.id) {
        const prodData = await ProductsService.listProductsApiV1BusinessesBusinessIdProductsGet({
          businessId: bizData.id,
        }).catch(() => []);
        setProducts(prodData || []);
      }
    } catch (err: unknown) {
      console.error("Failed to load orders data:", err);
      setErrorMessage("Could not load your orders. Please check your connection.");
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    Promise.resolve().then(() => {
      if (!ignore) loadData();
    });
    return () => {
      ignore = true;
    };
  }, [loadData]);

  // When product changes in modal, auto-fill amount
  const handleProductSelect = (prodId: string) => {
    setSelectedProductId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (prod) {
      setOrderAmount(prod.price_pkr * (orderQuantity || 1));
    }
  };

  const handleQuantityChange = (qty: number) => {
    setOrderQuantity(qty);
    const prod = products.find((p) => p.id === selectedProductId);
    if (prod) {
      setOrderAmount(prod.price_pkr * (qty || 1));
    }
  };

  // Submit Log Order
  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderAmount || Number(orderAmount) <= 0) {
      setErrorMessage("Please enter a valid order amount.");
      return;
    }

    setIsSubmittingOrder(true);
    setErrorMessage(null);
    try {
      const created = await OrdersService.recordNewOrderApiV1OrdersPost({
        requestBody: {
          product_id: selectedProductId || undefined,
          quantity: orderQuantity,
          amount_pkr: Number(orderAmount),
          customer_name: customerName.trim() || undefined,
          customer_phone: customerPhone.trim() || undefined,
          status: orderStatus,
        },
      });

      setSuccessMessage(`Order #${created.id.slice(0, 8)} recorded successfully.`);
      setIsLogModalOpen(false);
      // Reset form
      setSelectedProductId("");
      setOrderQuantity(1);
      setOrderAmount("");
      setCustomerName("");
      setCustomerPhone("");
      setOrderStatus("confirmed");
      loadData(true);
    } catch (err: unknown) {
      setErrorMessage(apiErrorDetail(err, "Failed to record order."));
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  // Change Status Handler
  const handleStatusChange = async (orderId: string, newStatus: string) => {
    try {
      await OrdersService.changeOrderStatusApiV1OrdersOrderIdStatusPatch({
        orderId,
        requestBody: { status: newStatus },
      });
      loadData(true);
    } catch (err) {
      console.error("Failed to update order status:", err);
      setErrorMessage("Could not update order status.");
    }
  };

  // Generate Token Handler
  const handleGenerateToken = async (order: OrderResponse) => {
    try {
      const updated = await OrdersService.generateConfirmationLinkApiV1OrdersOrderIdTokenPost({
        orderId: order.id,
      });
      setShareTarget(updated);
      loadData(true);
    } catch (err) {
      console.error("Failed to generate confirmation token:", err);
    }
  };

  const copyConfirmationUrl = (token: string, orderId: string) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/c/${token}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedOrderId(orderId);
      setTimeout(() => setCopiedOrderId(null), 2500);
    }
  };

  // Filtered orders
  const filteredOrders = orders.filter((o) => {
    const matchesStatus = statusFilter === "all" || o.status === statusFilter;
    const matchesSource = sourceFilter === "all" || o.source === sourceFilter;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      o.id.toLowerCase().includes(q) ||
      (o.product_name && o.product_name.toLowerCase().includes(q)) ||
      (o.customer_name && o.customer_name.toLowerCase().includes(q)) ||
      (o.customer_phone && o.customer_phone.includes(q));
    return matchesStatus && matchesSource && matchesSearch;
  });

  return (
    <AppShell role="entrepreneur">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header Banner */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-accent)] uppercase tracking-wider">
              <ShoppingBag className="w-4 h-4" />
              <span>Phase 7 — Shop &amp; Orders</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--color-fg)] mt-1">
              Orders &amp; WhatsApp Sales
            </h1>
            <p className="text-sm text-[var(--color-fg-muted)] mt-1">
              Log sales in one tap, share single-use confirmation links on WhatsApp, and build your verified founder track record.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {shopSettings && (
              <Link
                href={`/s/${shopSettings.slug}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)] transition-colors"
              >
                <span>View My Shop</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}

            <button
              onClick={() => setIsLogModalOpen(true)}
              data-testid="log-order-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-accent)] text-[var(--color-fg-inverse)] hover:bg-[var(--color-accent-hover)] transition-colors shadow-[var(--shadow-sm)]"
            >
              <Plus className="w-4 h-4" />
              <span>Log New Order</span>
            </button>

            <button
              onClick={() => loadData(true)}
              disabled={isRefreshing || isLoading}
              className="p-2 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
              title="Refresh Orders"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Feedback Notices */}
        {successMessage && (
          <div className="p-3.5 rounded-[var(--radius-md)] bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button onClick={() => setSuccessMessage(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="p-3.5 rounded-[var(--radius-md)] bg-rose-500/10 border border-rose-500/30 text-rose-800 dark:text-rose-300 text-xs flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button onClick={() => setErrorMessage(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Metrics Row (Task 107) */}
        {metrics && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {/* Total Orders */}
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-ink)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)] flex flex-col justify-between">
              <span className="text-2xs font-semibold uppercase tracking-wider text-[var(--color-fg-subtle)]">
                Total Orders
              </span>
              <div className="mt-2">
                <span className="text-2xl font-bold text-[var(--color-fg)]">
                  {metrics.total_orders_count}
                </span>
                <span className="text-xs text-[var(--color-fg-muted)] ml-1">orders</span>
              </div>
              <span className="text-3xs text-[var(--color-fg-subtle)] mt-1">
                {metrics.self_logged_orders_count} self-logged
              </span>
            </div>

            {/* Confirmed Orders */}
            <div className="rounded-[var(--radius-lg)] border border-emerald-500/40 bg-emerald-500/5 p-4 shadow-[var(--shadow-sm)] flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-2xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Customer Confirmed
                </span>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-2">
                <span className="text-2xl font-bold text-emerald-800 dark:text-emerald-300">
                  {metrics.confirmed_orders_count}
                </span>
                <span className="text-xs text-emerald-700 dark:text-emerald-400 ml-1">verified</span>
              </div>
              <span className="text-3xs text-emerald-700 dark:text-emerald-400 mt-1">
                Credits founder record &bull; Single-use token
              </span>
            </div>

            {/* Total Revenue */}
            <div className="rounded-[var(--radius-lg)] border border-[var(--color-ink)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)] flex flex-col justify-between">
              <span className="text-2xs font-semibold uppercase tracking-wider text-[var(--color-fg-subtle)]">
                Total Revenue
              </span>
              <div className="mt-2">
                <span className="text-2xl font-bold text-[var(--color-fg)]">
                  Rs {metrics.total_revenue_pkr.toLocaleString()}
                </span>
              </div>
              <span className="text-3xs text-[var(--color-fg-subtle)] mt-1">
                Confirmed + self-logged
              </span>
            </div>

            {/* Confirmed Revenue */}
            <div className="rounded-[var(--radius-lg)] border border-emerald-500/40 bg-emerald-500/5 p-4 shadow-[var(--shadow-sm)] flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-2xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Verified Revenue
                </span>
                <DollarSign className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-2">
                <span className="text-2xl font-bold text-emerald-800 dark:text-emerald-300">
                  Rs {metrics.confirmed_revenue_pkr.toLocaleString()}
                </span>
              </div>
              <span className="text-3xs text-emerald-700 dark:text-emerald-400 mt-1">
                Customer-confirmed sales only
              </span>
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)] space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-fg-subtle)]" />
              <input
                type="text"
                placeholder="Search orders by product name, customer nickname, or phone..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] focus:outline-none focus:border-[var(--color-accent)] text-[var(--color-fg)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] focus:outline-none focus:border-[var(--color-accent)] text-[var(--color-fg)]"
              >
                <option value="all">All Statuses</option>
                <option value="inquiry">Inquiry</option>
                <option value="confirmed">Confirmed</option>
                <option value="delivered">Delivered</option>
                <option value="paid">Paid</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="px-3 py-2 text-sm bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] focus:outline-none focus:border-[var(--color-accent)] text-[var(--color-fg)]"
              >
                <option value="all">All Sources</option>
                <option value="customer_confirmed">Customer Confirmed Only</option>
                <option value="self">Self-Logged Only</option>
              </select>
            </div>
          </div>
        </div>

        {/* Orders Table */}
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-lg)] animate-pulse"
              />
            ))}
          </div>
        ) : filteredOrders.length === 0 ? (
          <EmptyState
            title="No orders found"
            description={
              orders.length === 0
                ? "You haven't logged any orders yet. When a customer reaches out or completes a purchase, log it in one tap!"
                : "No orders match your filter criteria."
            }
            action={
              <button
                onClick={() => setIsLogModalOpen(true)}
                className="px-4 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-accent)] text-[var(--color-fg-inverse)]"
              >
                Log First Order
              </button>
            }
          />
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((order) => {
              const isConfirmed = order.source === "customer_confirmed";
              const isDelivered = order.status === "delivered";

              return (
                <div
                  key={order.id}
                  data-testid={`order-row-${order.id}`}
                  className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-surface)] p-4 shadow-[var(--shadow-sm)] flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[var(--color-fg)]">
                        {order.product_name || "Custom Order"}
                      </span>
                      {order.quantity > 1 && (
                        <span className="text-2xs font-semibold px-2 py-0.5 rounded bg-[var(--color-surface-subtle)] border border-[var(--color-border)]">
                          Qty: {order.quantity}
                        </span>
                      )}
                      <span className="font-bold text-sm text-[var(--color-fg)]">
                        Rs {order.amount_pkr.toLocaleString()}
                      </span>

                      {/* Source Badge */}
                      {isConfirmed ? (
                        <span
                          data-testid="badge-customer-confirmed"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-3xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                          title="Verified receipt confirmed directly by customer link"
                        >
                          <ShieldCheck className="w-3 h-3 text-emerald-600" />
                          <span>Customer Confirmed</span>
                        </span>
                      ) : (
                        <span
                          data-testid="badge-self-logged"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-3xs font-medium bg-[var(--color-surface-subtle)] text-[var(--color-fg-muted)] border border-[var(--color-border)]"
                        >
                          <span>Self-Logged</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-fg-muted)]">
                      {order.customer_name && (
                        <span>
                          Customer: <strong>{order.customer_name}</strong>
                        </span>
                      )}
                      {order.customer_phone && (
                        <span>
                          Phone: <strong>{order.customer_phone}</strong>
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[var(--color-fg-subtle)]" />
                        {formatDate(order.created_at)}
                      </span>
                      {order.rating && (
                        <span className="text-amber-600 font-semibold flex items-center gap-0.5">
                          ★ {order.rating}/5
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions & Status Dropdown */}
                  <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                    <select
                      value={order.status}
                      onChange={(e) => handleStatusChange(order.id, e.target.value)}
                      className="px-2.5 py-1 text-xs font-semibold bg-[var(--color-surface-subtle)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)]"
                    >
                      <option value="inquiry">Inquiry</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="delivered">Delivered</option>
                      <option value="paid">Paid</option>
                      <option value="cancelled">Cancelled</option>
                    </select>

                    {/* WhatsApp Customer Confirmation Action */}
                    {isDelivered && !isConfirmed && (
                      <div className="flex items-center gap-1.5">
                        {order.confirm_token ? (
                          <>
                            <button
                              onClick={() => copyConfirmationUrl(order.confirm_token!, order.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-fg)] hover:bg-[var(--color-surface-hover)] transition-colors"
                              title="Copy confirmation link"
                            >
                              {copiedOrderId === order.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedOrderId === order.id ? "Copied!" : "Copy Link"}</span>
                            </button>

                            {order.customer_phone && (
                              <a
                                href={`https://wa.me/${order.customer_phone}?text=${encodeURIComponent(
                                  `Assalam-o-Alaikum! Shukriya for your order. Please tap this quick link to confirm receipt and rate: ${
                                    typeof window !== "undefined" ? window.location.origin : ""
                                  }/c/${order.confirm_token}`
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-md)] bg-[#25D366] text-white hover:bg-[#1EBE5D] transition-colors"
                              >
                                <MessageCircle className="w-3.5 h-3.5 fill-white" />
                                <span>WhatsApp Link</span>
                              </a>
                            )}
                          </>
                        ) : (
                          <button
                            onClick={() => handleGenerateToken(order)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-accent)] text-[var(--color-fg-inverse)] hover:bg-[var(--color-accent-hover)] transition-colors"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Ask Customer to Confirm</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: Log New Order */}
        {isLogModalOpen && (
          <div
            data-testid="log-order-modal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          >
            <div className="w-full max-w-md bg-[var(--color-surface)] border border-[var(--color-ink)] rounded-[var(--radius-lg)] p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[var(--color-accent)]" />
                  <h3 className="text-base font-bold text-[var(--color-fg)]">Log Order</h3>
                </div>
                <button
                  onClick={() => setIsLogModalOpen(false)}
                  className="text-[var(--color-fg-muted)] hover:text-[var(--color-fg)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateOrder} className="space-y-4">
                <FormField label="Product (Optional)" name="product">
                  <select
                    id="product"
                    value={selectedProductId}
                    onChange={(e) => handleProductSelect(e.target.value)}
                    className="w-full p-2.5 text-xs bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)]"
                  >
                    <option value="">-- Custom Order / No Product --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Rs {p.price_pkr.toLocaleString()})
                      </option>
                    ))}
                  </select>
                </FormField>

                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Quantity" name="quantity">
                    <input
                      id="quantity"
                      type="number"
                      min={1}
                      value={orderQuantity}
                      onChange={(e) => handleQuantityChange(Number(e.target.value))}
                      className="w-full p-2.5 text-xs bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)]"
                    />
                  </FormField>

                  <FormField label="Total Amount (PKR)" name="amount">
                    <input
                      id="amount"
                      type="number"
                      required
                      min={1}
                      value={orderAmount}
                      onChange={(e) => setOrderAmount(Number(e.target.value))}
                      placeholder="e.g. 1800"
                      className="w-full p-2.5 text-xs bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)]"
                    />
                  </FormField>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Customer Name (Optional)" name="customer_name">
                    <input
                      id="customer_name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Sara"
                      className="w-full p-2.5 text-xs bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)]"
                    />
                  </FormField>

                  <FormField label="Customer Phone (Optional)" name="customer_phone">
                    <input
                      id="customer_phone"
                      type="text"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="e.g. 03211234567"
                      className="w-full p-2.5 text-xs bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)]"
                    />
                  </FormField>
                </div>

                <FormField label="Status" name="status">
                  <select
                    id="status"
                    value={orderStatus}
                    onChange={(e) => setOrderStatus(e.target.value)}
                    className="w-full p-2.5 text-xs bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)] text-[var(--color-fg)]"
                  >
                    <option value="inquiry">Inquiry</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="delivered">Delivered (Generates confirmation link)</option>
                    <option value="paid">Paid</option>
                  </select>
                </FormField>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--color-border)]">
                  <button
                    type="button"
                    onClick={() => setIsLogModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-[var(--color-fg)] bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[var(--radius-md)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingOrder}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[var(--color-fg-inverse)] bg-[var(--color-accent)] rounded-[var(--radius-md)] hover:bg-[var(--color-accent-hover)] transition-colors disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isSubmittingOrder ? "Recording..." : "Save Order"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

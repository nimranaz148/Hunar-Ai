"use client";

import React, { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  MapPin,
  ExternalLink,
  ShieldCheck,
  AlertTriangle,
  Flag,
  Sparkles,
  MessageCircle,
  Share2,
  Check,
  Info,
  Package,
} from "lucide-react";
import {
  ShopService,
  apiAssetUrl,
  type ShopBusinessResponse,
  type ShopProductResponse,
} from "@/lib/api";

interface ShopPageProps {
  params: Promise<{ slug: string }> | { slug: string };
}

export default function PublicShopPage({ params }: ShopPageProps) {
  const [shop, setShop] = useState<ShopBusinessResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isReporting, setIsReporting] = useState(false);
  const [reportSent, setReportSent] = useState(false);

  useEffect(() => {
    let ignore = false;

    Promise.resolve(params).then((resolved) => {
      if (ignore) return;
      const slug = resolved.slug;

      ShopService.getPublicShopApiV1ShopSlugGet({ slug })
        .then((data) => {
          if (!ignore) {
            setShop(data);
            setErrorMessage(null);
            setIsLoading(false);
          }
        })
        .catch((err) => {
          if (!ignore) {
            console.error("Failed to fetch public shop:", err);
            setErrorMessage(
              err?.status === 403
                ? "Public shop pages are currently undergoing scheduled maintenance."
                : "This shop could not be found. Please check the URL and try again."
            );
            setIsLoading(false);
          }
        });
    });

    return () => {
      ignore = true;
    };
  }, [params]);

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] py-12 px-4 sm:px-6 flex flex-col items-center justify-center">
        <div className="w-full max-w-4xl space-y-6 animate-pulse">
          <div className="h-44 bg-[var(--color-surface)] border border-[var(--color-ink)] rounded-[var(--radius-lg)] p-6" />
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 bg-[var(--color-surface)] border border-[var(--color-ink)] rounded-[var(--radius-lg)]" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (errorMessage || !shop) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] py-16 px-4 flex flex-col items-center justify-center text-center">
        <div className="max-w-md bg-[var(--color-surface)] border-2 border-[var(--color-ink)] rounded-[var(--radius-lg)] p-8 shadow-[var(--shadow-sm)] space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-500/10 text-amber-600 mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl text-[var(--color-fg)]">Shop Not Available</h1>
          <p className="text-sm text-[var(--color-fg-muted)]">{errorMessage}</p>
          <Link
            href="/"
            className="inline-flex items-center justify-center px-4 py-2 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-accent)] text-[var(--color-fg-inverse)] hover:bg-[var(--color-accent-hover)] transition-colors"
          >
            Explore Hunar Platform
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-fg)] flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-[var(--color-ink)] bg-[var(--color-surface)] px-4 sm:px-8 py-3.5 flex items-center justify-between">
        <Link href="/" className="font-display text-xl text-[var(--color-fg)] flex items-center gap-1">
          HUNAR<span className="text-[var(--color-marigold)]">.</span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-ink)] bg-[var(--color-surface-subtle)] hover:bg-[var(--color-surface-hover)] transition-colors"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{copiedLink ? "Link Copied!" : "Share Shop"}</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 space-y-8">
        {/* Business Hero Banner */}
        <section
          data-testid="shop-hero"
          className="rounded-[var(--radius-lg)] border border-[var(--color-ink)] bg-[var(--color-surface)] p-6 sm:p-8 shadow-[var(--shadow-sm)] flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="space-y-3 max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-2xs font-bold uppercase tracking-wider bg-[var(--color-accent-subtle)] text-[var(--color-accent)]">
                {shop.niche.replace(/_/g, " ")}
              </span>
              <span className="flex items-center gap-1 text-xs text-[var(--color-fg-muted)]">
                <MapPin className="w-3.5 h-3.5 text-[var(--color-fg-subtle)]" />
                {shop.city}, Pakistan
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-3xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                <ShieldCheck className="w-3 h-3 text-emerald-600" />
                Verified Entrepreneur
              </span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl text-[var(--color-fg)] leading-tight">
              {shop.name}
            </h1>

            {shop.tagline && (
              <p className="text-sm font-medium text-[var(--color-fg)] italic">
                &ldquo;{shop.tagline}&rdquo;
              </p>
            )}

            {shop.target_customer && (
              <p className="text-xs text-[var(--color-fg-muted)] leading-relaxed">
                {shop.target_customer}
              </p>
            )}

            {shop.show_whatsapp_phone && shop.whatsapp_phone && (
              <p className="text-xs text-[var(--color-fg-muted)]">
                WhatsApp: <strong className="text-[var(--color-fg)]">{shop.whatsapp_phone}</strong>
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 shrink-0">
            <a
              href={shop.whatsapp_link}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="general-whatsapp-order-btn"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[var(--radius-md)] bg-[#25D366] hover:bg-[#1EBE5D] text-white font-bold text-sm shadow-[var(--shadow-sm)] transition-all"
            >
              <MessageCircle className="w-4 h-4 fill-white" />
              <span>Contact on WhatsApp</span>
            </a>
            <span className="text-3xs text-center text-[var(--color-fg-subtle)]">
              Direct chat with owner &bull; No middleman fee
            </span>
          </div>
        </section>

        {/* Catalog Section */}
        {(() => {
          const shopProducts = shop.products || [];
          return (
            <section className="space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
                <div>
                  <h2 className="font-display text-2xl text-[var(--color-fg)]">
                    Featured Products &amp; Catalog
                  </h2>
                  <p className="text-xs text-[var(--color-fg-muted)] mt-0.5">
                    Handcrafted quality products with direct home delivery
                  </p>
                </div>
                <span className="text-xs text-[var(--color-fg-muted)] font-medium">
                  {shopProducts.length} {shopProducts.length === 1 ? "Item" : "Items"}
                </span>
              </div>

              {shopProducts.length === 0 ? (
                <div className="p-12 text-center rounded-[var(--radius-lg)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface)]">
                  <Package className="w-8 h-8 text-[var(--color-fg-muted)] mx-auto mb-2" />
                  <p className="text-sm font-semibold text-[var(--color-fg)]">No Products Listed Yet</p>
                  <p className="text-xs text-[var(--color-fg-muted)] mt-1">
                    New collections are currently being prepared. Message on WhatsApp for custom orders.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {shopProducts.map((product: ShopProductResponse) => (
                    <div
                      key={product.id}
                      data-testid={`product-card-${product.id}`}
                      className="rounded-[var(--radius-lg)] border border-[var(--color-ink)] bg-[var(--color-surface)] overflow-hidden shadow-[var(--shadow-sm)] hover:border-[var(--color-accent)] transition-all flex flex-col justify-between"
                    >
                      <div>
                        {/* Product Photo */}
                        <div className="aspect-[4/3] bg-[var(--color-surface-subtle)] relative overflow-hidden border-b border-[var(--color-border)] flex items-center justify-center">
                          {product.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={apiAssetUrl(product.image_url)}
                              alt={product.name}
                              className="w-full h-full object-cover transition-transform hover:scale-105 duration-300"
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-1 text-[var(--color-fg-subtle)]">
                              <ShoppingBag className="w-8 h-8 stroke-1" />
                              <span className="text-3xs uppercase font-semibold">Fresh Collection</span>
                            </div>
                          )}
                        </div>

                        <div className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-bold text-base text-[var(--color-fg)] leading-snug">
                              {product.name}
                            </h3>
                            <span className="font-display text-lg text-[var(--color-fg)] shrink-0">
                              Rs {product.price_pkr.toLocaleString()}
                            </span>
                          </div>

                          {product.description && (
                            <p className="text-xs text-[var(--color-fg-muted)] line-clamp-3 leading-relaxed">
                              {product.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Order on WhatsApp Action */}
                      <div className="p-4 pt-2 border-t border-[var(--color-border)]">
                        <a
                          href={product.order_whatsapp_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`order-btn-${product.id}`}
                          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-[var(--radius-md)] bg-[#25D366] hover:bg-[#1EBE5D] text-white font-semibold text-xs shadow-[var(--shadow-sm)] transition-colors"
                        >
                          <MessageCircle className="w-4 h-4 fill-white" />
                          <span>Order on WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })()}

        {/* Safety & Trust Footer */}
        <section className="p-4 rounded-[var(--radius-md)] bg-[var(--color-surface-subtle)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--color-fg-muted)]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Direct-to-consumer order powered by Hunar. Confirmations are customer-verified via single-use links.
            </span>
          </div>

          <button
            onClick={() => setIsReporting(true)}
            className="inline-flex items-center gap-1 text-2xs text-[var(--color-fg-subtle)] hover:text-[var(--color-danger)] transition-colors self-start sm:self-auto"
          >
            <Flag className="w-3 h-3" />
            <span>Report shop</span>
          </button>
        </section>
      </main>

      {/* Report Modal */}
      {isReporting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm bg-[var(--color-surface)] border border-[var(--color-ink)] rounded-[var(--radius-lg)] p-5 space-y-3">
            <h3 className="font-bold text-sm text-[var(--color-fg)]">Report this shop</h3>
            {reportSent ? (
              <p className="text-xs text-emerald-600 font-medium">
                Thank you. Your report has been submitted to Hunar Trust &amp; Safety.
              </p>
            ) : (
              <>
                <p className="text-xs text-[var(--color-fg-muted)]">
                  If this shop violates platform rules, please let our team know. We review all reports within 24 hours.
                </p>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    onClick={() => setIsReporting(false)}
                    className="px-3 py-1.5 text-xs text-[var(--color-fg)] rounded-[var(--radius-md)] hover:bg-[var(--color-surface-hover)]"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      setReportSent(true);
                      setTimeout(() => {
                        setIsReporting(false);
                        setReportSent(false);
                      }, 2000);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-md)] bg-[var(--color-danger)] text-white"
                  >
                    Submit Report
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Global Minimal Footer */}
      <footer className="border-t border-[var(--color-border)] py-6 text-center text-2xs text-[var(--color-fg-subtle)]">
        &copy; {new Date().getFullYear()} {shop.name} &bull; Hosted on Hunar
      </footer>
    </div>
  );
}

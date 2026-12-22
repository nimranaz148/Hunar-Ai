import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import PublicShopPage from "@/app/s/[slug]/page";
import CustomerConfirmPage from "@/app/c/[token]/page";
import OrdersLogPage from "@/app/(dashboard)/orders/page";
import {
  ShopService,
  ShopSettingsService,
  OrdersService,
  BusinessService,
  ProductsService,
  AuthService,
} from "@/lib/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/orders",
  useRouter: () => ({
    push: mockPush,
  }),
  useSearchParams: () => ({
    get: () => null,
  }),
  useParams: () => ({}),
}));

describe("Phase V7 Frontend Tests (Tasks 103-107)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(AuthService, "getMeApiV1AuthMeGet").mockResolvedValue({
      id: "user-entrepreneur-1",
      role: "entrepreneur",
      email: "fatima@hunar.pk",
    } as never);
  });

  describe("Task 103: Public Shop Page (/s/[slug])", () => {
    it("renders shop details, products, and WhatsApp direct order links", async () => {
      vi.spyOn(ShopService, "getPublicShopApiV1ShopSlugGet").mockResolvedValue({
        id: "biz-123",
        name: "Fatima's Treats",
        slug: "fatimas-treats",
        niche: "food",
        city: "Karachi",
        tagline: "Fresh artisanal brownies and cupcakes",
        target_customer: "Families & celebrations",
        whatsapp_phone: null, // Masked
        whatsapp_link: "https://wa.me/923001234567?text=Assalam-o-Alaikum",
        show_whatsapp_phone: false,
        shop_opt_in_search: false,
        products: [
          {
            id: "prod-1",
            name: "Fudge Brownies Box",
            description: "Box of 6 rich fudge brownies",
            price_pkr: 1800,
            image_url: "/uploads/products/brownies.jpg",
            order_whatsapp_url:
              "https://wa.me/923001234567?text=Assalam-o-Alaikum!%20I%20would%20like%20to%20order%20Fudge%20Brownies%20Box",
          },
        ],
      });

      render(<PublicShopPage params={Promise.resolve({ slug: "fatimas-treats" })} />);

      await waitFor(() => {
        expect(screen.getByTestId("shop-hero")).toBeInTheDocument();
      });

      expect(screen.getByText("Fatima's Treats")).toBeInTheDocument();
      expect(screen.getByText(/Fresh artisanal brownies and cupcakes/)).toBeInTheDocument();
      expect(screen.getByText("Karachi, Pakistan")).toBeInTheDocument();
      expect(screen.getByTestId("general-whatsapp-order-btn")).toHaveAttribute(
        "href",
        "https://wa.me/923001234567?text=Assalam-o-Alaikum"
      );

      // Product Card
      expect(screen.getByTestId("product-card-prod-1")).toBeInTheDocument();
      expect(screen.getByText("Fudge Brownies Box")).toBeInTheDocument();
      expect(screen.getByText("Rs 1,800")).toBeInTheDocument();
      expect(screen.getByTestId("order-btn-prod-1")).toHaveAttribute(
        "href",
        "https://wa.me/923001234567?text=Assalam-o-Alaikum!%20I%20would%20like%20to%20order%20Fudge%20Brownies%20Box"
      );
    });
  });

  describe("Task 106: Customer Confirmation Page (/c/[token])", () => {
    it("allows customer to confirm receipt with rating and feedback without login", async () => {
      const confirmSpy = vi
        .spyOn(ShopService, "confirmOrderByCustomerApiV1ShopConfirmTokenPost")
        .mockResolvedValue({
          order_id: "order-99",
          status: "delivered",
          source: "customer_confirmed",
          confirmed_at: new Date().toISOString(),
          business_name: "Fatima's Treats",
          message: "Thank you for confirming receipt!",
        });

      render(<CustomerConfirmPage params={Promise.resolve({ token: "token-abc-123" })} />);

      expect(screen.getByText("Confirm Your Order Receipt")).toBeInTheDocument();

      const submitBtn = screen.getByTestId("confirm-receipt-btn");
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(confirmSpy).toHaveBeenCalledWith({
          token: "token-abc-123",
          requestBody: {
            rating: 5,
            feedback_text: undefined,
          },
        });
        expect(screen.getByTestId("customer-confirmed-success")).toBeInTheDocument();
      });

      expect(screen.getByText("Shukriya! Confirmation Recorded")).toBeInTheDocument();
      expect(screen.getByText(/Fatima's Treats/)).toBeInTheDocument();
    });

    it("displays error message when confirmation token is expired or already used", async () => {
      vi.spyOn(ShopService, "confirmOrderByCustomerApiV1ShopConfirmTokenPost").mockRejectedValue({
        status: 410,
        body: { detail: "This confirmation link has expired after 14 days." },
      });

      render(<CustomerConfirmPage params={Promise.resolve({ token: "expired-token" })} />);

      const submitBtn = screen.getByTestId("confirm-receipt-btn");
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByTestId("confirm-error-message")).toBeInTheDocument();
      });

      expect(
        screen.getByText("This confirmation link has expired after 14 days.")
      ).toBeInTheDocument();
    });
  });

  describe("Task 105 & 107: Orders Log Page (/orders)", () => {
    it("renders order list, separates customer confirmed from self-logged, and logs a new order", async () => {
      vi.spyOn(OrdersService, "listMyOrdersApiV1OrdersGet").mockResolvedValue([
        {
          id: "order-1",
          business_id: "biz-1",
          product_name: "Fudge Brownies Box",
          quantity: 2,
          amount_pkr: 3600,
          status: "delivered",
          source: "customer_confirmed",
          customer_name: "Sara",
          customer_phone: "03211122334",
          confirm_token: null,
          confirmation_url: null,
          created_at: new Date().toISOString(),
          rating: 5,
        },
        {
          id: "order-2",
          business_id: "biz-1",
          product_name: "Custom Cupcakes Box",
          quantity: 1,
          amount_pkr: 1500,
          status: "delivered",
          source: "self",
          customer_name: "Ali",
          customer_phone: "03009988776",
          confirm_token: "tok-share-123",
          confirmation_url: "/c/tok-share-123",
          created_at: new Date().toISOString(),
        },
      ]);

      vi.spyOn(OrdersService, "getMyOrderMetricsApiV1OrdersMetricsGet").mockResolvedValue({
        total_orders_count: 2,
        confirmed_orders_count: 1,
        self_logged_orders_count: 1,
        total_revenue_pkr: 5100,
        confirmed_revenue_pkr: 3600,
        self_logged_revenue_pkr: 1500,
      });

      vi.spyOn(ShopSettingsService, "getMyShopSettingsApiV1ShopSettingsMeGet").mockResolvedValue({
        business_id: "biz-1",
        name: "Fatima's Treats",
        slug: "fatimas-treats",
        show_whatsapp_phone: false,
        shop_opt_in_search: false,
        public_url: "/s/fatimas-treats",
      });

      vi.spyOn(BusinessService, "getCurrentUserBusinessApiV1BusinessesGet").mockResolvedValue({
        id: "biz-1",
        name: "Fatima's Treats",
        city: "Karachi",
        niche: "food",
        budget_pkr: 20000,
        hours_per_week: 15,
        languages: ["Urdu"],
        platforms: ["Instagram"],
      } as never);

      vi.spyOn(ProductsService, "listProductsApiV1BusinessesBusinessIdProductsGet").mockResolvedValue([
        {
          id: "p-1",
          business_id: "biz-1",
          name: "Fudge Brownies Box",
          price_pkr: 1800,
          cost_inputs: [],
          created_at: new Date().toISOString(),
        },
      ]);

      const createOrderSpy = vi.spyOn(OrdersService, "recordNewOrderApiV1OrdersPost").mockResolvedValue({
        id: "order-new",
        business_id: "biz-1",
        quantity: 1,
        amount_pkr: 1800,
        status: "confirmed",
        source: "self",
        created_at: new Date().toISOString(),
      });

      render(<OrdersLogPage />);

      await waitFor(() => {
        expect(screen.getByText("Orders & WhatsApp Sales")).toBeInTheDocument();
      });

      // Verified Revenue Card (Task 107)
      expect(screen.getAllByText("Rs 3,600").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("Rs 5,100")).toBeInTheDocument();

      // Order items & badges
      expect(screen.getByTestId("order-row-order-1")).toBeInTheDocument();
      expect(screen.getByTestId("badge-customer-confirmed")).toBeInTheDocument();
      expect(screen.getByTestId("order-row-order-2")).toBeInTheDocument();
      expect(screen.getByTestId("badge-self-logged")).toBeInTheDocument();

      // Delivered order with confirm token has Copy Link
      expect(screen.getByText("Copy Link")).toBeInTheDocument();

      // Open Log Order modal
      const logBtn = screen.getByTestId("log-order-btn");
      fireEvent.click(logBtn);

      await waitFor(() => {
        expect(screen.getByTestId("log-order-modal")).toBeInTheDocument();
      });

      const selectProd = screen.getByLabelText(/Product/i);
      fireEvent.change(selectProd, { target: { value: "p-1" } });

      const saveBtn = screen.getByRole("button", { name: /Save Order/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(createOrderSpy).toHaveBeenCalledWith({
          requestBody: {
            product_id: "p-1",
            quantity: 1,
            amount_pkr: 1800,
            customer_name: undefined,
            customer_phone: undefined,
            status: "confirmed",
          },
        });
      });
    });
  });
});

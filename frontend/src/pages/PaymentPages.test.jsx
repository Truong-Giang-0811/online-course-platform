import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import PaymentHistoryPage from "./PaymentHistoryPage";
import PaymentResultPage from "./PaymentResultPage";
import api from "../api/client";

const orderId = "507f1f77bcf86cd799439011";
const paymentId = "507f1f77bcf86cd799439012";
const order = { _id: orderId, totalAmount: 200000, status: "pending" };

const open = (path) => render(<MemoryRouter initialEntries={[path]}><Routes>
  <Route path="/payment/:result" element={<PaymentResultPage />} />
  <Route path="/payments" element={<PaymentHistoryPage />} />
  <Route path="/payments/:id" element={<PaymentHistoryPage />} />
</Routes></MemoryRouter>);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("payment routes", () => {
  it.each(["/payment/result", "/payment/success", "/payment/cancel"])("loads the server-confirmed result at %s", async (path) => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: { success: true, data: {
      order: { ...order, status: "paid" }, payment: { status: "paid", orderCode: 12345 },
    } } });
    open(`${path}?orderId=${orderId}`);
    expect(await screen.findByRole("heading", { name: "Thanh toán thành công" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Vào khóa học của tôi" })).toHaveAttribute("href", "/my-learning");
    expect(get).toHaveBeenCalledWith(`/payments/orders/${orderId}/status`);
  });

  it("does not accept a success flag from the redirect as proof of payment", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: { data: { order, payment: { status: "expired" } } } });
    open(`/payment/success?orderId=${orderId}&status=PAID&code=00`);
    expect(await screen.findByRole("heading", { name: "Liên kết thanh toán đã hết hạn" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Vào khóa học của tôi" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Quay lại thanh toán" })).toHaveAttribute("href", `/orders/${orderId}`);
  });

  it("allows a cancelled return to be checked again", async () => {
    const get = vi.spyOn(api, "get")
      .mockResolvedValueOnce({ data: { data: { order, payment: { status: "pending" } } } })
      .mockResolvedValueOnce({ data: { data: { order: { ...order, status: "paid" }, payment: { status: "paid" } } } });
    open(`/payment/cancel?orderId=${orderId}`);
    fireEvent.click(await screen.findByRole("button", { name: "Kiểm tra lại trạng thái" }));
    expect(await screen.findByRole("heading", { name: "Thanh toán thành công" })).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("lists the user's history and opens transaction details", async () => {
    const payment = { _id: paymentId, order, orderCode: 12345, amount: 200000, status: "expired" };
    const get = vi.spyOn(api, "get").mockImplementation(async (url) => ({ data: url === "/payments/me"
      ? { data: [payment], pagination: { page: 1, totalPages: 1, total: 1 } }
      : { data: payment },
    }));
    open("/payments");
    const detail = await screen.findByRole("link", { name: "Chi tiết →" });
    expect(screen.getByRole("cell", { name: "Hết hạn" })).toBeInTheDocument();
    fireEvent.click(detail);
    expect(await screen.findByText("Mã đơn PayOS")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith(`/payments/me/${paymentId}`);
  });
});

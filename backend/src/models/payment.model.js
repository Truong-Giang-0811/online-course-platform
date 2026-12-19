import mongoose from "mongoose";

const { Schema } = mongoose;

const paymentSchema = new Schema(
  {
    // Một Order có thể có nhiều Payment để lưu các lần thử thanh toán.
    // Mỗi Payment chỉ thuộc về đúng một Order.
    order: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ["payos", "mock", "vnpay", "momo", "stripe", "paypal"],
      default: "payos",
      required: true,
      index: true,
    },

    // Mã số đơn hàng gửi sang PayOS (phải duy nhất trong hệ thống).
    orderCode: { type: Number, min: 1, default: null },
    // ID payment link do PayOS trả về.
    paymentLinkId: { type: String, trim: true, default: "" },
    // URL checkout trả về từ PayOS; chỉ backend tạo và lưu.
    checkoutUrl: { type: String, trim: true, default: "" },
    expiresAt: { type: Date, default: null },
    providerResolvedAt: { type: Date, default: null },

    // Mã giao dịch từ nhà cung cấp. Giữ providerTransactionId để tương thích
    // với thiết kế provider-agnostic hiện tại; transactionReference lưu mã
    // tham chiếu giao dịch PayOS/ngân hàng nếu được cung cấp.
    providerTransactionId: { type: String, trim: true, default: "" },
    transactionReference: { type: String, trim: true, default: "" },

    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, trim: true, uppercase: true, default: "VND" },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled", "expired"],
      default: "pending",
      index: true,
    },
    paidAt: { type: Date, default: null },
    failureReason: { type: String, trim: true, maxlength: 2000, default: "" },
    rawResponse: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true, versionKey: false }
);

// Không tạo unique index cho giá trị rỗng/null; chỉ áp dụng khi đã có mã.
paymentSchema.index(
  { provider: 1, providerTransactionId: 1 },
  {
    unique: true,
    partialFilterExpression: { providerTransactionId: { $type: "string", $gt: "" } },
  }
);
paymentSchema.index(
  { provider: 1, orderCode: 1 },
  {
    unique: true,
    partialFilterExpression: { orderCode: { $type: "number" } },
  }
);
paymentSchema.index(
  { provider: 1, paymentLinkId: 1 },
  {
    unique: true,
    partialFilterExpression: { paymentLinkId: { $type: "string", $gt: "" } },
  }
);
paymentSchema.index({ order: 1, createdAt: -1 });
paymentSchema.index({ user: 1, createdAt: -1 });

const Payment =
  mongoose.models.Payment || mongoose.model("Payment", paymentSchema);

export default Payment;

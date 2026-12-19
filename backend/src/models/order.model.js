import mongoose from "mongoose";

const { Schema } = mongoose;

const orderItemSchema = new Schema(
  {
    course: {
      type: Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    // Snapshot giá tại thời điểm tạo đơn.
    courseTitle: { type: String, required: true, trim: true, maxlength: 180 },
    price: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const orderSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: "Đơn hàng phải có ít nhất một khóa học.",
      },
    },
    totalAmount: { type: Number, required: true, min: 0 },
    currency: { type: String, trim: true, uppercase: true, default: "VND" },
    status: {
      type: String,
      enum: ["pending", "paid", "cancelled"],
      default: "pending",
      index: true,
    },
    paidAt: { type: Date, default: null },
    enrollmentsGrantedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    paymentOperationToken: { type: String, default: null, select: false },
    paymentOperationUntil: { type: Date, default: null, select: false },
    // Khóa chống tạo trùng đơn khi client retry cùng một yêu cầu checkout.
    idempotencyKey: { type: String, trim: true, maxlength: 120 },
  },
  { timestamps: true, versionKey: false }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

// Virtual one-to-many: Order không lưu mảng payment; Payment giữ order ObjectId.
orderSchema.virtual("payments", {
  ref: "Payment",
  localField: "_id",
  foreignField: "order",
});

const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);

export default Order;

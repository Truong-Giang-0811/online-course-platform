import mongoose from "mongoose";

const { Schema } = mongoose;

const attachmentSchema = new Schema(
  {
    url: { type: String, trim: true, default: "" },
    publicId: { type: String, trim: true, default: "" },
    name: { type: String, trim: true, maxlength: 255, required: true },
    mimeType: { type: String, trim: true, maxlength: 120, required: true },
    sizeBytes: { type: Number, min: 0, default: 0 },
    resourceType: { type: String, enum: ["image", "raw"], default: "raw" },
    type: { type: String, enum: ["image", "file"], default: "file" },
  }
);

const readReceiptSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    readAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const messageSchema = new Schema(
  {
    conversation: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, trim: true, maxlength: 5000, default: "" },
    attachments: {
      type: [attachmentSchema],
      default: [],
      validate: {
        validator: (items) => items.length <= 5,
        message: "Chỉ được gửi tối đa 5 file mỗi tin nhắn.",
      },
    },
    messageType: {
      type: String,
      enum: ["text", "image", "file", "mixed", "system"],
      default: "text",
    },
    readBy: { type: [readReceiptSchema], default: [] },
    deletedAt: { type: Date, default: null },
    pendingFileDeletes: { type: [String], default: [], select: false },
  },
  { timestamps: true, versionKey: false }
);

messageSchema.index({ conversation: 1, createdAt: -1 });

const Message = mongoose.models.Message || mongoose.model("Message", messageSchema);

export default Message;
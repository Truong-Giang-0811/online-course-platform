import mongoose from "mongoose";

const { Schema } = mongoose;

export const resourceReviewStatuses = ["pass", "flagged", "needs_review"];

export const resourceContentReviewSchema = new Schema({
  status: { type: String, enum: resourceReviewStatuses, required: true },
  reason: { type: String, trim: true, maxlength: 500, required: true },
}, { _id: false });

const resourceUploadSchema = new Schema({
  url: { type: String, required: true, unique: true },
  contentReview: { type: resourceContentReviewSchema, required: true },
});

export default mongoose.models.ResourceUpload || mongoose.model("ResourceUpload", resourceUploadSchema);

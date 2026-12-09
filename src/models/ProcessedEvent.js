import mongoose from 'mongoose';

const processedEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
    },
    consumerGroup: {
      type: String,
      required: true,
    },
    processedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

processedEventSchema.index({ eventId: 1, consumerGroup: 1 }, { unique: true });

export const ProcessedEvent = mongoose.model('ProcessedEvent', processedEventSchema);

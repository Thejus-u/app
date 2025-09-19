import mongoose, { Document, Schema } from 'mongoose';

export interface IUserLocation extends Document {
  userId: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number;
  altitude?: number;
  deviceInfo?: any;
  timestamp: Date;
}

const UserLocationSchema = new Schema<IUserLocation>({
  userId: {
    type: String,
    required: true,
    index: true
  },
  latitude: {
    type: Number,
    required: true
  },
  longitude: {
    type: Number,
    required: true
  },
  accuracy: {
    type: Number
  },
  speed: {
    type: Number
  },
  altitude: {
    type: Number
  },
  deviceInfo: {
    type: Schema.Types.Mixed
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Create compound index for efficient queries
UserLocationSchema.index({ userId: 1, timestamp: -1 });

export const UserLocation = mongoose.model<IUserLocation>('UserLocation', UserLocationSchema);
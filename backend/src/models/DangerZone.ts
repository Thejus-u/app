import mongoose from 'mongoose';

export interface IDangerZone extends mongoose.Document {
  name: string;
  description?: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  danger_level: string;
  category?: string;
  is_active: boolean;
  createdAt: Date;
}

const dangerZoneSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String },
  latitude: { type: Number, required: true },
  longitude: { type: Number, required: true },
  radius_meters: { type: Number, required: true },
  danger_level: { type: String, required: true },
  category: { type: String },
  is_active: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now }
});

export const DangerZone = mongoose.model<IDangerZone>('DangerZone', dangerZoneSchema);

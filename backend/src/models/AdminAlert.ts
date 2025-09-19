import mongoose from 'mongoose';

export interface IAdminAlert extends mongoose.Document {
  alertId: string;
  type: string;
  message: string;
  severity: string;
  userId: string;
  zoneName?: string;
  location?: { latitude: number; longitude: number };
  status: 'active' | 'acknowledged' | 'resolved';
  createdAt: Date;
}

const adminAlertSchema = new mongoose.Schema({
  alertId: { type: String, required: true, unique: true },
  type: { type: String, required: true },
  message: { type: String, required: true },
  severity: { type: String, required: true },
  userId: { type: String, required: true },
  zoneName: { type: String },
  location: {
    latitude: { type: Number },
    longitude: { type: Number }
  },
  status: { type: String, enum: ['active', 'acknowledged', 'resolved'], default: 'active' },
  createdAt: { type: Date, default: Date.now }
});

export const AdminAlert = mongoose.model<IAdminAlert>('AdminAlert', adminAlertSchema);

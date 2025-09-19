import express from 'express';
import jwt from 'jsonwebtoken';
import { AdminAlert } from '../models/AdminAlert';
import { DangerZone } from '../models/DangerZone';
import { User } from '../models/User';

// Extend Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: any;
    }
  }
}

const router = express.Router();

// Middleware to verify admin access
const verifyAdmin = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    if (!token) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret') as any;
    const user = await User.findById(decoded.userId);

    if (!user || user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required' });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

// Get admin statistics
router.get('/stats', verifyAdmin, async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ lastLogin: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } });
    const adminUsers = await User.countDocuments({ role: 'admin' });

    // Mock data for now - in a real app, these would come from actual collections
    const stats = {
      totalUsers,
      activeUsers,
      adminUsers,
      totalAlerts: 0, // Would come from alerts collection
      alertsToday: 0, // Would be calculated from today's alerts
      activeZones: 0, // Would come from danger zones collection
      systemHealth: 'good'
    };

    res.json(stats);
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get all users
router.get('/users', verifyAdmin, async (req, res) => {
  try {
    const users = await User.find({}, '-password').sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update user details
router.put('/users/:userId', verifyAdmin, async (req, res) => {
  try {
    const { userId } = req.params;
    const { isActive, locationTracking, alertCount } = req.body;

    const updateData: any = {};
    if (isActive !== undefined) updateData.isActive = isActive;
    if (locationTracking !== undefined) updateData.locationTracking = locationTracking;
    if (alertCount !== undefined) updateData.alertCount = alertCount;

    const user = await User.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, select: '-password' }
    );

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json(user);
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Delete user
router.delete('/users/:userId', verifyAdmin, async (req, res) => {
  try {
    const { userId } = req.params;

    // Prevent admin from deleting themselves
    if (req.user._id.toString() === userId) {
      return res.status(400).json({ message: 'Cannot delete your own account' });
    }

    const user = await User.findByIdAndDelete(userId);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Get system alerts (mock data for now)
router.get('/alerts', verifyAdmin, async (req, res) => {
  try {
    // Fetch real alerts from MongoDB
    const alerts = await AdminAlert.find({}).sort({ createdAt: -1 }).lean();
    res.json(alerts.map(a => ({
      alertId: a.alertId,
      type: a.type,
      message: a.message,
      severity: a.severity,
      timestamp: a.createdAt,
      userId: a.userId,
      zoneName: a.zoneName,
      location: a.location,
      status: a.status
    })));
  } catch (error) {
    console.error('Error fetching alerts:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// Danger zone management (admin-only)
router.get('/danger-zones', verifyAdmin, async (req, res) => {
  try {
    const zones = await DangerZone.find({}).sort({ createdAt: -1 }).lean();
    res.json(zones);
  } catch (err) {
    console.error('Error fetching danger zones:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// DB status for debugging
router.get('/db-status', verifyAdmin, async (req, res) => {
  try {
    // Defer requires
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mongoose = require('mongoose');
    const AdminAlert = require('../models/AdminAlert').AdminAlert;
    const DangerZone = require('../models/DangerZone').DangerZone;

    const state = mongoose.connection.readyState; // 0 disconnected, 1 connected
    const alertCount = await AdminAlert.countDocuments().catch(() => -1);
    const zoneCount = await DangerZone.countDocuments().catch(() => -1);

    res.json({ state, alertCount, zoneCount });
  } catch (err) {
    console.error('Error fetching db status:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/danger-zones', verifyAdmin, async (req, res) => {
  try {
    const { name, description, latitude, longitude, radius_meters, danger_level, category } = req.body;
    const zone = await DangerZone.create({ name, description, latitude, longitude, radius_meters, danger_level, category, is_active: true });
    res.status(201).json(zone);
  } catch (err) {
    console.error('Error creating danger zone:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/danger-zones/:id', verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const update = req.body;
    const zone = await DangerZone.findByIdAndUpdate(id, update, { new: true }).lean();
    if (!zone) return res.status(404).json({ message: 'Zone not found' });
    res.json(zone);
  } catch (err) {
    console.error('Error updating danger zone:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.delete('/danger-zones/:id', verifyAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    await DangerZone.findByIdAndDelete(id);
    res.json({ message: 'Deleted' });
  } catch (err) {
    console.error('Error deleting zone:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// Update alert status
router.put('/alerts/:alertId', verifyAdmin, async (req, res) => {
  try {
    const { alertId } = req.params;
    const { status } = req.body;
    const updated = await AdminAlert.findOneAndUpdate({ alertId }, { status }, { new: true }).lean();
    if (!updated) {
      return res.status(404).json({ message: 'Alert not found' });
    }
    res.json({
      alertId: updated.alertId,
      status: updated.status,
      updatedAt: updated.createdAt
    });
  } catch (error) {
    console.error('Error updating alert:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;
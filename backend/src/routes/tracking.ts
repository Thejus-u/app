import express from 'express';
import { TrackingService } from '../services/trackingService';

const router = express.Router();

// Get all danger zones
router.get('/danger-zones', async (req, res) => {
  try {
    const dangerZones = await TrackingService.getDangerZones();
    res.json(dangerZones);
  } catch (error) {
    console.error('Error fetching danger zones:', error);
    res.status(500).json({ message: 'Failed to fetch danger zones' });
  }
});

// Get nearby danger zones
router.get('/danger-zones/nearby', async (req, res) => {
  try {
    const { latitude, longitude, radius } = req.query;

    if (!latitude || !longitude) {
      return res.status(400).json({
        message: 'Latitude and longitude are required'
      });
    }

    const lat = parseFloat(latitude as string);
    const lon = parseFloat(longitude as string);
    const radiusKm = radius ? parseFloat(radius as string) : 5;

    const dangerZones = await TrackingService.getNearbyDangerZones(lat, lon, radiusKm);
    res.json(dangerZones);
  } catch (error) {
    console.error('Error fetching nearby danger zones:', error);
    res.status(500).json({ message: 'Failed to fetch nearby danger zones' });
  }
});

// Save user location
router.post('/location', async (req, res) => {
  try {
    const locationData = req.body;

    // Handle both user_id (legacy) and userId (new) formats
    const userId = locationData.userId || locationData.user_id;
    const deviceInfo = locationData.deviceInfo || locationData.device_info;

    if (!userId || !locationData.latitude || !locationData.longitude) {
      return res.status(400).json({
        message: 'userId/user_id, latitude, and longitude are required'
      });
    }

    // Normalize the data to match our interface
    const normalizedLocation = {
      userId: userId,
      latitude: locationData.latitude,
      longitude: locationData.longitude,
      accuracy: locationData.accuracy,
      speed: locationData.speed,
      altitude: locationData.altitude,
      deviceInfo: deviceInfo
    };

    await TrackingService.saveUserLocation(normalizedLocation);
    res.status(201).json({ message: 'Location saved successfully' });
  } catch (error) {
    console.error('Error saving location:', error);
    res.status(500).json({ message: 'Failed to save location' });
  }
});

// Check geofence alerts for user location
router.post('/check-alerts', async (req, res) => {
  try {
    const { user_id, latitude, longitude } = req.body;

    if (!user_id || !latitude || !longitude) {
      return res.status(400).json({
        message: 'user_id, latitude, and longitude are required'
      });
    }

    const alerts = await TrackingService.checkGeofenceAlerts(
      user_id,
      parseFloat(latitude),
      parseFloat(longitude)
    );

    res.json({ alerts });
  } catch (error) {
    console.error('Error checking alerts:', error);
    res.status(500).json({ message: 'Failed to check alerts' });
  }
});

// Get user's geofence alerts
router.get('/alerts/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { limit } = req.query;

    const alerts = await TrackingService.getUserAlerts(
      userId,
      limit ? parseInt(limit as string) : 50
    );

    res.json(alerts);
  } catch (error) {
    console.error('Error fetching user alerts:', error);
    res.status(500).json({ message: 'Failed to fetch user alerts' });
  }
});

// Mark alert as read
router.put('/alerts/:alertId/read', async (req, res) => {
  try {
    const { alertId } = req.params;
    await TrackingService.markAlertAsRead(parseInt(alertId));
    res.json({ message: 'Alert marked as read' });
  } catch (error) {
    console.error('Error marking alert as read:', error);
    res.status(500).json({ message: 'Failed to mark alert as read' });
  }
});

// Get user location history
router.get('/location-history/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const { limit } = req.query;

    const locations = await TrackingService.getUserLocationHistory(
      userId,
      limit ? parseInt(limit as string) : 100
    );

    res.json(locations);
  } catch (error) {
    console.error('Error fetching location history:', error);
    res.status(500).json({ message: 'Failed to fetch location history' });
  }
});

export default router;
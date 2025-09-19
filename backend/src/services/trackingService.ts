import { query } from '../config/database';
import { AdminAlert } from '../models/AdminAlert';
import realtime from './realtime';

export interface DangerZone {
  id: number;
  name: string;
  description: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  danger_level: string;
  category: string;
  is_active: boolean;
}

export interface UserLocation {
  userId: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number;
  altitude?: number;
  deviceInfo?: any;
}

export interface GeofenceAlert {
  user_id: string;
  danger_zone_id: number;
  alert_type: 'enter' | 'exit' | 'nearby';
  latitude: number;
  longitude: number;
  message: string;
  severity: string;
}

export class TrackingService {
  // Get all active danger zones
  static async getDangerZones(): Promise<DangerZone[]> {
    try {
      // Try to load zones from MongoDB DangerZone collection
      // Defer require to avoid top-level circulars if mongoose not connected yet
      try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const { DangerZone } = require('../models/DangerZone');
        const zones = await DangerZone.find({ is_active: true }).lean();
        if (zones && zones.length) {
          // Map to DangerZone interface expected by service
          return zones.map((z: any, idx: number) => ({
            id: z._id || idx + 1,
            name: z.name,
            description: z.description,
            latitude: z.latitude,
            longitude: z.longitude,
            radius_meters: z.radius_meters,
            danger_level: z.danger_level,
            category: z.category || 'unknown',
            is_active: !!z.is_active
          }));
        }
      } catch (mongoErr) {
        // ignore and fall back to mock set below
      }

      // Fallback mock data
      return [
        {
          id: 1,
          name: 'High Crime Area',
          description: 'Reported high crime area near downtown',
          latitude: 11.2753,
          longitude: 77.6084,
          radius_meters: 500,
          danger_level: 'high',
          category: 'crime',
          is_active: true,
        },
        {
          id: 2,
          name: 'Construction Zone',
          description: 'Active construction site with heavy machinery',
          latitude: 11.2763,
          longitude: 77.6094,
          radius_meters: 300,
          danger_level: 'medium',
          category: 'construction',
          is_active: true,
        },
        {
          id: 3,
          name: 'Flood Prone Area',
          description: 'Area prone to flooding during heavy rain',
          latitude: 11.2743,
          longitude: 77.6074,
          radius_meters: 1000,
          danger_level: 'medium',
          category: 'natural',
          is_active: true,
        }
      ];
    } catch (error) {
      console.error('Error fetching danger zones:', error);
      return [];
    }
  }

  // Get danger zones near a specific location
  static async getNearbyDangerZones(
    latitude: number,
    longitude: number,
    radiusKm: number = 5
  ): Promise<DangerZone[]> {
    try {
      // Return mock data for now
      const allZones = await this.getDangerZones();
      return allZones.filter(zone => {
        const distance = this.calculateDistance(latitude, longitude, zone.latitude, zone.longitude);
        return distance <= radiusKm;
      });
    } catch (error) {
      console.error('Error fetching nearby danger zones:', error);
      return [];
    }
  }

  // Calculate distance between two points using Haversine formula
  private static calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radius of the Earth in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    const distance = R * c; // Distance in km
    return distance;
  }

  // Save user location
  static async saveUserLocation(location: UserLocation): Promise<void> {
    try {
      await query(
        `INSERT INTO user_locations
         (user_id, latitude, longitude, accuracy, speed, altitude, device_info)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          location.userId,
          location.latitude,
          location.longitude,
          location.accuracy,
          location.speed,
          location.altitude,
          JSON.stringify(location.deviceInfo || {})
        ]
      );
      console.log('✅ Location saved to PostgreSQL for user:', location.userId);
    } catch (error) {
      console.error('Error saving user location to PostgreSQL:', error);
      console.log('Falling back to MongoDB storage...');

      // Fallback to MongoDB
      try {
        const { UserLocation: UserLocationModel } = require('../models/UserLocation');
        await UserLocationModel.create({
          userId: location.userId,
          latitude: location.latitude,
          longitude: location.longitude,
          accuracy: location.accuracy,
          speed: location.speed,
          altitude: location.altitude,
          deviceInfo: location.deviceInfo || {}
        });
        console.log('✅ Location saved to MongoDB for user:', location.userId);
      } catch (mongoError) {
        console.error('Error saving user location to MongoDB:', mongoError);
        console.log('Location tracking disabled - both databases unavailable');
      }
    }
  }

  // Check if user is in any danger zone and create alerts
  static async checkGeofenceAlerts(
    userId: string,
    latitude: number,
    longitude: number
  ): Promise<GeofenceAlert[]> {
    try {
      // Try Postgres spatial function first
      let result: any = null;
      try {
        result = await query(
          'SELECT * FROM check_geofence_alert($1, $2, NULL)',
          [latitude, longitude]
        );
      } catch (pgErr) {
        // If Postgres not available, fall back to JS check using mock zones
        console.warn('Postgres geofence function unavailable, falling back to JS check:', pgErr && (pgErr as Error).message);
      }

      const alerts: GeofenceAlert[] = [];

      const zonesToInspect = result && result.rows ? result.rows : await this.getDangerZones();

      for (const zone of zonesToInspect) {
        // zone may be either Postgres row (with is_in_zone/distance_meters) or mock DangerZone
        const isInZone = zone.is_in_zone !== undefined ? zone.is_in_zone : (this.calculateDistance(latitude, longitude, zone.latitude, zone.longitude) * 1000 <= zone.radius_meters);
        const distanceMeters = zone.distance_meters !== undefined ? zone.distance_meters : Math.round(this.calculateDistance(latitude, longitude, zone.latitude, zone.longitude) * 1000);

        if (isInZone) {
          // User is inside danger zone
          const alert: GeofenceAlert = {
            user_id: userId,
            danger_zone_id: zone.zone_id,
            alert_type: 'enter',
            latitude,
            longitude,
            message: `You have entered a ${zone.danger_level} danger zone: ${zone.zone_name}`,
            severity: zone.danger_level
          };

          // Save alert to database
          await this.saveGeofenceAlert(alert);
          const generatedAlertId = `alert_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
          try {
            const created = await AdminAlert.create({
              alertId: generatedAlertId,
              type: 'geofence',
              message: alert.message,
              severity: alert.severity,
              userId: alert.user_id,
              zoneName: zone.zone_name || zone.name || zone.zone_name,
              location: { latitude, longitude },
              status: 'active'
            });
            console.log('AdminAlert saved to MongoDB:', created && (created as any).alertId);
          } catch (err) {
            console.warn('Failed to save admin alert to MongoDB:', err && (err as Error).message, err);
          }

          // Emit real-time events to the user and admins
          try {
            realtime.emitToUser(userId, 'new_alert', {
              id: generatedAlertId,
              type: 'geofence',
              message: alert.message,
              severity: alert.severity,
              userId: alert.user_id,
              zoneName: zone.zone_name || zone.name,
              location: { latitude, longitude },
              timestamp: new Date().toISOString()
            });
            realtime.emitToAdmins('new_alert', {
              id: generatedAlertId,
              type: 'geofence',
              message: alert.message,
              severity: alert.severity,
              userId: alert.user_id,
              zoneName: zone.zone_name || zone.name,
              location: { latitude, longitude },
              timestamp: new Date().toISOString()
            });
          } catch (emitErr) {
            console.warn('Failed to emit real-time alert:', emitErr && (emitErr as Error).message);
          }

          alerts.push(alert);
        } else if (zone.distance_meters <= 500) {
          // User is within 500 meters of danger zone
          const alert: GeofenceAlert = {
            user_id: userId,
            danger_zone_id: zone.zone_id,
            alert_type: 'nearby',
            latitude,
            longitude,
            message: `Warning: You are ${Math.round(zone.distance_meters)} meters from a ${zone.danger_level} danger zone: ${zone.zone_name}`,
            severity: zone.danger_level
          };
          await this.saveGeofenceAlert(alert);
          const generatedAlertIdNearby = `alert_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
          try {
            const createdNearby = await AdminAlert.create({
              alertId: generatedAlertIdNearby,
              type: 'geofence',
              message: alert.message,
              severity: alert.severity,
              userId: alert.user_id,
              zoneName: zone.zone_name || zone.name,
              location: { latitude, longitude },
              status: 'active'
            });
            console.log('AdminAlert saved to MongoDB:', createdNearby && (createdNearby as any).alertId);
          } catch (err) {
            console.warn('Failed to save admin alert to MongoDB:', err && (err as Error).message, err);
          }

          try {
            realtime.emitToUser(userId, 'new_alert', {
              id: generatedAlertIdNearby,
              type: 'geofence',
              message: alert.message,
              severity: alert.severity,
              userId: alert.user_id,
              zoneName: zone.zone_name || zone.name,
              location: { latitude, longitude },
              timestamp: new Date().toISOString()
            });
            realtime.emitToAdmins('new_alert', {
              id: generatedAlertIdNearby,
              type: 'geofence',
              message: alert.message,
              severity: alert.severity,
              userId: alert.user_id,
              zoneName: zone.zone_name || zone.name,
              location: { latitude, longitude },
              timestamp: new Date().toISOString()
            });
          } catch (emitErr) {
            console.warn('Failed to emit real-time nearby alert:', emitErr && (emitErr as Error).message);
          }

          alerts.push(alert);
        }
      }

      return alerts;
    } catch (error) {
      console.error('Error checking geofence alerts:', error);
      // Return empty array if PostgreSQL is not available
      return [];
    }
  }

  // Save geofence alert
  static async saveGeofenceAlert(alert: GeofenceAlert): Promise<void> {
    try {
      await query(
        `INSERT INTO geofence_alerts
         (user_id, danger_zone_id, alert_type, latitude, longitude, message, severity)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          alert.user_id,
          alert.danger_zone_id,
          alert.alert_type,
          alert.latitude,
          alert.longitude,
          alert.message,
          alert.severity
        ]
      );
    } catch (error) {
      console.error('Error saving geofence alert:', error);
      // Don't throw error if PostgreSQL is not available
      console.log('PostgreSQL not available - geofence alert not saved');
    }
  }

  // Get user's geofence alerts
  static async getUserAlerts(userId: string, limit: number = 50): Promise<any[]> {
    try {
      const result = await query(
        `SELECT ga.*, dz.name as zone_name, dz.danger_level, dz.category
         FROM geofence_alerts ga
         LEFT JOIN danger_zones dz ON ga.danger_zone_id = dz.id
         WHERE ga.user_id = $1
         ORDER BY ga.created_at DESC
         LIMIT $2`,
        [userId, limit]
      );
      return result.rows;
    } catch (error) {
      console.error('Error fetching user alerts:', error);
      // Return empty array if PostgreSQL is not available
      return [];
    }
  }

  // Mark alert as read
  static async markAlertAsRead(alertId: number): Promise<void> {
    try {
      await query(
        'UPDATE geofence_alerts SET is_read = true WHERE id = $1',
        [alertId]
      );
    } catch (error) {
      console.error('Error marking alert as read:', error);
      // Don't throw error if PostgreSQL is not available
      console.log('PostgreSQL not available - alert status not updated');
    }
  }

  // Get user location history
  static async getUserLocationHistory(
    userId: string,
    limit: number = 100
  ): Promise<any[]> {
    try {
      const result = await query(
        `SELECT * FROM user_locations
         WHERE user_id = $1
         ORDER BY timestamp DESC
         LIMIT $2`,
        [userId, limit]
      );
      console.log(`✅ Retrieved ${result.rows.length} locations from PostgreSQL for user:`, userId);
      return result.rows;
    } catch (error) {
      console.error('Error fetching user location history from PostgreSQL:', error);
      console.log('Falling back to MongoDB...');

      // Fallback to MongoDB
      try {
        const { UserLocation } = require('../models/UserLocation');
        const locations = await UserLocation.find({ userId })
          .sort({ timestamp: -1 })
          .limit(limit)
          .lean();

        // Transform MongoDB format to match PostgreSQL format for consistency
        const transformedLocations = locations.map((loc: any) => ({
          id: loc._id,
          user_id: loc.userId,
          latitude: loc.latitude,
          longitude: loc.longitude,
          accuracy: loc.accuracy,
          speed: loc.speed,
          altitude: loc.altitude,
          timestamp: loc.timestamp,
          device_info: loc.deviceInfo
        }));

        console.log(`✅ Retrieved ${transformedLocations.length} locations from MongoDB for user:`, userId);
        return transformedLocations;
      } catch (mongoError) {
        console.error('Error fetching user location history from MongoDB:', mongoError);
        return [];
      }
    }
  }
}
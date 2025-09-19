import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';

export interface DangerZone {
  id?: number;
  name: string;
  description: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
  danger_level: 'low' | 'medium' | 'high' | 'critical';
  category: string;
  is_active: boolean;
}

export interface UserLocation {
  userId: string;
  username: string;
  latitude: number;
  longitude: number;
  timestamp: Date;
  accuracy?: number;
}

export interface GeofenceAlert {
  id: string;
  userId: string;
  username: string;
  zoneId: number;
  zoneName: string;
  dangerLevel: string;
  enteredAt: Date;
  userLocation: {
    latitude: number;
    longitude: number;
  };
  zoneLocation: {
    latitude: number;
    longitude: number;
  };
  distance: number;
  status: 'active' | 'resolved';
}

class GeofencingService {
  private static instance: GeofencingService;
  private zones: DangerZone[] = [];
  private activeAlerts: GeofenceAlert[] = [];
  private locationSubscription: Location.LocationSubscription | null = null;
  private alertCallbacks: ((alert: GeofenceAlert) => void)[] = [];

  private constructor() {}

  static getInstance(): GeofencingService {
    if (!GeofencingService.instance) {
      GeofencingService.instance = new GeofencingService();
    }
    return GeofencingService.instance;
  }

  // Load danger zones from storage
  async loadZones(): Promise<DangerZone[]> {
    try {
      const stored = await AsyncStorage.getItem('admin_danger_zones');
      if (stored) {
        this.zones = JSON.parse(stored);
        return this.zones;
      }
      return [];
    } catch (error) {
      console.error('Error loading zones:', error);
      return [];
    }
  }

  // Calculate distance between two coordinates using Haversine formula
  private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // Earth's radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  // Check if user is inside any danger zone
  private checkGeofence(userLocation: UserLocation): GeofenceAlert[] {
    const alerts: GeofenceAlert[] = [];

    for (const zone of this.zones) {
      if (!zone.is_active) continue;

      const distance = this.calculateDistance(
        userLocation.latitude,
        userLocation.longitude,
        zone.latitude,
        zone.longitude
      );

      // Check if user is within zone radius
      if (distance <= zone.radius_meters) {
        // Check if there's already an active alert for this user in this zone
        const existingAlert = this.activeAlerts.find(
          alert => alert.userId === userLocation.userId &&
                   alert.zoneId === zone.id &&
                   alert.status === 'active'
        );

        if (!existingAlert) {
          const alert: GeofenceAlert = {
            id: `${userLocation.userId}_${zone.id}_${Date.now()}`,
            userId: userLocation.userId,
            username: userLocation.username,
            zoneId: zone.id!,
            zoneName: zone.name,
            dangerLevel: zone.danger_level,
            enteredAt: new Date(),
            userLocation: {
              latitude: userLocation.latitude,
              longitude: userLocation.longitude,
            },
            zoneLocation: {
              latitude: zone.latitude,
              longitude: zone.longitude,
            },
            distance: distance,
            status: 'active',
          };

          this.activeAlerts.push(alert);
          alerts.push(alert);
        }
      } else {
        // User has left the zone, mark alert as resolved
        const existingAlert = this.activeAlerts.find(
          alert => alert.userId === userLocation.userId &&
                   alert.zoneId === zone.id &&
                   alert.status === 'active'
        );

        if (existingAlert) {
          existingAlert.status = 'resolved';
        }
      }
    }

    return alerts;
  }

  // Start location tracking for a user
  async startLocationTracking(userId: string, username: string): Promise<void> {
    try {
      // Request location permissions
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        throw new Error('Location permission denied');
      }

      // Load zones first
      await this.loadZones();

      // Start watching location
      this.locationSubscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 10000, // Update every 10 seconds
          distanceInterval: 10, // Update every 10 meters
        },
        (location) => {
          const userLocation: UserLocation = {
            userId,
            username,
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            timestamp: new Date(),
            accuracy: location.coords.accuracy || undefined,
          };

          // Check for geofence violations
          const alerts = this.checkGeofence(userLocation);

          // Trigger alerts
          alerts.forEach(alert => {
            this.alertCallbacks.forEach(callback => callback(alert));
          });

          // Store user location (for admin tracking)
          this.storeUserLocation(userLocation);
        }
      );
    } catch (error) {
      console.error('Error starting location tracking:', error);
      throw error;
    }
  }

  // Stop location tracking
  stopLocationTracking(): void {
    if (this.locationSubscription) {
      this.locationSubscription.remove();
      this.locationSubscription = null;
    }
  }

  // Register alert callback
  onAlert(callback: (alert: GeofenceAlert) => void): void {
    this.alertCallbacks.push(callback);
  }

  // Remove alert callback
  removeAlertCallback(callback: (alert: GeofenceAlert) => void): void {
    const index = this.alertCallbacks.indexOf(callback);
    if (index > -1) {
      this.alertCallbacks.splice(index, 1);
    }
  }

  // Get active alerts
  getActiveAlerts(): GeofenceAlert[] {
    return this.activeAlerts.filter(alert => alert.status === 'active');
  }

  // Get all alerts
  getAllAlerts(): GeofenceAlert[] {
    return [...this.activeAlerts];
  }

  // Store user location for admin tracking
  private async storeUserLocation(location: UserLocation): Promise<void> {
    try {
      const key = `user_location_${location.userId}`;
      const locations = await AsyncStorage.getItem(key);
      let locationHistory: UserLocation[] = [];

      if (locations) {
        locationHistory = JSON.parse(locations);
        // Keep only last 100 locations to prevent storage bloat
        if (locationHistory.length >= 100) {
          locationHistory = locationHistory.slice(-99);
        }
      }

      locationHistory.push(location);
      await AsyncStorage.setItem(key, JSON.stringify(locationHistory));
    } catch (error) {
      console.error('Error storing user location:', error);
    }
  }

  // Get user location history
  async getUserLocationHistory(userId: string): Promise<UserLocation[]> {
    try {
      const key = `user_location_${userId}`;
      const locations = await AsyncStorage.getItem(key);
      return locations ? JSON.parse(locations) : [];
    } catch (error) {
      console.error('Error getting user location history:', error);
      return [];
    }
  }

  // Clear old alerts (older than specified hours)
  clearOldAlerts(hours: number = 24): void {
    const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000);
    this.activeAlerts = this.activeAlerts.filter(
      alert => alert.enteredAt > cutoffTime
    );
  }

  // Update zones (called when zones are modified in admin panel)
  updateZones(zones: DangerZone[]): void {
    this.zones = zones;
  }
}

export default GeofencingService;
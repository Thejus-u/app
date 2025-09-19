import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { Alert, Vibration } from 'react-native';
import { getApiUrl } from './authService';
import realTimeService from './realTimeService';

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
  distance_meters?: number;
}

export interface GeofenceAlert {
  id: number;
  user_id: string;
  danger_zone_id: number;
  alert_type: string;
  latitude: number;
  longitude: number;
  message: string;
  severity: string;
  is_read: boolean;
  created_at: string;
  zone_name?: string;
  danger_level?: string;
  category?: string;
}

export interface UserLocation {
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number;
  altitude?: number;
}

export interface AdminAlertData {
  alertId: string;
  userId: string;
  userName: string;
  zoneName: string;
  dangerLevel: string;
  location: {
    latitude: number;
    longitude: number;
  };
  timestamp: string;
  status: 'active' | 'acknowledged' | 'resolved';
}

// Determine API base dynamically to work from Expo on physical devices
// Reuse getApiUrl from authService which includes NGROK/dev host detection

// Lightweight fetch with timeout to avoid hanging network calls
const fetchWithTimeout = async (input: RequestInfo, init?: RequestInit, timeout = 25000) => {
  if (typeof (global as any).AbortController !== 'undefined') {
    const controller = new (global as any).AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(input, { ...(init || {}), signal: controller.signal } as any);
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  // Fallback for environments without AbortController
  return Promise.race([
    fetch(input, init as any),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Network request timed out')), timeout))
  ]) as Promise<Response>;
};

export class TrackingService {
  private static locationSubscription: Location.LocationSubscription | null = null;
  private static isTracking = false;

  // Comprehensive location permission check with user guidance
  static async checkAndRequestLocationPermissions(): Promise<{
    granted: boolean;
    message: string;
    canRetry: boolean;
  }> {
    try {
      console.log('� Performing comprehensive location permission check...');

      // Check if location services are enabled on device
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        return {
          granted: false,
          message: 'Location services are disabled on your device. Please enable them in Settings > Privacy & Security > Location Services.',
          canRetry: true,
        };
      }

      // Get current permission status
      const { status: currentStatus } = await Location.getForegroundPermissionsAsync();
      console.log('📍 Current permission status:', currentStatus);

      if (currentStatus === 'granted') {
        return {
          granted: true,
          message: 'Location permissions granted successfully.',
          canRetry: false,
        };
      }

      if (currentStatus === 'denied') {
        return {
          granted: false,
          message: 'Location permissions were denied. Please grant permissions in Settings > Privacy & Security > Location Services > [App Name].',
          canRetry: false,
        };
      }

      // Request permissions
      console.log('📍 Requesting location permissions...');
      const { status: requestStatus } = await Location.requestForegroundPermissionsAsync();

      if (requestStatus === 'granted') {
        return {
          granted: true,
          message: 'Location permissions granted successfully.',
          canRetry: false,
        };
      }

      return {
        granted: false,
        message: 'Location permissions are required for geofencing alerts. Please try again or check your device settings.',
        canRetry: true,
      };

    } catch (error) {
      console.error('❌ Error in location permission check:', error);
      return {
        granted: false,
        message: 'Unable to check location permissions. Please ensure location services are enabled.',
        canRetry: true,
      };
    }
  }

  // Get current location
  static async getCurrentLocation(): Promise<UserLocation | null> {
    try {
      console.log('📍 Getting current location...');

      // Check if location services are enabled
      const locationEnabled = await Location.hasServicesEnabledAsync();
      if (!locationEnabled) {
        console.warn('⚠️ Location services are disabled');
        return null;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      if (!location || !location.coords) {
        console.warn('⚠️ No location data received');
        return null;
      }

      const userLocation: UserLocation = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy || undefined,
        speed: location.coords.speed || undefined,
        altitude: location.coords.altitude || undefined,
      };

      console.log('✅ Current location obtained:', userLocation.latitude, userLocation.longitude);
      return userLocation;
    } catch (error) {
      console.error('❌ Error getting current location:', error);
      return null;
    }
  }

  // Start location tracking
  static async startLocationTracking(
    userId: string,
    onLocationUpdate?: (location: UserLocation) => void,
    onAlert?: (alert: GeofenceAlert) => void
  ): Promise<boolean> {
    try {
      if (this.isTracking) {
        console.log('Location tracking already running');
        return true;
      }

      const permissionResult = await this.checkAndRequestLocationPermissions();
      if (!permissionResult.granted) {
        throw new Error(permissionResult.message);
      }

      this.locationSubscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 10000, // Update every 10 seconds
          distanceInterval: 50, // Update every 50 meters
        },
        async (location) => {
          const userLocation: UserLocation = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            accuracy: location.coords.accuracy || undefined,
            speed: location.coords.speed || undefined,
            altitude: location.coords.altitude || undefined,
          };

          // Save location to backend
          await this.saveLocationToBackend(userId, userLocation);

          // Check for geofence alerts
          const alerts = await this.checkGeofenceAlerts(userId, userLocation);
          if (alerts.length > 0 && onAlert) {
            alerts.forEach(alert => onAlert(alert));
          }

          // Call location update callback
          if (onLocationUpdate) {
            onLocationUpdate(userLocation);
          }
        }
      );

      this.isTracking = true;
      console.log('Location tracking started');
      return true;
    } catch (error) {
      console.error('Error starting location tracking:', error);
      return false;
    }
  }

  // Stop location tracking
  static stopLocationTracking(): void {
    if (this.locationSubscription) {
      this.locationSubscription.remove();
      this.locationSubscription = null;
    }
    this.isTracking = false;
    console.log('Location tracking stopped');
  }

  // Save location to backend
  static async saveLocationToBackend(
    userId: string,
    location: UserLocation
  ): Promise<void> {
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        throw new Error('No auth token found');
      }

      const base = getApiUrl();
  const response = await fetchWithTimeout(`${base}/tracking/location`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId: userId,
          ...location,
          deviceInfo: {
            platform: 'mobile',
            timestamp: new Date().toISOString(),
          },
        }),
      }, 20000);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch (error) {
      console.error('Error saving location to backend:', error);
      // Don't throw error to prevent tracking from stopping
    }
  }

  // Check for geofence alerts
  static async checkGeofenceAlerts(
    userId: string,
    location: UserLocation
  ): Promise<GeofenceAlert[]> {
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        return [];
      }
      const base = getApiUrl();
  const response = await fetchWithTimeout(`${base}/tracking/check-alerts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          user_id: userId,
          latitude: location.latitude,
          longitude: location.longitude,
        }),
      }, 20000);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data.alerts || [];
    } catch (error: any) {
      const msg = error && (error.message || error.toString());
      console.error('Error checking geofence alerts:', error);
      if (msg && (msg.includes('Network request failed') || msg.includes('timed out') || msg.includes('Failed to fetch') || error.name === 'AbortError')) {
        console.log(`ℹ️ Tried API base: ${getApiUrl()}`);
        console.log('ℹ️ Suggestion: Ensure your device can reach the dev server.');
        console.log('  - Try opening the URL in your phone browser:');
        console.log(`    ${getApiUrl()}/check-alerts`);
        console.log('  - If unreachable, start an ngrok tunnel on your dev machine: `npx ngrok http 3000` and set NGROK URL in authService or restart the app with the forwarded host.');
      }
      return [];
    }
  }

  // Get all danger zones with fallback mock data
  static async getDangerZones(): Promise<DangerZone[]> {
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        throw new Error('No auth token found');
      }

      const base = getApiUrl();
  const response = await fetchWithTimeout(`${base}/tracking/danger-zones`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      }, 20000);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const dangerZones = await response.json();
      return dangerZones;
    } catch (error) {
      console.warn('Database not available, using mock data:', error);
      // Return mock data when database is not available
      return this.getMockDangerZones();
    }
  }

  // Mock data for testing when database is not available
  private static getMockDangerZones(): DangerZone[] {
    return [
      {
        id: 1,
        name: 'High Crime Area',
        description: 'Reported high crime area near downtown',
        latitude: 40.7128,
        longitude: -74.0060,
        radius_meters: 500,
        danger_level: 'high',
        category: 'crime',
        is_active: true,
      },
      {
        id: 2,
        name: 'Construction Zone',
        description: 'Active construction site with heavy machinery',
        latitude: 40.7589,
        longitude: -73.9851,
        radius_meters: 300,
        danger_level: 'medium',
        category: 'construction',
        is_active: true,
      },
      {
        id: 3,
        name: 'Flood Risk Area',
        description: 'Area prone to flooding during heavy rain',
        latitude: 40.7505,
        longitude: -73.9934,
        radius_meters: 1000,
        danger_level: 'medium',
        category: 'natural',
        is_active: true,
      },
    ];
  }

  // Get nearby danger zones with fallback mock data
  static async getNearbyDangerZones(
    latitude: number,
    longitude: number,
    radiusKm: number = 5
  ): Promise<DangerZone[]> {
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        throw new Error('No auth token found');
      }

      const base = getApiUrl();
      const response = await fetchWithTimeout(
  `${base}/tracking/danger-zones/nearby?latitude=${latitude}&longitude=${longitude}&radius=${radiusKm}`,
        {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        },
        20000
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const dangerZones = await response.json();
      return dangerZones;
    } catch (error) {
      console.warn('Database not available, using mock nearby data:', error);
      // Return mock data filtered by distance when database is not available
      return this.getMockNearbyDangerZones(latitude, longitude, radiusKm);
    }
  }

  // Mock nearby data filtered by distance
  private static getMockNearbyDangerZones(
    userLat: number,
    userLon: number,
    radiusKm: number
  ): DangerZone[] {
    const mockZones = this.getMockDangerZones();
    const radiusMeters = radiusKm * 1000;

    return mockZones
      .map(zone => {
        const distance = this.calculateDistance(userLat, userLon, zone.latitude, zone.longitude);
        return {
          ...zone,
          distance_meters: Math.round(distance * 1000), // Convert km to meters
        };
      })
      .filter(zone => zone.distance_meters! <= radiusMeters)
      .sort((a, b) => (a.distance_meters || 0) - (b.distance_meters || 0));
  }

  // Get user's geofence alerts with fallback mock data
  static async getUserAlerts(limit: number = 50): Promise<GeofenceAlert[]> {
    try {
      const token = await AsyncStorage.getItem('authToken');
      const userRole = await AsyncStorage.getItem('userRole');

      if (!token || !userRole) {
        throw new Error('Authentication required');
      }

      // For now, we'll use a generic user ID. In a real app, you'd get this from the JWT token
      const userId = 'current_user'; // This should be extracted from the JWT token

      const base = getApiUrl();
  const response = await fetchWithTimeout(`${base}/tracking/alerts/${userId}?limit=${limit}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      }, 20000);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const alerts = await response.json();
      return alerts;
    } catch (error) {
      console.warn('Database not available, using mock alerts:', error);
      // Return mock alerts when database is not available
      return this.getMockAlerts();
    }
  }

  // Mock alerts for testing
  private static getMockAlerts(): GeofenceAlert[] {
    return [
      {
        id: 1,
        user_id: 'current_user',
        danger_zone_id: 1,
        alert_type: 'enter',
        latitude: 40.7128,
        longitude: -74.0060,
        message: 'You have entered a High Crime Area. Please be cautious and stay aware of your surroundings.',
        severity: 'high',
        is_read: false,
        created_at: new Date().toISOString(),
        zone_name: 'High Crime Area',
        danger_level: 'high',
        category: 'crime',
      },
      {
        id: 2,
        user_id: 'current_user',
        danger_zone_id: 2,
        alert_type: 'approach',
        latitude: 40.7589,
        longitude: -73.9851,
        message: 'Approaching Construction Zone. Heavy machinery in operation - exercise caution.',
        severity: 'medium',
        is_read: false,
        created_at: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago
        zone_name: 'Construction Zone',
        danger_level: 'medium',
        category: 'construction',
      },
    ];
  }

  // Mark alert as read
  static async markAlertAsRead(alertId: number): Promise<void> {
    try {
      const token = await AsyncStorage.getItem('authToken');
      if (!token) {
        throw new Error('No auth token');
      }

      const base = getApiUrl();
  const response = await fetchWithTimeout(`${base}/tracking/alerts/${alertId}/read`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      }, 20000);

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
    } catch (error) {
      console.error('Error marking alert as read:', error);
      throw error;
    }
  }

  // Check if tracking is currently active
  static isTrackingActive(): boolean {
    return this.isTracking;
  }

  // Calculate distance between two points (Haversine formula)
  static calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371000; // Earth's radius in meters
    const dLat = this.toRadians(lat2 - lat1);
    const dLon = this.toRadians(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRadians(lat1)) *
        Math.cos(this.toRadians(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private static toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  // Send danger zone alert to user
  static async sendDangerZoneAlert(
    userId: string,
    zoneName: string,
    dangerLevel: string,
    location?: { latitude: number; longitude: number }
  ): Promise<void> {
    const title = '🚨 DANGER ZONE ALERT';
    const body = `You have entered a ${dangerLevel} danger zone: ${zoneName}. Please leave the area immediately for your safety.`;

    Alert.alert(title, body, [
      { text: 'Get Directions', style: 'default' },
      { text: 'OK', style: 'cancel' }
    ]);
    Vibration.vibrate([0, 500, 200, 500]);

    console.log(`✅ Danger zone alert sent to user ${userId}:`, title);
  }

  // Send admin alert when user enters danger zone
  static async sendAdminAlert(
    adminUserId: string,
    userName: string,
    zoneName: string,
    dangerLevel: string,
    location: { latitude: number; longitude: number }
  ): Promise<void> {
    const title = '⚠️ USER IN DANGER ZONE';
    const body = `User ${userName} has entered ${dangerLevel} danger zone: ${zoneName}.\n\nLocation: ${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}\nTime: ${new Date().toLocaleTimeString()}`;

    Alert.alert(title, body, [
      { text: 'View Details', style: 'default' },
      { text: 'Acknowledge', style: 'default' },
      { text: 'Dismiss', style: 'cancel' }
    ]);
    Vibration.vibrate([0, 250, 250, 250]);

    // Save admin alert
    await this.saveAdminAlert(adminUserId, userName, zoneName, dangerLevel, location);

    console.log(`✅ Admin alert sent for user ${userName} in zone ${zoneName}`);
  }

  // Save admin alert
  static async saveAdminAlert(
    adminUserId: string,
    userName: string,
    zoneName: string,
    dangerLevel: string,
    location: { latitude: number; longitude: number }
  ): Promise<void> {
    try {
      const adminAlerts = await this.getAdminAlerts();
      const adminAlertData: AdminAlertData = {
        alertId: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        userId: adminUserId,
        userName,
        zoneName,
        dangerLevel,
        location,
        timestamp: new Date().toISOString(),
        status: 'active',
      };

      adminAlerts.push(adminAlertData);
      await AsyncStorage.setItem('admin_alerts', JSON.stringify(adminAlerts));

      console.log(`✅ Admin alert saved: ${adminAlertData.alertId}`);
    } catch (error) {
      console.error('❌ Error saving admin alert:', error);
    }
  }

  // Get admin alerts
  static async getAdminAlerts(): Promise<AdminAlertData[]> {
    // First try server API, then fall back to local AsyncStorage
    try {
      const base = getApiUrl();
      const res = await fetchWithTimeout(`${base}/api/admin/alerts`, { method: 'GET' }, 8000);
      if (res.ok) {
        const data = await res.json();
        return data as AdminAlertData[];
      }
    } catch (err) {
      console.warn('Could not fetch admin alerts from server, falling back to AsyncStorage', err);
    }

    try {
      const alerts = await AsyncStorage.getItem('admin_alerts');
      return alerts ? JSON.parse(alerts) : [];
    } catch (error) {
      console.error('❌ Error getting admin alerts from storage:', error);
      return [];
    }
  }

  // Update admin alert status
  static async updateAdminAlertStatus(alertId: string, status: 'active' | 'acknowledged' | 'resolved'): Promise<boolean> {
    try {
      // Try updating on server first
      try {
        const base = getApiUrl();
        const res = await fetchWithTimeout(`${base}/api/admin/alerts/${alertId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status })
        }, 8000);

        if (res.ok) return true;
      } catch (err) {
        console.warn('Could not update admin alert on server, falling back to local update', err);
      }

      // Fallback: update local storage
      const alerts = await this.getAdminAlerts();
      const alertIndex = alerts.findIndex(alert => alert.alertId === alertId);

      if (alertIndex !== -1) {
        alerts[alertIndex].status = status;
        await AsyncStorage.setItem('admin_alerts', JSON.stringify(alerts));
        return true;
      }

      return false;
    } catch (error) {
      console.error('❌ Error updating admin alert status:', error);
      return false;
    }
  }

  // Send simultaneous alerts to user and admin
  static async sendSimultaneousAlerts(
    userId: string,
    userName: string,
    zoneName: string,
    dangerLevel: string,
    location: { latitude: number; longitude: number }
  ): Promise<void> {
    try {
      console.log(`🚨 Sending simultaneous alerts for user ${userName} in danger zone ${zoneName}`);

      // Send alert to user
      await this.sendDangerZoneAlert(userId, zoneName, dangerLevel, location);

      // Send alert to admin
      const adminUserId = await AsyncStorage.getItem('admin_user_id') || 'admin';
      await this.sendAdminAlert(adminUserId, userName, zoneName, dangerLevel, location);

      // Send real-time alert
      const realTimeAlert = {
        id: `alert_${Date.now()}`,
        type: 'geofence' as const,
        message: `${userName} entered ${dangerLevel} danger zone: ${zoneName}`,
        severity: dangerLevel === 'high' ? 'high' as const : 'medium' as const,
        userId,
        userName,
        zoneName,
        location,
        timestamp: new Date().toISOString()
      };

      realTimeService.sendAlert(realTimeAlert);

      console.log(`✅ Simultaneous alerts sent successfully (including real-time)`);
    } catch (error) {
      console.error('❌ Error sending simultaneous alerts:', error);
    }
  }

  // Get active admin alerts count
  static async getActiveAdminAlertsCount(): Promise<number> {
    try {
      const alerts = await this.getAdminAlerts();
      return alerts.filter(alert => alert.status === 'active').length;
    } catch (error) {
      console.error('❌ Error getting active admin alerts count:', error);
      return 0;
    }
  }

  // Store tourist location
  static async storeTouristLocation(touristId: string, location: UserLocation) {
    await fetch('http://172.20.10.3:3001/api/tourist-events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        touristId,
        eventType: 'location_update',
        activationMethod: 'mobile_app_tracking',
        deviceInfo: 'Expo Mobile App',
        location: {
          latitude: location.latitude,
          longitude: location.longitude,
          address: '',
        },
        timestamp: new Date().toISOString(),
        details: {},
      })
    });
  }

  static async storeUserLocation(touristId: string, location: UserLocation) {
    await fetch('http://172.20.10.3:3001/api/user-locations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        touristId,
        latitude: location.latitude,
        longitude: location.longitude
      })
    });
  }
}

// Set a test auth token (for development/testing only)
// Remove this line in production code
//await AsyncStorage.setItem('authToken', 'test-token');
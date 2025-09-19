import { User, Trip, Alert, Incident, FamilyMember } from '../types';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Backend API configuration (use local network address so device/emulator can reach the server)
const API_BASE_URL = 'http://172.20.10.3:4000'; // Update to your backend URL / LAN IP

export class FirebaseService {
  // Helper method for API calls
  private static async apiCall(endpoint: string, options: RequestInit = {}) {
    const url = `${API_BASE_URL}${endpoint}`;
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    });

    if (!response.ok) {
      throw new Error(`API call failed: ${response.statusText}`);
    }

    return response.json();
  }

  // Authentication (simplified for demo - use proper auth in production)
  static async signIn(email: string, password: string) {
    try {
      // For demo purposes, return a mock user
      const user = { uid: 'demo-user', email };
      await AsyncStorage.setItem('currentUser', JSON.stringify(user));
      return user;
    } catch (error) {
      throw error;
    }
  }

  static async signUp(email: string, password: string, userData: Partial<User>) {
    try {
      // For demo purposes, return a mock user
      const user = { uid: 'demo-user', email };
      await AsyncStorage.setItem('currentUser', JSON.stringify(user));
      return user;
    } catch (error) {
      throw error;
    }
  }

  static async signOut() {
    try {
      await AsyncStorage.clear();
    } catch (error) {
      throw error;
    }
  }

  // User Management
  static async getCurrentUser(): Promise<User | null> {
    try {
      const userStr = await AsyncStorage.getItem('currentUser');
      if (!userStr) return null;
      
      const user = JSON.parse(userStr);
      return {
        id: user.uid,
        email: user.email,
        name: 'Demo User',
        phone: '+1234567890',
      } as User;
    } catch (error) {
      return null;
    }
  }

  static async updateUser(userId: string, data: Partial<User>) {
    // Implementation would call backend API
    console.log('Update user:', userId, data);
  }

  // Trip Management - Now using backend API
  static async createTrip(trip: Omit<Trip, 'id'>) {
    try {
      const response = await this.apiCall('/api/trips', {
        method: 'POST',
        body: JSON.stringify(trip),
      });
      return response.id;
    } catch (error) {
      console.error('Error creating trip:', error);
      throw error;
    }
  }

  static async getTrips(userId: string): Promise<Trip[]> {
    try {
      // First get from local storage (for activated trips)
      const activatedTripsStr = await AsyncStorage.getItem('activatedTrips');
      const activatedTrips = activatedTripsStr ? JSON.parse(activatedTripsStr) : [];
      
      // Then get from backend API for additional trip data
      try {
        const backendTrips = await this.apiCall(`/api/trips/user/${userId}`);
        
        // Merge activated trips with backend data
        const mergedTrips = activatedTrips.map((localTrip: any) => {
          const backendTrip = backendTrips.find((bt: any) => bt.touristId === localTrip.touristId);
          return backendTrip ? { ...localTrip, ...backendTrip } : localTrip;
        });
        
        return mergedTrips;
      } catch (backendError) {
        console.log('Backend API not available, using local data only');
        return activatedTrips;
      }
    } catch (error) {
      console.error('Error getting trips:', error);
      return [];
    }
  }

  static async updateTrip(tripId: string, data: Partial<Trip>) {
    try {
      await this.apiCall(`/api/trips/${tripId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    } catch (error) {
      console.error('Error updating trip:', error);
    }
  }

  // Alert Management - Mock data for demo
  static async getAlerts(userId: string): Promise<Alert[]> {
    try {
      // Return mock alerts for demo
      return [
        {
          id: '1',
          type: 'weather',
          severity: 'warning',
          title: 'Weather Alert',
          message: 'Heavy rain expected in your area',
          timestamp: new Date(Date.now() - 1000 * 60 * 30), // 30 minutes ago
          tripId: 'trip-1',
          isRead: false,
        },
        {
          id: '2',
          type: 'security',
          severity: 'critical',
          title: 'Safety Alert',
          message: 'Avoid downtown area due to demonstrations',
          timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2), // 2 hours ago
          tripId: 'trip-1',
          isRead: true,
        },
      ];
    } catch (error) {
      console.error('Error getting alerts:', error);
      return [];
    }
  }

  static async createAlert(alert: Omit<Alert, 'id'>) {
    try {
      await this.apiCall('/api/alerts', {
        method: 'POST',
        body: JSON.stringify(alert),
      });
    } catch (error) {
      console.error('Error creating alert:', error);
    }
  }

  static async markAlertAsRead(alertId: string) {
    console.log('Marking alert as read:', alertId);
    // Implementation would call backend API
  }

  // Incident Management
  static async createIncident(incident: Omit<Incident, 'id'>) {
    try {
      const response = await this.apiCall('/api/incidents', {
        method: 'POST',
        body: JSON.stringify(incident),
      });
      return response.id;
    } catch (error) {
      console.error('Error creating incident:', error);
      throw error;
    }
  }

  // Family Tracking - Mock data for demo
  static async getFamilyMembers(userId: string): Promise<FamilyMember[]> {
    try {
      // Return mock family members for demo
      return [];
    } catch (error) {
      console.error('Error getting family members:', error);
      return [];
    }
  }

  static async updateFamilyMemberLocation(memberId: string, location: any, safetyStatus: string) {
    console.log('Updating family member location:', memberId, location, safetyStatus);
    // Implementation would call backend API
  }

  // Register device token with backend for push notifications
  static async registerDeviceToken(token: string, role: 'tourist' | 'authority' = 'tourist', touristId?: string) {
    try {
      await fetch(`${API_BASE_URL}/api/register-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, role, touristId })
      });
      console.log('Registered device token with backend');
    } catch (err) {
      console.error('Error registering device token:', err);
    }
  }

  static async getDangerZones() {
    try {
      // Use your backend API URL and correct port (3001 if that's where your backend runs)
      const response = await fetch('http://172.20.10.3:3001/api/danger-zones');
      if (!response.ok) {
        throw new Error(`Failed to fetch danger zones: ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      console.error('Error fetching danger zones:', error);
      return [];
    }
  }
}
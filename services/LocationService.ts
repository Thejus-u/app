import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseService } from './FirebaseService';
import { Alert } from 'react-native';

let watchId: any = null;

export const LocationService = {
  async startLocationTracking({ touristId, onLocationUpdate }: { touristId: string, onLocationUpdate?: (location: any) => void }) {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') throw new Error('Location permission not granted');

    watchId = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 10000,
        distanceInterval: 10,
      },
      async (location) => {
        const loc = {
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          accuracy: location.coords.accuracy,
          timestamp: new Date(location.timestamp).toISOString(),
        };

        // Store location in Firebase
        await FirebaseService.storeTouristEvent({
          touristId,
          eventType: 'location_update',
          activationMethod: 'mobile_app_tracking',
          deviceInfo: 'Expo Mobile App',
          location: { ...loc, address: '' },
          timestamp: loc.timestamp,
          details: {},
        });

        // Check for danger zones
        await checkDangerZones(loc);

        if (onLocationUpdate) onLocationUpdate(loc);
      }
    );
  },

  stopLocationTracking() {
    if (watchId) {
      watchId.remove();
      watchId = null;
    }
  },
};

async function checkDangerZones(location: { latitude: number; longitude: number }) {
  const zones = await FirebaseService.getDangerZones();
  zones.forEach((zone: any) => {
    const dist = getDistance(
      location.latitude,
      location.longitude,
      zone.latitude,
      zone.longitude
    );
    if (dist <= zone.radius && zone.status === 'active') {
      Alert.alert(
        'Danger Zone Entered',
        `You have entered ${zone.name} (${zone.category} - ${zone.dangerLevel}): ${zone.description}`
      );
    }
  });
}

// Haversine formula for distance in meters
function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
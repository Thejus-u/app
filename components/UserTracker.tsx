import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import GeofencingService from '../services/geofencingService';
import NotificationService from '../services/notificationService';

interface UserTrackerProps {
  userId: string;
  username: string;
  isTracking: boolean;
  onTrackingChange: (tracking: boolean) => void;
}

export default function UserTracker({ userId, username, isTracking, onTrackingChange }: UserTrackerProps) {
  const [currentLocation, setCurrentLocation] = useState<Location.LocationObject | null>(null);
  const [locationPermission, setLocationPermission] = useState<boolean>(false);
  const [geofencingService] = useState(() => GeofencingService.getInstance());
  const [notificationService] = useState(() => NotificationService.getInstance());

  useEffect(() => {
    requestLocationPermission();
  }, []);

  useEffect(() => {
    if (isTracking && locationPermission) {
      startLocationTracking();
    } else {
      stopLocationTracking();
    }

    return () => {
      stopLocationTracking();
    };
  }, [isTracking, locationPermission]);

  const requestLocationPermission = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      setLocationPermission(status === 'granted');

      if (status !== 'granted') {
        Alert.alert(
          'Location Permission Required',
          'This app needs location access to provide safety alerts when you enter danger zones.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('Error requesting location permission:', error);
    }
  };

  const startLocationTracking = async () => {
    try {
      // Start geofencing service
      await geofencingService.startLocationTracking(userId, username);

      // Set up alert handler
      geofencingService.onAlert((alert) => {
        handleGeofenceAlert(alert);
      });

      console.log(`Location tracking started for user: ${username}`);
    } catch (error) {
      console.error('Error starting location tracking:', error);
      Alert.alert('Error', 'Failed to start location tracking');
      onTrackingChange(false);
    }
  };

  const stopLocationTracking = () => {
    geofencingService.stopLocationTracking();
    console.log(`Location tracking stopped for user: ${username}`);
  };

  const handleGeofenceAlert = async (alert: any) => {
    try {
      // Send alert to user
      await notificationService.sendDangerZoneAlert(
        alert.userId,
        alert.zoneName,
        alert.dangerLevel
      );

      // Send alert to admin (assuming admin user ID is 'admin')
      await notificationService.sendAdminAlert(
        'admin',
        alert.username,
        alert.zoneName,
        alert.dangerLevel
      );

      // Store alert in local storage for admin dashboard
      await storeAlertLocally(alert);
    } catch (error) {
      console.error('Error handling geofence alert:', error);
    }
  };

  const storeAlertLocally = async (alert: any) => {
    try {
      const alertsKey = 'geofence_alerts';
      const existingAlerts = await AsyncStorage.getItem(alertsKey);
      const alerts = existingAlerts ? JSON.parse(existingAlerts) : [];

      alerts.push({
        ...alert,
        storedAt: new Date().toISOString(),
      });

      // Keep only last 100 alerts to prevent storage bloat
      if (alerts.length > 100) {
        alerts.splice(0, alerts.length - 100);
      }

      await AsyncStorage.setItem(alertsKey, JSON.stringify(alerts));
    } catch (error) {
      console.error('Error storing alert locally:', error);
    }
  };

  const toggleTracking = () => {
    if (!locationPermission) {
      requestLocationPermission();
      return;
    }

    onTrackingChange(!isTracking);
  };

  return (
    <View style={styles.container}>
      <View style={styles.statusContainer}>
        <View style={[styles.statusIndicator, { backgroundColor: isTracking ? '#4CAF50' : '#f44336' }]} />
        <Text style={styles.statusText}>
          {isTracking ? '🟢 Tracking Active' : '🔴 Tracking Inactive'}
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.trackingButton, { backgroundColor: isTracking ? '#f44336' : '#4CAF50' }]}
        onPress={toggleTracking}
      >
        <Text style={styles.trackingButtonText}>
          {isTracking ? 'Stop Tracking' : 'Start Tracking'}
        </Text>
      </TouchableOpacity>

      {!locationPermission && (
        <Text style={styles.permissionText}>
          Location permission required for safety alerts
        </Text>
      )}

      {currentLocation && (
        <View style={styles.locationInfo}>
          <Text style={styles.locationText}>
            Current: {currentLocation.coords.latitude.toFixed(4)}, {currentLocation.coords.longitude.toFixed(4)}
          </Text>
          <Text style={styles.accuracyText}>
            Accuracy: ±{Math.round(currentLocation.coords.accuracy || 0)}m
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    margin: 16,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  statusIndicator: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 8,
  },
  statusText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  trackingButton: {
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 8,
  },
  trackingButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  permissionText: {
    fontSize: 12,
    color: '#ffa500',
    textAlign: 'center',
    marginBottom: 8,
  },
  locationInfo: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    padding: 8,
    borderRadius: 6,
  },
  locationText: {
    fontSize: 12,
    color: '#fff',
    textAlign: 'center',
  },
  accuracyText: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    marginTop: 2,
  },
});
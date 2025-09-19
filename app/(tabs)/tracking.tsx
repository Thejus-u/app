import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import {
    Alert,
    Dimensions,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    Vibration,
    View
} from 'react-native';
import { ThemedText } from '../../components/ThemedText';
import UserTracker from '../../components/UserTracker';
import { DangerZone, GeofenceAlert, TrackingService, UserLocation } from '../../services/trackingService';
import MapView, { Marker, Circle } from 'react-native-maps';

const { width, height } = Dimensions.get('window');

const HARDCODED_TOURIST_ID = 'yeuiuiurh';//update with the actual id

export default function TrackingScreen() {
  const [isTracking, setIsTracking] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<UserLocation | null>(null);
  const [dangerZones, setDangerZones] = useState<DangerZone[]>([]);
  const [nearbyZones, setNearbyZones] = useState<DangerZone[]>([]);
  const [alerts, setAlerts] = useState<GeofenceAlert[]>([]);
  const [loading, setLoading] = useState(false);
  const [touristId, setTouristId] = useState<string | null>(null); // <-- renamed

  useEffect(() => {
    initializeTracking();
    return () => {
      TrackingService.stopLocationTracking();
    };
  }, []);

  useEffect(() => {
    AsyncStorage.setItem('authToken', 'test-token');
  }, []);

  const initializeTracking = async () => {
    setTouristId(HARDCODED_TOURIST_ID);

    // Load danger zones
    await loadDangerZones();

    // Check if tracking was previously active
    const wasTracking = TrackingService.isTrackingActive();
    setIsTracking(wasTracking);
  };

  const loadDangerZones = async () => {
    try {
      setLoading(true);
      const zones = await TrackingService.getDangerZones();
      setDangerZones(zones);
    } catch (error) {
      console.error('Error loading danger zones:', error);
      Alert.alert('Error', 'Failed to load danger zones');
    } finally {
      setLoading(false);
    }
  };

  const loadNearbyZones = async (location: UserLocation) => {
    try {
      const zones = await TrackingService.getNearbyDangerZones(
        location.latitude,
        location.longitude,
        5 // 5km radius
      );
      setNearbyZones(zones);
    } catch (error) {
      console.error('Error loading nearby zones:', error);
    }
  };

  const loadAlerts = async () => {
    try {
      const userAlerts = await TrackingService.getUserAlerts(20);
      setAlerts(userAlerts);
    } catch (error) {
      console.error('Error loading alerts:', error);
    }
  };

  const handleStartTracking = async () => {
    if (!touristId) {
      Alert.alert('Error', 'Tourist not authenticated');
      return;
    }

    try {
      setLoading(true);

      // Check location permissions first
      const permissionResult = await TrackingService.checkAndRequestLocationPermissions();
      if (!permissionResult.granted) {
        Alert.alert(
          'Location Permission Required',
          permissionResult.message,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Try Again',
              onPress: permissionResult.canRetry ? handleStartTracking : undefined
            },
            {
              text: 'Settings',
              onPress: () => {
                // Open device settings
                Alert.alert('Settings', 'Please go to Settings > Privacy & Security > Location Services to enable location access for this app.');
              }
            }
          ]
        );
        return;
      }

      const success = await TrackingService.startLocationTracking(
        touristId, // <-- use touristId here
        async (location: UserLocation) => {
          setCurrentLocation(location);
          await TrackingService.storeTouristLocation(touristId, location); // <-- use touristId here
          loadNearbyZones(location);
        },
        (alert: GeofenceAlert) => {
          Vibration.vibrate(1000);
          Alert.alert('🚨 Danger Zone Alert', alert.message, [{ text: 'OK' }]);
          loadAlerts();
        }
      );

      if (success) {
        setIsTracking(true);
        Alert.alert(
          '✅ Location Tracking Started',
          'Your location is now being tracked. You will receive alerts when entering danger zones.',
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert('❌ Error', 'Failed to start location tracking. Please try again.');
      }
    } catch (error) {
      console.error('Error starting tracking:', error);
      Alert.alert('❌ Error', 'Failed to start location tracking. Please check your location permissions.');
    } finally {
      setLoading(false);
    }
  };

  const handleStopTracking = () => {
    TrackingService.stopLocationTracking();
    setIsTracking(false);
    Alert.alert('Success', 'Location tracking stopped');
  };

  const handleRefreshLocation = async () => {
    try {
      setLoading(true);
      const location = await TrackingService.getCurrentLocation();
      if (location) {
        setCurrentLocation(location);
        await loadNearbyZones(location);
        Alert.alert('Success', 'Location updated');
      } else {
        Alert.alert('Error', 'Failed to get current location');
      }
    } catch (error) {
      console.error('Error refreshing location:', error);
      Alert.alert('Error', 'Failed to refresh location');
    } finally {
      setLoading(false);
    }
  };

  const getDangerLevelColor = (level: string) => {
    switch (level.toLowerCase()) {
      case 'critical':
        return '#ff0000';
      case 'high':
        return '#ff4500';
      case 'medium':
        return '#ffa500';
      case 'low':
        return '#32cd32';
      default:
        return '#808080';
    }
  };

  const getDangerLevelEmoji = (level: string) => {
    switch (level.toLowerCase()) {
      case 'critical':
        return '🚨';
      case 'high':
        return '⚠️';
      case 'medium':
        return '🟡';
      case 'low':
        return '🟢';
      default:
        return '⚪';
    }
  };

  async function getLatestTouristId() {
    const qrDataRaw = await AsyncStorage.getItem('scannedQRData');
    if (qrDataRaw) {
      const qrData = JSON.parse(qrDataRaw);
      if (qrData.touristId) return qrData.touristId;
    }
    const tripsRaw = await AsyncStorage.getItem('activatedTrips');
    if (tripsRaw) {
      const trips = JSON.parse(tripsRaw);
      if (trips.length > 0) {
        return trips[trips.length - 1].touristId;
      }
    }
    return null;
  }

  return (
    <LinearGradient
      colors={['#1a1a2e', '#16213e']}
      style={styles.container}
    >
      <ScrollView style={styles.scrollView}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>🗺️ Tracking</Text>
          <Text style={styles.headerSubtitle}>
            GPS-based danger zone detection
          </Text>
        </View>

        {/* User Tracker Component */}
        <UserTracker
          userId={touristId || 'guest_user'} // <-- update prop name if needed
          username="Current User"
          isTracking={isTracking}
          onTrackingChange={setIsTracking}
        />
        {currentLocation && (
          <View style={styles.locationCard}>
            <Text style={styles.cardTitle}>📍 Current Location</Text>
            <Text style={styles.locationText}>
              Lat: {currentLocation.latitude.toFixed(6)}
            </Text>
            <Text style={styles.locationText}>
              Lon: {currentLocation.longitude.toFixed(6)}
            </Text>
            {currentLocation.accuracy && (
              <Text style={styles.locationText}>
                Accuracy: ±{Math.round(currentLocation.accuracy)}m
              </Text>
            )}
          </View>
        )}

        {/* Map View */}
        {currentLocation && (
          <View style={{ height: 300, borderRadius: 12, overflow: 'hidden', marginBottom: 16 }}>
            <MapView
              style={{ flex: 1 }}
              initialRegion={{
                latitude: currentLocation.latitude,
                longitude: currentLocation.longitude,
                latitudeDelta: 0.01,
                longitudeDelta: 0.01,
              }}
              region={{
                latitude: currentLocation.latitude,
                longitude: currentLocation.longitude,
                latitudeDelta: 0.01,
                longitudeDelta: 0.01,
              }}
              showsUserLocation={true}
              followsUserLocation={true}
            >
              <Marker
                coordinate={{
                  latitude: currentLocation.latitude,
                  longitude: currentLocation.longitude,
                }}
                title="You are here"
                pinColor="blue"
              />
              {/* Show danger zones as circles */}
              {dangerZones.map((zone) => (
                <Circle
                  key={zone.id}
                  center={{
                    latitude: zone.latitude,
                    longitude: zone.longitude,
                  }}
                  radius={zone.radius}
                  strokeColor="#FF0000"
                  fillColor="rgba(255,0,0,0.2)"
                />
              ))}
            </MapView>
          </View>
        )}

        {/* Tracking Controls */}
        <View style={styles.controlsCard}>
          <Text style={styles.cardTitle}>🎯 Tracking Controls</Text>

          <View style={styles.buttonRow}>
            {!isTracking ? (
              <TouchableOpacity
                style={[styles.button, styles.startButton]}
                onPress={handleStartTracking}
                disabled={loading}
              >
                <Text style={styles.buttonText}>
                  {loading ? 'Starting...' : '▶️ Start Tracking'}
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.button, styles.stopButton]}
                onPress={handleStopTracking}
                disabled={loading}
              >
                <Text style={styles.buttonText}>⏹️ Stop Tracking</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.button, styles.refreshButton]}
              onPress={handleRefreshLocation}
              disabled={loading}
            >
              <Text style={styles.buttonText}>
                {loading ? 'Loading...' : '🔄 Refresh'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.statusText}>
            Status: {isTracking ? '🟢 Active' : '🔴 Inactive'}
          </Text>
        </View>

        {/* Nearby Danger Zones */}
        {nearbyZones.length > 0 && (
          <View style={styles.zonesCard}>
            <Text style={styles.cardTitle}>⚠️ Nearby Danger Zones</Text>
            {nearbyZones.slice(0, 5).map((zone) => (
              <View key={zone.id} style={styles.zoneItem}>
                <View style={styles.zoneHeader}>
                  <Text style={styles.zoneEmoji}>
                    {getDangerLevelEmoji(zone.danger_level)}
                  </Text>
                  <View style={styles.zoneInfo}>
                    <Text style={styles.zoneName}>{zone.name}</Text>
                    <Text style={styles.zoneDistance}>
                      {zone.distance_meters ? `${Math.round(zone.distance_meters)}m away` : ''}
                    </Text>
                  </View>
                </View>
                <Text style={styles.zoneDescription}>{zone.description}</Text>
                <View style={styles.zoneFooter}>
                  <Text
                    style={[
                      styles.zoneLevel,
                      { color: getDangerLevelColor(zone.danger_level) }
                    ]}
                  >
                    {zone.danger_level.toUpperCase()}
                  </Text>
                  <Text style={styles.zoneCategory}>{zone.category}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Recent Alerts */}
        {alerts.length > 0 && (
          <View style={styles.alertsCard}>
            <ThemedText style={styles.cardTitle}>🚨 Recent Alerts</ThemedText>
            {alerts.slice(0, 3).map((alert) => (
              <View key={alert.id} style={styles.alertItem}>
                <Text style={styles.alertMessage}>{alert.message}</Text>
                <Text style={styles.alertTime}>
                  {new Date(alert.created_at).toLocaleString()}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* Statistics */}
        <View style={styles.statsCard}>
          <ThemedText style={styles.cardTitle}>📊 Statistics</ThemedText>
          <View style={styles.statsGrid}>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{dangerZones.length}</Text>
              <Text style={styles.statLabel}>Total Zones</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{nearbyZones.length}</Text>
              <Text style={styles.statLabel}>Nearby</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{alerts.length}</Text>
              <Text style={styles.statLabel}>Alerts</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
    padding: 16,
  },
  header: {
    marginBottom: 20,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  headerSubtitle: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
  },
  locationCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  controlsCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  zonesCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  alertsCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  statsCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 12,
  },
  locationText: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    marginBottom: 4,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  button: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  startButton: {
    backgroundColor: '#4CAF50',
  },
  stopButton: {
    backgroundColor: '#f44336',
  },
  refreshButton: {
    backgroundColor: '#2196F3',
  },
  buttonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  statusText: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
  },
  zoneItem: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  zoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  zoneEmoji: {
    fontSize: 24,
    marginRight: 12,
  },
  zoneInfo: {
    flex: 1,
  },
  zoneName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  zoneDistance: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
  },
  zoneDescription: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.8)',
    marginBottom: 8,
  },
  zoneFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  zoneLevel: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  zoneCategory: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
    textTransform: 'capitalize',
  },
  alertItem: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  alertMessage: {
    fontSize: 14,
    color: '#fff',
    marginBottom: 4,
  },
  alertTime: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  statLabel: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
    marginTop: 4,
  },
});
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Phone, MapPin, Shield, Mic, TriangleAlert as AlertTriangle, Clock, Wifi, Navigation } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { EmergencyService } from '../../services/EmergencyService';
import { FirebaseService } from '../../services/FirebaseService';
import { NotificationsService } from '../../services/NotificationsService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LocationService } from '../../services/LocationService';
import { User, Trip } from '../../types';

export default function HomeScreen() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [currentTrip, setCurrentTrip] = useState<Trip | null>(null);
  const [safetyScore, setSafetyScore] = useState(85);
  const [sosPressed, setSosPressed] = useState(false);
  const [isLocationTracking, setIsLocationTracking] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [lastLocationUpdate, setLastLocationUpdate] = useState<Date | null>(null);

  useEffect(() => {
    loadUserData();
  }, []);

  useEffect(() => {
    if (user) {
      initializeRealTimeServices();
    }
    
    return () => {
      // Cleanup on unmount
      LocationService.stopLocationTracking();
    };
  }, [user]);

  const loadUserData = async () => {
    try {
      const userData = await FirebaseService.getCurrentUser();
      setUser(userData);

      if (userData) {
        const trips = await FirebaseService.getTrips(userData.id);
        const activeTrip = trips.find(trip => trip.status === 'ongoing');
        setCurrentTrip(activeTrip || null);
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  };

  const initializeRealTimeServices = async () => {
    if (!user) return;
    
    try {
      // Initialize real-time tracking
      await LocationService.initializeRealTimeTracking(user.id, user.name);
      setIsConnected(true);

      // Register danger alert handler to notify user when entering danger zone
      LocationService.onDangerAlert((data) => {
        const zoneName = data.dangerZone?.name || 'Unknown area';
        Alert.alert('Danger Zone Entered', `You have entered ${zoneName}. Please move to a safe location.`, [
          { text: 'OK' }
        ]);
      });

      // Register SOS handler to notify user when an SOS is received (for awareness)
      LocationService.onSOSAlert((data) => {
        Alert.alert('Emergency Alert Sent', 'An SOS has been triggered. Authorities have been notified.');
      });

      // If an FCM token was previously stored (developer can add actual token retrieval), register it
      try {
        const storedToken = await AsyncStorage.getItem('fcmToken');
        if (storedToken) {
          await FirebaseService.registerDeviceToken(storedToken, 'tourist', user.id);
        }
      } catch (err) {
        // ignore
      }

      // Try to obtain an Expo push token and register it with backend
      try {
        const pushToken = await NotificationsService.registerForPushNotificationsAsync(user.id);
        if (pushToken) {
          await AsyncStorage.setItem('fcmToken', pushToken);
        }
      } catch (err) {
        console.warn('Push token registration failed:', err);
      }
    } catch (error) {
      console.error('Error initializing real-time services:', error);
      setIsConnected(false);
    }
  };

  const handleLocationToggle = async () => {
    const touristId = await getLatestTouristId();

    if (!touristId) {
      Alert.alert('Error', 'No activated trip found. Please scan and activate your trip QR code first.');
      return;
    }

    if (!isLocationTracking) {
      setIsLocationTracking(true);
      await LocationService.startLocationTracking({
        touristId,
        onLocationUpdate: async (location) => {
          setLastLocationUpdate(new Date());
        }
      });
      router.push('/tracking'); // Show map screen
      return;
    }

    LocationService.stopLocationTracking();
    setIsLocationTracking(false);
    setLastLocationUpdate(null);
  };

  const handleSOSPress = async () => {
    if (!user) return;

    Alert.alert(
      'Emergency Alert',
      'Are you sure you want to trigger SOS? This will send your location to emergency services and contacts.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send SOS', style: 'destructive', onPress: triggerSOS },
      ]
    );
  };

  const triggerSOS = async () => {
    if (!user) return;

    setSosPressed(true);
    try {
      await EmergencyService.triggerSOS(user.id, user.emergencyContacts);
      Alert.alert('SOS Sent', 'Emergency alert has been sent to your contacts and authorities.');
    } catch (error) {
      Alert.alert('Error', 'Failed to send SOS. Please try again.');
    } finally {
      setSosPressed(false);
    }
  };

  const handleVoiceSOS = async () => {
    if (!user) return;
    
    try {
      await EmergencyService.voiceActivatedSOS(user.id);
      Alert.alert('Voice SOS Activated', 'Emergency alert has been triggered via voice command.');
    } catch (error) {
      Alert.alert('Error', 'Voice SOS failed. Please use the manual button.');
    }
  };

  const getSafetyStatusColor = (score: number) => {
    if (score >= 80) return '#10b981';
    if (score >= 60) return '#f59e0b';
    return '#ef4444';
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.titleContainer}>
            <Text style={styles.title}>Safety Center</Text>
            <View style={[styles.connectionStatus, { backgroundColor: isConnected ? '#10b981' : '#ef4444' }]}>
              <Wifi size={12} color="#fff" />
              <Text style={styles.connectionText}>
                {isConnected ? 'Connected' : 'Offline'}
              </Text>
            </View>
          </View>
          <Text style={styles.subtitle}>Stay safe, stay connected</Text>
        </View>

        {/* Location Tracking Toggle */}
        <View style={styles.trackingSection}>
          <TouchableOpacity 
            style={[styles.trackingButton, isLocationTracking ? styles.trackingActive : styles.trackingInactive]}
            onPress={handleLocationToggle}
          >
            <Navigation size={20} color={isLocationTracking ? '#fff' : '#4f46e5'} />
            <Text style={[styles.trackingText, { color: isLocationTracking ? '#fff' : '#4f46e5' }]}>
              {isLocationTracking ? 'Location Tracking ON' : 'Start Location Tracking'}
            </Text>
          </TouchableOpacity>
          {lastLocationUpdate && (
            <Text style={styles.lastUpdateText}>
              Last update: {lastLocationUpdate.toLocaleTimeString()}
            </Text>
          )}
        </View>

        {/* Emergency SOS Section */}
        <View style={styles.sosSection}>
          <TouchableOpacity
            style={[styles.sosButton, sosPressed && styles.sosButtonPressed]}
            onPress={handleSOSPress}
            disabled={sosPressed}
          >
            <AlertTriangle size={48} color="#fff" />
            <Text style={styles.sosButtonText}>
              {sosPressed ? 'SENDING...' : 'SOS EMERGENCY'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.voiceButton} onPress={handleVoiceSOS}>
            <Mic size={24} color="#dc2626" />
            <Text style={styles.voiceButtonText}>Voice SOS</Text>
          </TouchableOpacity>
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.actionButton}>
            <Phone size={24} color="#4f46e5" />
            <Text style={styles.actionText}>Police</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionButton}>
            <MapPin size={24} color="#4f46e5" />
            <Text style={styles.actionText}>Embassy</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionButton}>
            <Shield size={24} color="#4f46e5" />
            <Text style={styles.actionText}>Helpline</Text>
          </TouchableOpacity>
        </View>

        {/* Status Snapshot */}
        <View style={styles.statusSection}>
          <Text style={styles.sectionTitle}>Status Snapshot</Text>
          
          {currentTrip && (
            <View style={styles.statusCard}>
              <View style={styles.statusRow}>
                <Text style={styles.statusLabel}>Active Trip</Text>
                <Text style={styles.statusValue}>{currentTrip.destination}</Text>
              </View>
              <View style={styles.statusRow}>
                <Text style={styles.statusLabel}>Duration</Text>
                <Text style={styles.statusValue}>
                  {Math.ceil((currentTrip.endDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))} days left
                </Text>
              </View>
            </View>
          )}

          <View style={styles.statusCard}>
            <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>Safety Score</Text>
              <View style={styles.scoreContainer}>
                <View 
                  style={[styles.scoreBar, { backgroundColor: getSafetyStatusColor(safetyScore) }]}
                />
                <Text style={[styles.scoreText, { color: getSafetyStatusColor(safetyScore) }]}>
                  {safetyScore}%
                </Text>
              </View>
            </View>
            <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>Family Status</Text>
              <Text style={[styles.statusValue, { color: '#10b981' }]}>All Safe</Text>
            </View>
          </View>
        </View>

        {/* Recent Activity */}
        <View style={styles.recentSection}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <View style={styles.activityCard}>
            <Clock size={20} color="#6b7280" />
            <Text style={styles.activityText}>Location updated - 2 minutes ago</Text>
          </View>
          <View style={styles.activityCard}>
            <Shield size={20} color="#10b981" />
            <Text style={styles.activityText}>Entered safe zone - Downtown Area</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  header: {
    padding: 20,
    alignItems: 'center',
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#111827',
    marginRight: 12,
  },
  connectionStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  connectionText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#6b7280',
  },
  trackingSection: {
    paddingHorizontal: 20,
    marginBottom: 20,
    alignItems: 'center',
  },
  trackingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 25,
    borderWidth: 2,
    marginBottom: 8,
  },
  trackingActive: {
    backgroundColor: '#4f46e5',
    borderColor: '#4f46e5',
  },
  trackingInactive: {
    backgroundColor: '#fff',
    borderColor: '#4f46e5',
  },
  trackingText: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
  lastUpdateText: {
    fontSize: 12,
    color: '#6b7280',
    fontStyle: 'italic',
  },
  sosSection: {
    alignItems: 'center',
    marginVertical: 30,
  },
  sosButton: {
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    elevation: 8,
    shadowColor: '#dc2626',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  sosButtonPressed: {
    backgroundColor: '#991b1b',
    transform: [{ scale: 0.95 }],
  },
  sosButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 8,
    textAlign: 'center',
  },
  voiceButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: '#dc2626',
  },
  voiceButtonText: {
    color: '#dc2626',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 20,
    marginBottom: 30,
  },
  actionButton: {
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    minWidth: 80,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#4f46e5',
    marginTop: 8,
  },
  statusSection: {
    paddingHorizontal: 20,
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 16,
  },
  statusCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusLabel: {
    fontSize: 14,
    color: '#6b7280',
  },
  statusValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  scoreContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  scoreBar: {
    width: 60,
    height: 6,
    borderRadius: 3,
    marginRight: 8,
  },
  scoreText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  recentSection: {
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  activityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  activityText: {
    fontSize: 14,
    color: '#374151',
    marginLeft: 12,
    flex: 1,
  },
});

async function getLatestTouristId() {
  // Try scanned QR first
  const qrDataRaw = await AsyncStorage.getItem('scannedQRData');
  if (qrDataRaw) {
    const qrData = JSON.parse(qrDataRaw);
    if (qrData.touristId) return qrData.touristId;
  }
  // Fallback: get from activatedTrips
  const tripsRaw = await AsyncStorage.getItem('activatedTrips');
  if (tripsRaw) {
    const trips = JSON.parse(tripsRaw);
    if (trips.length > 0) {
      // Get the most recent trip (last in array)
      return trips[trips.length - 1].touristId;
    }
  }
  return null;
}
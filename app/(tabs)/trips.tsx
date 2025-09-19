import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MapPin, Calendar, Shield, Plus, QrCode, CheckCircle, Clock, AlertTriangle } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Backend API configuration
const API_BASE_URL = 'http://172.20.10.3:4000';

interface ActivatedTrip {
  touristId: string;
  name: string;
  checkIn: string;
  checkOut: string;
  emergencyContacts: any[];
  activatedAt: string;
  status: string;
  currentLocation?: any;
  riskLevel?: string;
}

export default function TripsScreen() {
  const [trips, setTrips] = useState<ActivatedTrip[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');

  useEffect(() => {
    loadTrips();
  }, []);

  const loadTrips = async () => {
    setLoading(true);
    try {
      // Load trips from local storage (activated via QR scan)
      const storedTrips = await AsyncStorage.getItem('activatedTrips');
      let localTrips: ActivatedTrip[] = storedTrips ? JSON.parse(storedTrips) : [];

      // Update trip status from backend
      const updatedTrips = await Promise.all(
        localTrips.map(async (trip) => {
          try {
            const response = await fetch(`${API_BASE_URL}/api/tourists/${trip.touristId}/status`);
            if (response.ok) {
              const backendData = await response.json();
              return {
                ...trip,
                status: backendData.status,
                currentLocation: backendData.currentLocation,
                riskLevel: backendData.riskLevel,
                inDangerZone: backendData.inDangerZone,
              };
            }
            return trip;
          } catch (error) {
            console.error('Error updating trip status:', error);
            return trip;
          }
        })
      );

      setTrips(updatedTrips);
    } catch (error) {
      console.error('Error loading trips:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredTrips = trips.filter(trip => {
    if (filter === 'all') return true;
    if (filter === 'active') return trip.status === 'active';
    if (filter === 'completed') return trip.status === 'completed' || new Date(trip.checkOut) < new Date();
    return true;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return '#10b981';
      case 'registered': return '#3b82f6';
      case 'completed': return '#6b7280';
      case 'at-risk': return '#ef4444';
      default: return '#6b7280';
    }
  };

  const getRiskLevelColor = (riskLevel: string) => {
    switch (riskLevel) {
      case 'low': return '#10b981';
      case 'medium': return '#f59e0b';
      case 'high': return '#ef4444';
      case 'critical': return '#dc2626';
      default: return '#6b7280';
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const isExpired = (checkOutDate: string) => {
    return new Date(checkOutDate) < new Date();
  };

  const TripCard = ({ trip }: { trip: ActivatedTrip }) => {
    const expired = isExpired(trip.checkOut);
    const isAtRisk = trip.riskLevel === 'high' || trip.riskLevel === 'critical';

    return (
      <View style={styles.tripCard}>
        <View style={styles.tripHeader}>
          <View style={styles.tripInfo}>
            <Text style={styles.tripName}>{trip.name}</Text>
            <Text style={styles.tripId}>ID: {trip.touristId.substring(0, 8)}...</Text>
          </View>
          <View style={styles.statusContainer}>
            <View style={[styles.statusBadge, { backgroundColor: getStatusColor(trip.status) }]}>
              <Text style={styles.statusText}>{trip.status.toUpperCase()}</Text>
            </View>
            {isAtRisk && (
              <AlertTriangle size={20} color="#ef4444" style={styles.riskIcon} />
            )}
          </View>
        </View>

        <View style={styles.tripDetails}>
          <View style={styles.tripDetailRow}>
            <Calendar size={16} color="#6b7280" />
            <Text style={styles.tripDetailText}>
              {formatDate(trip.checkIn)} - {formatDate(trip.checkOut)}
            </Text>
            {expired && <Text style={styles.expiredText}>(Expired)</Text>}
          </View>

          {trip.currentLocation && (
            <View style={styles.tripDetailRow}>
              <MapPin size={16} color="#6b7280" />
              <Text style={styles.tripDetailText}>
                Last Location: {trip.currentLocation.address || 'Coordinates available'}
              </Text>
            </View>
          )}

          <View style={styles.tripDetailRow}>
            <CheckCircle size={16} color="#6b7280" />
            <Text style={styles.tripDetailText}>
              Activated: {formatDate(trip.activatedAt)}
            </Text>
          </View>

          {trip.riskLevel && (
            <View style={styles.tripDetailRow}>
              <Shield size={16} color={getRiskLevelColor(trip.riskLevel)} />
              <Text style={[styles.tripDetailText, { color: getRiskLevelColor(trip.riskLevel) }]}>
                Risk Level: {trip.riskLevel.charAt(0).toUpperCase() + trip.riskLevel.slice(1)}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.emergencyContactsContainer}>
          <Text style={styles.emergencyTitle}>Emergency Contacts:</Text>
          {trip.emergencyContacts.slice(0, 2).map((contact, index) => (
            <Text key={index} style={styles.emergencyContact}>
              {contact.name} ({contact.relationship}) - {contact.phone}
            </Text>
          ))}
          {trip.emergencyContacts.length > 2 && (
            <Text style={styles.moreContacts}>
              +{trip.emergencyContacts.length - 2} more contacts
            </Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My Trips</Text>
        <TouchableOpacity style={styles.addButton}>
          <Plus size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterContainer}>
        {['all', 'ongoing', 'upcoming', 'completed'].map((filterOption) => (
          <TouchableOpacity
            key={filterOption}
            style={[
              styles.filterTab,
              filter === filterOption && styles.filterTabActive
            ]}
            onPress={() => setFilter(filterOption as any)}
          >
            <Text style={[
              styles.filterText,
              filter === filterOption && styles.filterTextActive
            ]}>
              {filterOption.charAt(0).toUpperCase() + filterOption.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollView}>
        {filteredTrips.length === 0 ? (
          <View style={styles.emptyState}>
            <MapPin size={64} color="#d1d5db" />
            <Text style={styles.emptyText}>No trips found</Text>
            <Text style={styles.emptySubtext}>Start planning your next adventure!</Text>
          </View>
        ) : (
          filteredTrips.map((trip) => (
            <TripCard key={trip.touristId} trip={trip} />
          ))
        )}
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
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#111827',
  },
  addButton: {
    backgroundColor: '#3b82f6',
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  filterTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#e5e7eb',
    marginRight: 8,
  },
  filterTabActive: {
    backgroundColor: '#3b82f6',
  },
  filterText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6b7280',
  },
  filterTextActive: {
    color: '#fff',
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 20,
  },
  tripCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  tripHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  tripDestination: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 4,
  },
  tripMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tripDate: {
    fontSize: 14,
    color: '#6b7280',
    marginLeft: 6,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#fff',
  },
  tripDetails: {
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  detailText: {
    fontSize: 14,
    color: '#374151',
    marginLeft: 8,
  },
  incidentText: {
    fontSize: 14,
    color: '#dc2626',
    fontWeight: '500',
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981',
    marginRight: 8,
  },
  liveText: {
    fontSize: 14,
    color: '#10b981',
    fontWeight: '500',
  },
  tripName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 4,
  },
  tripId: {
    fontSize: 14,
    color: '#6b7280',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  riskIcon: {
    marginLeft: 4,
  },
  tripInfo: {
    flex: 1,
  },
  tripDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  tripDetailText: {
    fontSize: 14,
    color: '#374151',
    flex: 1,
  },
  expiredText: {
    fontSize: 12,
    color: '#ef4444',
    fontWeight: '500',
  },
  emergencyContactsContainer: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  emergencyTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  emergencyContact: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 4,
  },
  moreContacts: {
    fontSize: 12,
    color: '#3b82f6',
    fontStyle: 'italic',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#6b7280',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 16,
    color: '#9ca3af',
    marginTop: 4,
  },
});
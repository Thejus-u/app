import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Users, MapPin, Shield, TriangleAlert as AlertTriangle, Plus, Phone } from 'lucide-react-native';
// import MapView, { Marker } from 'react-native-maps'; // Disabled for Expo compatibility
import { FirebaseService } from '../../services/FirebaseService';
import { FamilyMember } from '../../types';

export default function FamilyScreen() {
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [loading, setLoading] = useState(true);

  // Mock data for demonstration
  const mockFamilyMembers: FamilyMember[] = [
    {
      id: '1',
      userId: 'user1',
      name: 'Sarah Johnson',
      currentLocation: {
        latitude: 37.7749,
        longitude: -122.4194,
        timestamp: new Date(Date.now() - 2 * 60 * 1000) // 2 minutes ago
      },
      safetyStatus: 'safe',
      lastUpdate: new Date(Date.now() - 2 * 60 * 1000),
    },
    {
      id: '2',
      userId: 'user2',
      name: 'Mike Johnson',
      currentLocation: {
        latitude: 37.7849,
        longitude: -122.4094,
        timestamp: new Date(Date.now() - 5 * 60 * 1000) // 5 minutes ago
      },
      safetyStatus: 'caution',
      lastUpdate: new Date(Date.now() - 5 * 60 * 1000),
    },
    {
      id: '3',
      userId: 'user3',
      name: 'Emma Johnson',
      currentLocation: {
        latitude: 37.7649,
        longitude: -122.4294,
        timestamp: new Date(Date.now() - 1 * 60 * 1000) // 1 minute ago
      },
      safetyStatus: 'safe',
      lastUpdate: new Date(Date.now() - 1 * 60 * 1000),
    },
  ];

  useEffect(() => {
    loadFamilyMembers();
  }, []);

  const loadFamilyMembers = async () => {
    try {
      setLoading(true);
      // For demo purposes, using mock data
      setFamilyMembers(mockFamilyMembers);
      
      // In a real app, you would load from Firebase:
      // const user = await FirebaseService.getCurrentUser();
      // if (user) {
      //   const members = await FirebaseService.getFamilyMembers(user.id);
      //   setFamilyMembers(members);
      // }
    } catch (error) {
      console.error('Error loading family members:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'safe': return '#10b981';
      case 'caution': return '#f59e0b';
      case 'danger': return '#ef4444';
      case 'sos': return '#dc2626';
      default: return '#6b7280';
    }
  };

  const getStatusIcon = (status: string) => {
    const color = getStatusColor(status);
    switch (status) {
      case 'safe': return <Shield size={20} color={color} />;
      case 'caution': return <AlertTriangle size={20} color={color} />;
      case 'danger': return <AlertTriangle size={20} color={color} />;
      case 'sos': return <AlertTriangle size={20} color={color} />;
      default: return <Shield size={20} color={color} />;
    }
  };

  const getTimeSince = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  };

  const triggerGroupSOS = () => {
    // In a real app, this would trigger SOS for all family members
    console.log('Group SOS triggered');
  };

  const FamilyMemberCard = ({ member }: { member: FamilyMember }) => (
    <View style={styles.memberCard}>
      <View style={styles.memberHeader}>
        <View style={styles.memberInfo}>
          <Text style={styles.memberName}>{member.name}</Text>
          <View style={styles.statusContainer}>
            {getStatusIcon(member.safetyStatus)}
            <Text style={[styles.statusText, { color: getStatusColor(member.safetyStatus) }]}>
              {member.safetyStatus.toUpperCase()}
            </Text>
          </View>
        </View>
        <TouchableOpacity style={styles.callButton}>
          <Phone size={20} color="#3b82f6" />
        </TouchableOpacity>
      </View>

      <View style={styles.memberDetails}>
        <View style={styles.detailRow}>
          <MapPin size={16} color="#6b7280" />
          <Text style={styles.detailText}>
            {member.currentLocation ? 'Live location available' : 'Location unavailable'}
          </Text>
        </View>
        <Text style={styles.lastUpdate}>
          Last update: {getTimeSince(member.lastUpdate)}
        </Text>
      </View>
    </View>
  );

  const renderMapView = () => {
    if (familyMembers.length === 0) return null;

    return (
      <View style={styles.mapContainer}>
        <View style={styles.mapPlaceholder}>
          <MapPin size={48} color="#6b7280" />
          <Text style={styles.mapPlaceholderText}>Map View</Text>
          <Text style={styles.mapPlaceholderSubtext}>
            Map functionality temporarily disabled
          </Text>
        </View>
      </View>
    );
  };

  const safeCount = familyMembers.filter(m => m.safetyStatus === 'safe').length;
  const totalCount = familyMembers.length;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Family Tracking</Text>
        <TouchableOpacity style={styles.addButton}>
          <Plus size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* Status Summary */}
      <View style={styles.summaryContainer}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryNumber}>{safeCount}/{totalCount}</Text>
          <Text style={styles.summaryLabel}>Members Safe</Text>
        </View>
        <TouchableOpacity style={styles.sosButton} onPress={triggerGroupSOS}>
          <AlertTriangle size={20} color="#fff" />
          <Text style={styles.sosButtonText}>Group SOS</Text>
        </TouchableOpacity>
      </View>

      {/* View Toggle */}
      <View style={styles.viewToggle}>
        <TouchableOpacity
          style={[styles.toggleButton, viewMode === 'list' && styles.toggleButtonActive]}
          onPress={() => setViewMode('list')}
        >
          <Users size={20} color={viewMode === 'list' ? '#fff' : '#6b7280'} />
          <Text style={[styles.toggleText, viewMode === 'list' && styles.toggleTextActive]}>
            List
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.toggleButton, viewMode === 'map' && styles.toggleButtonActive]}
          onPress={() => setViewMode('map')}
        >
          <MapPin size={20} color={viewMode === 'map' ? '#fff' : '#6b7280'} />
          <Text style={[styles.toggleText, viewMode === 'map' && styles.toggleTextActive]}>
            Map
          </Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {viewMode === 'map' ? (
        renderMapView()
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollView}>
          {loading ? (
            <View style={styles.centerContent}>
              <Text style={styles.loadingText}>Loading family members...</Text>
            </View>
          ) : familyMembers.length === 0 ? (
            <View style={styles.emptyState}>
              <Users size={64} color="#d1d5db" />
              <Text style={styles.emptyText}>No family members</Text>
              <Text style={styles.emptySubtext}>
                Add family members to track their safety status
              </Text>
            </View>
          ) : (
            familyMembers.map((member) => (
              <FamilyMemberCard key={member.id} member={member} />
            ))
          )}
        </ScrollView>
      )}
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
  summaryContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 16,
    alignItems: 'center',
  },
  summaryCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginRight: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  summaryNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#10b981',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 4,
  },
  sosButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#dc2626',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
  },
  sosButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 6,
  },
  viewToggle: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#e5e7eb',
    marginRight: 8,
  },
  toggleButtonActive: {
    backgroundColor: '#3b82f6',
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6b7280',
    marginLeft: 6,
  },
  toggleTextActive: {
    color: '#fff',
  },
  scrollView: {
    flex: 1,
    paddingHorizontal: 20,
  },
  memberCard: {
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
  memberHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 6,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
    marginLeft: 6,
  },
  callButton: {
    backgroundColor: '#eff6ff',
    padding: 8,
    borderRadius: 20,
  },
  memberDetails: {
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    paddingTop: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  detailText: {
    fontSize: 14,
    color: '#374151',
    marginLeft: 6,
  },
  lastUpdate: {
    fontSize: 12,
    color: '#6b7280',
  },
  mapContainer: {
    flex: 1,
    margin: 20,
    borderRadius: 12,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  map: {
    flex: 1,
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    fontSize: 16,
    color: '#6b7280',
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
    textAlign: 'center',
  },
  mapPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    backgroundColor: '#f9fafb',
    borderRadius: 12,
  },
  mapPlaceholderText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#374151',
    marginTop: 12,
  },
  mapPlaceholderSubtext: {
    fontSize: 14,
    color: '#6b7280',
    marginTop: 4,
    textAlign: 'center',
  },
});
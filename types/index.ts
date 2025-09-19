export interface User {
  id: string;
  email: string;
  name: string;
  phone: string;
  emergencyContacts: EmergencyContact[];
  touristMasterId: string;
  createdAt: Date;
}

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  relationship: string;
  isPrimary: boolean;
}

export interface Trip {
  id: string;
  userId: string;
  qrId: string;
  destination: string;
  startDate: Date;
  endDate: Date;
  status: 'upcoming' | 'ongoing' | 'completed';
  safetyScore: number;
  currentLocation?: Location;
  dangerZones: DangerZone[];
  incidents: Incident[];
  groupMembers: string[];
}

export interface Location {
  latitude: number;
  longitude: number;
  timestamp: Date;
}

export interface DangerZone {
  id: string;
  name: string;
  coordinates: Location;
  radius: number;
  riskLevel: 'low' | 'medium' | 'high';
  description: string;
}

export interface Alert {
  id: string;
  tripId: string;
  type: 'geo-fence' | 'weather' | 'security' | 'emergency';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  timestamp: Date;
  isRead: boolean;
}

export interface Incident {
  id: string;
  tripId: string;
  type: 'sos' | 'emergency' | 'accident' | 'theft';
  description: string;
  location: Location;
  timestamp: Date;
  status: 'open' | 'resolved';
  authorityResponse?: string;
}

export interface FamilyMember {
  id: string;
  userId: string;
  name: string;
  currentLocation?: Location;
  safetyStatus: 'safe' | 'caution' | 'danger' | 'sos';
  lastUpdate: Date;
}
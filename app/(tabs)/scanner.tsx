import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CameraView, useCameraPermissions } from 'expo-camera';

import { QrCode, CheckCircle, XCircle, Camera as CameraIcon, Loader } from 'lucide-react-native';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE_URL = 'http://192.168.1.21:4000'; // Backend server URL

type TouristData = {
  touristId: string;
  name: string;
  checkIn: string;
  checkOut: string;
  emergencyContacts: any[];
  activatedAt: string;
  status: string;
};

type VerificationResult = {
  success: boolean;
  message: string;
  touristData?: TouristData;
};
export default function ScannerScreen() {
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scanned, setScanned] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [activating, setActivating] = useState(false);
  const [verificationResult, setVerificationResult] = useState<VerificationResult | null>(null);
  const cameraRef = useRef<CameraView | null>(null);
  
  const [permission, requestPermission] = useCameraPermissions();

  useEffect(() => {
    if (permission) {
      setHasPermission(permission.granted);
    }
  }, [permission]);

  const startScanning = () => {
    setScanning(true);
    setScanned(false);
    setVerificationResult(null);
  };

  const stopScanning = () => setScanning(false);

  const handleBarCodeScanned = async ({ data }: { data: string }) => {
    if (scanned) return;
    setScanned(true);
    setScanning(false);
    setActivating(true);

    try {
      const result = await verifyAndActivateTrip(data);
      setVerificationResult(result);
    } catch {
      setVerificationResult({
        success: false,
        message: 'Failed to verify QR code. Please try again.',
      });
    } finally {
      setActivating(false);
    }
  };

  const verifyAndActivateTrip = async (qrData: string): Promise<VerificationResult> => {
    let qrInfo: any;
    try {
      qrInfo = JSON.parse(qrData);
    } catch {
      return { success: false, message: 'Invalid QR code format' };
    }

    if (!qrInfo.type || qrInfo.type !== 'tourist_activation') {
      return { success: false, message: 'Invalid QR code' };
    }

    let currentLocation: { latitude: number; longitude: number } | null = null;
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === 'granted') {
      const location = await Location.getCurrentPositionAsync({});
      currentLocation = {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
      };
    }

    try {
      console.log('Attempting to activate trip:', {
        touristId: qrInfo.touristId,
        activationToken: qrInfo.activationToken?.substring(0, 10) + '...',
        location: currentLocation,
        apiUrl: `${API_BASE_URL}/api/tourists/activate`
      });

      const response = await fetch(`${API_BASE_URL}/api/tourists/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          touristId: qrInfo.touristId,
          activationToken: qrInfo.activationToken,
          location: currentLocation,
        }),
      });

      console.log('Response status:', response.status);
      const result = await response.json();
      console.log('Response result:', result);

      if (response.ok && result.success) {
        const tripData: TouristData = {
          touristId: qrInfo.touristId,
          name: qrInfo.name,
          checkIn: qrInfo.checkIn,
          checkOut: qrInfo.checkOut,
          emergencyContacts: qrInfo.emergencyContacts,
          activatedAt: result.activatedAt,
          status: 'active',
        };
        await saveTripData(tripData);
        return { success: true, message: 'Trip successfully activated!', touristData: tripData };
      }

      return { success: false, message: result.error || 'Activation failed' };
    } catch (error) {
      console.error('Network error details:', error);
      
      // Provide more specific error messages
      if (error instanceof Error && error.message === 'Network request failed') {
        return { 
          success: false, 
          message: 'Cannot connect to server. Please ensure the backend server is running on localhost:4000' 
        };
      }
      
      return { 
        success: false, 
        message: `Network error: ${error instanceof Error ? error.message : 'Unknown error'}` 
      };
    }
  };

  const saveTripData = async (tripData: TouristData) => {
    try {
      const existingTrips = await AsyncStorage.getItem('activatedTrips');
      const trips = existingTrips ? JSON.parse(existingTrips) : [];
      const existingIndex = trips.findIndex((t: any) => t.touristId === tripData.touristId);
      if (existingIndex >= 0) trips[existingIndex] = tripData;
      else trips.push(tripData);
      await AsyncStorage.setItem('activatedTrips', JSON.stringify(trips));
    } catch (error) {
      console.error('Error saving trip data:', error);
    }
  };

  // Permission states
  if (hasPermission === null) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <Text style={styles.message}>Requesting camera permission...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (hasPermission === false) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <CameraIcon size={64} color="#d1d5db" />
          <Text style={styles.title}>Camera Access Required</Text>
          <Text style={styles.message}>Please grant camera permission to scan QR codes.</Text>
          <TouchableOpacity
            style={styles.permissionButton}
            onPress={() => {
              requestPermission();
            }}
          >
            <Text style={styles.permissionButtonText}>Grant Permission</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Trip Scanner</Text>
        <Text style={styles.subtitle}>Scan QR codes to activate trips</Text>
      </View>

      {scanning && !scanned ? (
        <View style={styles.cameraContainer}>
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFillObject}
            facing="back"
            onBarcodeScanned={handleBarCodeScanned}
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128'] }}
          />
          <View style={styles.scannerOverlay}>
            <View style={styles.scannerFrame} />
            <Text style={styles.scannerText}>Position the QR code within the frame</Text>
            <TouchableOpacity style={styles.cancelButton} onPress={stopScanning}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <ScrollView style={styles.content}>
          {activating ? (
            <View style={styles.resultContainer}>
              <Loader size={80} color="#3b82f6" />
              <Text style={styles.resultTitle}>Activating Trip...</Text>
              <Text style={styles.resultMessage}>Please wait...</Text>
            </View>
          ) : verificationResult ? (
            <View style={styles.resultContainer}>
              {verificationResult.success ? (
                <>
                  <CheckCircle size={80} color="#10b981" />
                  <Text style={styles.resultTitle}>Trip Activated!</Text>
                  {verificationResult.touristData && (
                    <View style={styles.tripDetails}>
                      <Text style={styles.tripDetailText}>
                        Welcome, {verificationResult.touristData.name}!
                      </Text>
                      <Text style={styles.tripDetailText}>
                        Trip Period:{' '}
                        {new Date(verificationResult.touristData.checkIn).toLocaleDateString()} -{' '}
                        {new Date(verificationResult.touristData.checkOut).toLocaleDateString()}
                      </Text>
                      <Text style={styles.tripDetailText}>Status: Active & Tracked</Text>
                    </View>
                  )}
                </>
              ) : (
                <>
                  <XCircle size={80} color="#ef4444" />
                  <Text style={styles.resultTitle}>Activation Failed</Text>
                </>
              )}
              <Text style={styles.resultMessage}>{verificationResult.message}</Text>
              <TouchableOpacity style={styles.scanAgainButton} onPress={startScanning}>
                <Text style={styles.scanAgainButtonText}>Scan Another Code</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.initialState}>
              <QrCode size={120} color="#3b82f6" />
              <Text style={styles.initialTitle}>Ready to Scan</Text>
              <Text style={styles.initialMessage}>
                Scan QR codes from authorities to activate your trip.
              </Text>
              <TouchableOpacity style={styles.scanButton} onPress={startScanning}>
                <CameraIcon size={24} color="#fff" />
                <Text style={styles.scanButtonText}>Start Scanning</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.instructionsContainer}>
            <Text style={styles.instructionsTitle}>How to use:</Text>
            <Text style={styles.instructionItem}>• Obtain QR code from authorized personnel</Text>
            <Text style={styles.instructionItem}>• Position code within the scanner frame</Text>
            <Text style={styles.instructionItem}>• Wait for automatic verification</Text>
            <Text style={styles.instructionItem}>• Your trip will be activated upon success</Text>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  header: { padding: 20, alignItems: 'center' },
  title: { fontSize: 28, fontWeight: 'bold', color: '#111827', marginBottom: 4 },
  subtitle: { fontSize: 16, color: '#6b7280', textAlign: 'center' },
  centerContent: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  message: { fontSize: 16, color: '#6b7280', textAlign: 'center', marginBottom: 20 },
  permissionButton: { backgroundColor: '#3b82f6', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  permissionButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  scannerOverlay: { 
    position: 'absolute', 
    top: 0, 
    left: 0, 
    right: 0, 
    bottom: 0, 
    backgroundColor: 'rgba(0,0,0,0.6)', 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  scannerFrame: { width: 250, height: 250, borderWidth: 2, borderColor: '#fff', borderRadius: 12, backgroundColor: 'transparent' },
  scannerText: { color: '#fff', fontSize: 16, textAlign: 'center', marginTop: 20, paddingHorizontal: 20 },
  cancelButton: { backgroundColor: '#dc2626', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8, marginTop: 40 },
  cancelButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  cameraContainer: { flex: 1, position: 'relative' },
  content: { flex: 1, padding: 20 },
  resultContainer: { alignItems: 'center', padding: 40, backgroundColor: '#fff', borderRadius: 16, marginBottom: 20 },
  resultTitle: { fontSize: 24, fontWeight: 'bold', color: '#111827', marginTop: 16, marginBottom: 8 },
  resultMessage: { fontSize: 16, color: '#6b7280', textAlign: 'center', marginBottom: 24 },
  scanAgainButton: { backgroundColor: '#3b82f6', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  scanAgainButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  initialState: { alignItems: 'center', padding: 40, backgroundColor: '#fff', borderRadius: 16, marginBottom: 20 },
  initialTitle: { fontSize: 24, fontWeight: 'bold', color: '#111827', marginTop: 16, marginBottom: 8 },
  initialMessage: { fontSize: 16, color: '#6b7280', textAlign: 'center', marginBottom: 24 },
  scanButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#3b82f6', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  scanButtonText: { color: '#fff', fontSize: 16, fontWeight: '600', marginLeft: 8 },
  instructionsContainer: { backgroundColor: '#fff', borderRadius: 12, padding: 20 },
  instructionsTitle: { fontSize: 18, fontWeight: 'bold', color: '#111827', marginBottom: 12 },
  instructionItem: { fontSize: 14, color: '#6b7280', marginBottom: 8 },
  tripDetails: { backgroundColor: '#f0f9ff', padding: 16, borderRadius: 8, marginVertical: 16, width: '100%' },
  tripDetailText: { fontSize: 14, color: '#1e40af', marginBottom: 4, textAlign: 'center', fontWeight: '500' },
});

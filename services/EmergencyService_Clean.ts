import * as SMS from 'expo-sms';
import { LocationService } from './LocationService';

interface EmergencyContact {
  name: string;
  phone: string;
  relationship: string;
}

export class EmergencyService {
  // Manual SOS trigger
  static async triggerSOS(touristId: string, emergencyContacts?: EmergencyContact[]): Promise<boolean> {
    try {
      console.log('🚨 Triggering manual SOS for tourist:', touristId);
      
      const location = await LocationService.getCurrentLocation();
      
      // Send via WebSocket to authorities
      await LocationService.sendSOSAlert(touristId, 'manual', 'Emergency assistance required - Manual SOS triggered');
      
      // Send SMS to emergency contacts
      if (emergencyContacts && emergencyContacts.length > 0) {
        await this.sendEmergencySMS(emergencyContacts, location);
      }

      console.log('✅ Manual SOS sent successfully');
      return true;
    } catch (error) {
      console.error('❌ Manual SOS failed:', error);
      return false;
    }
  }

  // Voice-activated SOS (simplified version)
  static async voiceActivatedSOS(touristId: string): Promise<boolean> {
    try {
      console.log('🎤 Voice-activated SOS triggered for tourist:', touristId);
      
      const location = await LocationService.getCurrentLocation();
      
      // Send via WebSocket
      await LocationService.sendSOSAlert(
        touristId, 
        'voice', 
        'Voice-activated emergency alert'
      );

      console.log('✅ Voice SOS sent successfully');
      return true;
    } catch (error) {
      console.error('❌ Voice SOS failed:', error);
      return false;
    }
  }

  // Automatic SOS (triggered by dangerous conditions)
  static async automaticSOS(touristId: string, trigger: string): Promise<boolean> {
    try {
      console.log('🤖 Triggering automatic SOS for tourist:', touristId, 'Trigger:', trigger);
      
      await LocationService.sendSOSAlert(touristId, 'automatic', `Automatic emergency alert: ${trigger}`);

      console.log('✅ Automatic SOS sent successfully');
      return true;
    } catch (error) {
      console.error('❌ Automatic SOS failed:', error);
      return false;
    }
  }

  // Send SMS to emergency contacts
  private static async sendEmergencySMS(contacts: EmergencyContact[], location: any): Promise<void> {
    try {
      const isAvailable = await SMS.isAvailableAsync();
      if (!isAvailable) {
        console.warn('SMS not available on this device');
        return;
      }

      const locationText = `Lat: ${location.latitude.toFixed(6)}, Lng: ${location.longitude.toFixed(6)}`;
      const message = `🚨 EMERGENCY ALERT 🚨\n\nI need immediate assistance!\n\nLocation: ${locationText}\n\nTime: ${new Date().toLocaleString()}\n\nThis is an automated emergency message from TravelShield app.`;

      const phoneNumbers = contacts.map(contact => contact.phone);

      const result = await SMS.sendSMSAsync(phoneNumbers, message);
      
      if (result.result === 'sent') {
        console.log('✅ Emergency SMS sent to contacts');
      } else {
        console.warn('⚠️ SMS sending was cancelled or failed');
      }
    } catch (error) {
      console.error('❌ Failed to send emergency SMS:', error);
    }
  }

  // Test emergency system
  static async testEmergencySystem(touristId: string): Promise<boolean> {
    try {
      console.log('🧪 Testing emergency system for tourist:', touristId);
      
      // Test location services
      const location = await LocationService.getCurrentLocation();
      console.log('✅ Location service working:', location);
      
      return true;
    } catch (error) {
      console.error('❌ Emergency system test failed:', error);
      return false;
    }
  }
}
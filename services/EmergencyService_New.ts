import * as SMS from 'expo-sms';
import { LocationService } from './LocationService';

interface EmergencyContact {
  name: string;
  phone: string;
  relationship: string;
}

export class EmergencyService {
  // Manual SOS trigger
  static async triggerManualSOS(touristId: string, emergencyContacts: EmergencyContact[]) {
    try {
      console.log('🚨 Manual SOS triggered');
      
      // Get current location
      const location = await LocationService.getCurrentLocation();
      
      // Send SOS alert via WebSocket
      const success = await LocationService.sendSOSAlert(touristId, 'manual');
      
      if (success) {
        // Send SMS to emergency contacts
        await this.sendEmergencySMS(emergencyContacts, location);
        
        return { success: true, message: 'SOS alert sent successfully' };
      } else {
        return { success: false, message: 'Failed to send SOS alert' };
      }
    } catch (error) {
      console.error('Error triggering manual SOS:', error);
      return { success: false, message: 'SOS activation failed' };
    }
  }

  // Voice SOS trigger (simulated)
  static async triggerVoiceSOS(touristId: string, emergencyContacts: EmergencyContact[], detectedWord: string) {
    try {
      console.log(`🚨 Voice SOS triggered - detected: "${detectedWord}"`);
      
      // Get current location
      const location = await LocationService.getCurrentLocation();
      
      // Send SOS alert via WebSocket
      const success = await LocationService.sendSOSAlert(
        touristId, 
        'voice', 
        `Voice emergency detected: "${detectedWord}"`
      );
      
      if (success) {
        // Send SMS to emergency contacts
        await this.sendEmergencySMS(emergencyContacts, location, `Voice emergency detected`);
        
        return { success: true, message: 'Voice SOS alert sent successfully' };
      } else {
        return { success: false, message: 'Failed to send voice SOS alert' };
      }
    } catch (error) {
      console.error('Error triggering voice SOS:', error);
      return { success: false, message: 'Voice SOS activation failed' };
    }
  }

  // Automatic SOS trigger
  static async triggerAutomaticSOS(
    touristId: string, 
    emergencyContacts: EmergencyContact[], 
    reason: string
  ) {
    try {
      console.log(`🚨 Automatic SOS triggered - reason: ${reason}`);
      
      // Get current location
      const location = await LocationService.getCurrentLocation();
      
      // Send SOS alert via WebSocket
      const success = await LocationService.sendSOSAlert(
        touristId, 
        'automatic', 
        `Automatic emergency alert: ${reason}`
      );
      
      if (success) {
        // Send SMS to emergency contacts
        await this.sendEmergencySMS(emergencyContacts, location, reason);
        
        return { success: true, message: 'Automatic SOS alert sent successfully' };
      } else {
        return { success: false, message: 'Failed to send automatic SOS alert' };
      }
    } catch (error) {
      console.error('Error triggering automatic SOS:', error);
      return { success: false, message: 'Automatic SOS activation failed' };
    }
  }

  // Send emergency SMS to contacts
  private static async sendEmergencySMS(
    emergencyContacts: EmergencyContact[], 
    location: any, 
    additionalInfo?: string
  ) {
    try {
      const isAvailable = await SMS.isAvailableAsync();
      if (!isAvailable) {
        console.log('SMS not available on this device');
        return;
      }

      const locationUrl = `https://maps.google.com/maps?q=${location.latitude},${location.longitude}`;
      const timestamp = new Date().toLocaleString();
      
      let message = `🚨 EMERGENCY ALERT 🚨\n\n`;
      message += `I need immediate assistance!\n\n`;
      if (additionalInfo) {
        message += `Reason: ${additionalInfo}\n\n`;
      }
      message += `Location: ${locationUrl}\n`;
      message += `Time: ${timestamp}\n\n`;
      message += `Please contact emergency services if you cannot reach me immediately.\n\n`;
      message += `This is an automated emergency message from TravelShield.`;

      const phoneNumbers = emergencyContacts.map(contact => contact.phone);

      await SMS.sendSMSAsync(phoneNumbers, message);
      console.log('📱 Emergency SMS sent to contacts');
    } catch (error) {
      console.error('Error sending emergency SMS:', error);
    }
  }
}
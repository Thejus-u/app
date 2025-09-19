// Use dynamic requires so the app still runs if Expo notification packages are not installed.
let Constants: any = { isDevice: true };
let Notifications: any = null;
try {
  // eslint-disable-next-line global-require
  Constants = require('expo-constants');
} catch (e) {
  // Not running in Expo environment - keep default Constants
}

try {
  // eslint-disable-next-line global-require
  Notifications = require('expo-notifications');
} catch (e) {
  Notifications = null;
}

import { Platform } from 'react-native';
import { FirebaseService } from './FirebaseService';

export class NotificationsService {
  static async registerForPushNotificationsAsync(userId?: string) {
    try {
      if (!Notifications) {
        console.warn('expo-notifications not available; skipping push registration');
        return null;
      }

      if (!Constants || !Constants.isDevice) {
        console.warn('Must use physical device for Push Notifications');
        return null;
      }

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }
      if (finalStatus !== 'granted') {
        console.warn('Failed to get push token for push notification!');
        return null;
      }

      const tokenData = await Notifications.getExpoPushTokenAsync();
      const token = tokenData?.data;

      // Register token with backend
      if (token) {
        await FirebaseService.registerDeviceToken(token, 'tourist', userId);
      }

      // Android specific channel
      if (Platform.OS === 'android' && Notifications.setNotificationChannelAsync) {
        Notifications.setNotificationChannelAsync('default', {
          name: 'default',
          importance: Notifications.AndroidImportance?.MAX || 5,
        });
      }

      return token;
    } catch (err) {
      console.error('Error registering for push notifications:', err);
      return null;
    }
  }
}

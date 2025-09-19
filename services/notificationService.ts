import { Alert, Vibration } from 'react-native';

export interface AdminAlertData {
  alertId: string;
  userId: string;
  userName: string;
  zoneName: string;
  dangerLevel: string;
  location: {
    latitude: number;
    longitude: number;
  };
  timestamp: string;
  status: 'active' | 'acknowledged' | 'resolved';
}

class NotificationService {
  private static instance: NotificationService;

  private constructor() {}

  static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  async sendDangerZoneAlert(
    userId: string,
    zoneName: string,
    dangerLevel: string
  ): Promise<void> {
    const title = '🚨 DANGER ZONE ALERT';
    const body = `You have entered a ${dangerLevel} danger zone: ${zoneName}`;

    Alert.alert(title, body);
    Vibration.vibrate([0, 500, 200, 500]);

    console.log(`Alert sent to user ${userId}`);
  }

  async sendAdminAlert(
    userName: string,
    zoneName: string,
    dangerLevel: string,
    location: { latitude: number; longitude: number }
  ): Promise<void> {
    const title = '⚠️ USER IN DANGER ZONE';
    const body = `User ${userName} has entered ${dangerLevel} danger zone: ${zoneName}`;

    Alert.alert(title, body);
    Vibration.vibrate([0, 250, 250, 250]);

    console.log(`Admin alert for user ${userName}`);
  }

  async sendSimultaneousAlerts(
    userId: string,
    userName: string,
    zoneName: string,
    dangerLevel: string,
    location: { latitude: number; longitude: number }
  ): Promise<void> {
    await this.sendDangerZoneAlert(userId, zoneName, dangerLevel);
    await this.sendAdminAlert(userName, zoneName, dangerLevel, location);
  }

  async sendSystemNotification(
    title: string,
    message: string,
    type: 'info' | 'warning' | 'error' = 'info'
  ): Promise<void> {
    const icon = type === 'error' ? '❌' : type === 'warning' ? '⚠️' : 'ℹ️';
    const notificationTitle = `${icon} ${title}`;

    Alert.alert(notificationTitle, message);
    Vibration.vibrate([0, 200, 100, 200]);

    console.log(`System notification sent: ${title} - ${message}`);
  }
}

export default NotificationService;

import Constants from 'expo-constants';
import io from 'socket.io-client';

type SocketType = ReturnType<typeof io>;

export interface RealTimeAlert {
  id: string;
  type: 'geofence' | 'system' | 'admin';
  message: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  userId?: string;
  userName?: string;
  zoneName?: string;
  location?: {
    latitude: number;
    longitude: number;
  };
  timestamp: string;
}

export interface RealTimeStats {
  activeUsers: number;
  totalAlerts: number;
  alertsToday: number;
  systemHealth: 'good' | 'warning' | 'critical';
}

class RealTimeService {
  private socket: SocketType | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000;

  // Event listeners
  private alertListeners: ((alert: RealTimeAlert) => void)[] = [];
  private statsListeners: ((stats: RealTimeStats) => void)[] = [];
  private connectionListeners: ((connected: boolean) => void)[] = [];

  constructor() {
    this.connect();
  }

  private async connect() {
    try {
      // Candidate server URLs to try (in order).
      // Include the Expo packager/debugger host IP when available so a physical device can reach the dev machine.
      const expoHost = (() => {
        try {
          const dbg = (Constants?.manifest && (Constants.manifest as any).debuggerHost) || (Constants?.expoConfig && (Constants.expoConfig as any).debuggerHost) || '';
          if (dbg && typeof dbg === 'string') return dbg.split(':')[0];
        } catch (e) {
          // ignore
        }
        return '';
      })();

      const candidates = __DEV__
        ? [
            'http://172.20.10.3:3001',         // fallback: known dev host IP (physical device)
            `http://${expoHost}:3001`,         // Expo debug host -> dev machine (physical device)
            'http://localhost:3001',            // local machine (simulators)
            'http://127.0.0.1:3001',            // localhost loopback
            'http://10.0.2.2:3001',             // Android emulator (AVD)
          ].filter(Boolean)
        : [
            'http://172.20.10.3:3001',          // phone hotspot IP used earlier
            'http://127.0.0.1:3001',
            'http://10.0.2.2:3001'
          ];

      const reachable = await this.findReachableServer(candidates);
      if (!reachable) {
        console.warn('No reachable Socket.IO server found from candidates:', candidates);
        // fall back to first candidate so Socket.IO can attempt networking
        this.createSocket(candidates[0]);
        return;
      }

      this.createSocket(reachable);

    } catch (error) {
      console.error('Failed to probe server URLs:', error);
      this.handleReconnect();
    }
  }

  // Probe a list of candidate urls with a lightweight fetch to /api/health
  private async findReachableServer(candidates: string[], timeout = 3000): Promise<string | null> {
    for (const url of candidates) {
      try {
        const healthUrl = `${url.replace(/\/$/, '')}/api/health`;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout);
        const res = await fetch(healthUrl, { method: 'GET', signal: controller.signal });
        clearTimeout(timer);
        if (res && res.ok) {
          console.log('Reachable server detected:', url);
          return url;
        }
      } catch (e) {
        console.log('Server not reachable at', url, '->', e && (e as Error).message);
      }
    }
    return null;
  }

  // Create the Socket.IO client given the final chosen server URL
  private createSocket(serverUrl: string) {
    try {
      console.log('Connecting to Socket.IO server:', serverUrl);
      this.socket = io(serverUrl, {
        transports: ['polling', 'websocket'], // prefer polling first for RN
        timeout: 20000,
        forceNew: true,
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        randomizationFactor: 0.5,
        upgrade: true,
        rememberUpgrade: true,
        jsonp: false,
        forceJSONP: false
      });

      console.log('🔌 Socket.IO client created with config:', {
        serverUrl,
        transports: ['websocket', 'polling'],
        timeout: 20000,
        forceNew: true,
        reconnection: true,
        reconnectionAttempts: 5
      });

      this.setupEventListeners();
    } catch (error) {
      console.error('Failed to create socket connection:', error);
      this.handleReconnect();
    }
  }

  private setupEventListeners() {
    if (!this.socket) return;

    // Connection events
    this.socket.on('connect', () => {
      console.log('✅ Real-time service connected successfully');
      this.reconnectAttempts = 0;
      this.notifyConnectionListeners(true);
      // Join user/admin rooms if available
      try {
        // Defer import to avoid circular dependency issues
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const AsyncStorage = require('@react-native-async-storage/async-storage').default;
        AsyncStorage.getItem('userId').then((userId: string | null) => {
          if (userId) {
            this.socket?.emit('join_user_room', userId);
            console.log('Joined user room for', userId);
          }
        }).catch(() => {});

        AsyncStorage.getItem('userRole').then((role: string | null) => {
          if (role === 'admin') {
            this.socket?.emit('join_admin_room');
            console.log('Joined admin room');
          }
        }).catch(() => {});
      } catch (err) {
        // best-effort
      }
    });

    this.socket.on('disconnect', (reason: string) => {
      console.log('❌ Real-time service disconnected:', reason);
      this.notifyConnectionListeners(false);
      if (reason === 'io server disconnect') {
        // Server disconnected us, try to reconnect
        this.handleReconnect();
      }
    });

    this.socket.on('connect_error', (error: Error) => {
      console.error('🔌 Socket.IO connection error:', error);
      console.error('🔌 Error details:', {
        message: error.message,
        name: error.name,
        stack: error.stack
      });
      // Let Socket.IO handle reconnection automatically
    });

    this.socket.on('reconnect', (attemptNumber: number) => {
      console.log(`Real-time service reconnected after ${attemptNumber} attempts`);
      this.reconnectAttempts = 0;
      this.notifyConnectionListeners(true);
    });

    this.socket.on('reconnect_error', (error: Error) => {
      console.error('Real-time reconnection failed:', error);
      // Don't show this error to user as it's handled by Socket.IO
    });

    this.socket.on('reconnect_failed', () => {
      console.error('Real-time service failed to reconnect after all attempts');
      console.log('Please check your internet connection and server status');
      this.notifyConnectionListeners(false);
    });

    // Alert events
    this.socket.on('new_alert', (alert: RealTimeAlert) => {
      console.log('Received real-time alert:', alert);
      this.notifyAlertListeners(alert);
    });

    this.socket.on('alert_update', (alert: RealTimeAlert) => {
      console.log('Alert updated:', alert);
      this.notifyAlertListeners(alert);
    });

    // Stats events
    this.socket.on('stats_update', (stats: RealTimeStats) => {
      console.log('Stats updated:', stats);
      this.notifyStatsListeners(stats);
    });

    // System events
    this.socket.on('system_notification', (notification: any) => {
      console.log('System notification:', notification);
      // Handle system notifications
    });
  }

  private handleReconnect() {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);

      setTimeout(() => {
        this.connect();
      }, this.reconnectDelay * this.reconnectAttempts);
    } else {
      console.error('Max reconnection attempts reached');
    }
  }

  // Public methods
  public sendAlert(alert: RealTimeAlert) {
    if (this.socket?.connected) {
      this.socket.emit('send_alert', alert);
    } else {
      console.warn('Socket not connected, cannot send alert');
    }
  }

  public updateAlertStatus(alertId: string, status: string) {
    if (this.socket?.connected) {
      this.socket.emit('update_alert_status', { alertId, status });
    } else {
      console.warn('Socket not connected, cannot update alert status');
    }
  }

  public requestStatsUpdate() {
    if (this.socket?.connected) {
      this.socket.emit('request_stats');
    } else {
      console.warn('Socket not connected, cannot request stats update');
    }
  }

  public isConnected(): boolean {
    return this.socket?.connected || false;
  }

  public getConnectionStatus(): string {
    if (!this.socket) return 'disconnected';
    if (this.socket.connected) return 'connected';
    if (this.socket.disconnected) return 'disconnected';
    return 'connecting';
  }

  public disconnect() {
    if (this.socket) {
      console.log('Manually disconnecting real-time service');
      this.socket.disconnect();
    }
  }

  public reconnect() {
    if (this.socket) {
      console.log('Manually reconnecting real-time service');
      this.socket.connect();
    } else {
      this.connect();
    }
  }

  // Event listener management
  public onAlert(callback: (alert: RealTimeAlert) => void) {
    this.alertListeners.push(callback);
    return () => {
      this.alertListeners = this.alertListeners.filter(listener => listener !== callback);
    };
  }

  public onStatsUpdate(callback: (stats: RealTimeStats) => void) {
    this.statsListeners.push(callback);
    return () => {
      this.statsListeners = this.statsListeners.filter(listener => listener !== callback);
    };
  }

  public onConnectionChange(callback: (connected: boolean) => void) {
    this.connectionListeners.push(callback);
    return () => {
      this.connectionListeners = this.connectionListeners.filter(listener => listener !== callback);
    };
  }

  private notifyAlertListeners(alert: RealTimeAlert) {
    this.alertListeners.forEach(listener => {
      try {
        listener(alert);
      } catch (error) {
        console.error('Error in alert listener:', error);
      }
    });
  }

  private notifyStatsListeners(stats: RealTimeStats) {
    this.statsListeners.forEach(listener => {
      try {
        listener(stats);
      } catch (error) {
        console.error('Error in stats listener:', error);
      }
    });
  }

  private notifyConnectionListeners(connected: boolean) {
    this.connectionListeners.forEach(listener => {
      try {
        listener(connected);
      } catch (error) {
        console.error('Error in connection listener:', error);
      }
    });
  }
}

// Export singleton instance
export default new RealTimeService();
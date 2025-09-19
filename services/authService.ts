import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

// OPTIONAL: For quick testing with ngrok, set your HTTPS forwarding URL here
// e.g. set this to 'https://abcd-1234.ngrok.io' when you actually run ngrok.
// Leave empty to prefer local/dev hosts.
const NGROK_API: string = '';

interface SignupData {
  name: string;
  email: string;
  password: string;
  role: string;
}

interface AuthResponse {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export const getApiUrl = () => {
  if (NGROK_API && NGROK_API.trim()) {
    return NGROK_API.replace(/\/$/, '') + '/api';
  }

  if (__DEV__) {
    // Prefer Expo debugger host if available (physical device), otherwise fallback to known dev IP.
    try {
      const dbg = (Constants?.manifest && (Constants.manifest as any).debuggerHost) || (Constants.expoConfig && (Constants.expoConfig as any).debuggerHost) || '';
      const host = dbg ? dbg.split(':')[0] : '172.20.10.3'
      return `http://${host}:3001/api`;  // Updated to use port 3001 to match backend
    } catch (e) {
      return 'http://172.20.10.3:3001/api';  // Updated to use port 3001 to match backend
    }
  }
  return 'https://your-production-api.com/api';
};

const API_URL = getApiUrl();

// Helper: fetch with timeout. Use AbortController if available, otherwise fall back to Promise.race.
const fetchWithTimeout = async (input: RequestInfo, init?: RequestInit, timeout = 40000) => {
  if (typeof (global as any).AbortController !== 'undefined') {
    const controller = new (global as any).AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(input, { ...(init || {}), signal: controller.signal } as any);
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  // Fallback for environments without AbortController
  return Promise.race([
    fetch(input, init as any),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Network request timed out')), timeout))
  ]) as Promise<Response>;
};

const devHosts = () => {
  try {
    const dbg = (Constants?.manifest && (Constants.manifest as any).debuggerHost) || (Constants?.expoConfig && (Constants.expoConfig as any).debuggerHost) || '';
    const expoHost = dbg ? dbg.split(':')[0] : '';
    const bases = [
      NGROK_API ? NGROK_API.replace(/\/$/, '') : '',
      'http://172.20.10.3:3001',
      expoHost ? `http://${expoHost}:3001` : '',
      'http://10.0.2.2:3001',
      'http://127.0.0.1:3001',
    ];
    return bases.filter(Boolean);
  } catch (e) {
    return ['http://172.20.10.3:3001'];
  }
};

export const authService = {
  async signup(userData: SignupData): Promise<AuthResponse> {
    try {
      console.log('Attempting signup with candidate hosts');
      const candidates = [API_URL.replace(/\/$/, ''), ...devHosts().map(h => `${h}/api`)];
      for (const base of Array.from(new Set(candidates))) {
        const url = `${base}/auth/signup`.replace(/\/\/+/g, '/').replace(':/', '://');
        try {
          console.log('Trying signup URL:', url);
          const response = await fetchWithTimeout(url, {
            method: 'POST',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
            body: JSON.stringify(userData)
          }, 25000);

          console.log('Response status for', url, ':', response.status);
          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.message || `Signup failed at ${url}`);
          }
          await AsyncStorage.multiSet([['authToken', data.token], ['userRole', data.user.role], ['userId', data.user.id]]);
          console.log('Signup successful via', url);
          return data;
        } catch (err) {
          console.warn('Signup attempt failed for', base, '->', err && (err as Error).message);
          // try next candidate
        }
      }
      throw new Error('Signup failed: no reachable API endpoints');
    } catch (error: any) {
      console.error('Detailed signup error:', error);
      throw new Error(error.message || 'Network request failed');
    }
  },

  async login(email: string, password: string): Promise<AuthResponse> {
    try {
      console.log('Attempting login with candidate hosts');
      const candidates = [API_URL.replace(/\/$/, ''), ...devHosts().map(h => `${h}/api`)];
      for (const base of Array.from(new Set(candidates))) {
        const url = `${base}/auth/login`.replace(/\/\/+/g, '/').replace(':/', '://');
        try {
          console.log('Trying login URL:', url);
          const response = await fetchWithTimeout(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
          }, 25000);
          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.message || `Login failed at ${url}`);
          }
          await AsyncStorage.setItem('authToken', data.token);
          await AsyncStorage.setItem('userRole', data.user.role);
          await AsyncStorage.setItem('userId', data.user.id);
          console.log('Login successful via', url);
          return data;
        } catch (err) {
          console.warn('Login attempt failed for', base, '->', err && (err as Error).message);
          // try next
        }
      }
      throw new Error('Login failed: no reachable API endpoints');
    } catch (error: any) {
      console.error('Login error:', error);
      throw new Error(error.message || 'Network request failed');
    }
  },

  async logout(): Promise<void> {
    try {
      await AsyncStorage.multiRemove(['authToken', 'userRole']);
    } catch (error) {
      console.error('Logout error:', error);
      throw new Error('Logout failed');
    }
  }
};
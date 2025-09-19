import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { createServer } from 'http';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import adminRoutes from './routes/admin';
import authRoutes from './routes/auth';
import kycRoutes from './routes/kyc';
import trackingRoutes from './routes/tracking';
import realtimeService from './services/realtime';

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.use(cors());
app.use(express.json());

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tourist_safety_db')
  .then(() => {
    console.log('MongoDB Connected');
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const mongoose = require('mongoose');
      console.log('Mongoose connection state:', mongoose.connection.readyState);
    } catch (err) {
      // ignore
    }
  })
  .catch(err => {
    console.warn('MongoDB connection failed, continuing without database:', err.message);
    console.log('Server will run in offline mode');
  });

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/kyc', kycRoutes);
app.use('/api/tracking', trackingRoutes);
app.use('/api/admin', adminRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    server: 'Tourism Safety Backend',
    version: '1.0.0'
  });
});

// Create HTTP server
const server = createServer(app);

// Socket.IO server
const io = new Server(server, {
  cors: {
    origin: ["http://localhost:8081", "http://172.20.10.3:8081", "exp://172.20.10.3:8081", "exp://localhost:8081", "*"],
    methods: ["GET", "POST"],
    credentials: true
  },
  transports: ['polling', 'websocket'], // Support both polling and websocket
  allowEIO3: true,
  pingTimeout: 60000,
  pingInterval: 25000,
  cookie: false // Disable cookies for React Native compatibility
});

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('🔌 Client connected:', socket.id);
  console.log('🔌 Socket transport:', socket.conn.transport.name);
  console.log('🔌 Socket handshake:', socket.handshake);

  // Join user-specific room for targeted alerts
  socket.on('join_user_room', (userId: string) => {
    socket.join(`user_${userId}`);
    console.log(`👤 User ${userId} joined their room`);
  });

  // Join admin room for admin alerts
  socket.on('join_admin_room', () => {
    socket.join('admin_room');
    console.log('👨‍💼 Admin joined admin room');
  });

  // Handle alert sending
  socket.on('send_alert', (alertData: any) => {
    console.log('📢 Received alert:', alertData);

    // Send to user room
    if (alertData.userId) {
      io.to(`user_${alertData.userId}`).emit('new_alert', alertData);
    }

    // Send to admin room
    io.to('admin_room').emit('new_alert', alertData);
  });

  // Handle alert status updates
  socket.on('update_alert_status', (data: { alertId: string; status: string }) => {
    console.log('📝 Alert status update:', data);
    io.to('admin_room').emit('alert_update', data);
  });

  // Handle stats requests
  socket.on('request_stats', () => {
    console.log('📊 Stats request received');
    // Mock stats update - in a real app, this would fetch from database
    const mockStats = {
      activeUsers: Math.floor(Math.random() * 50) + 10,
      totalAlerts: Math.floor(Math.random() * 100) + 20,
      alertsToday: Math.floor(Math.random() * 20) + 5,
      systemHealth: 'good'
    };
    socket.emit('stats_update', mockStats);
    console.log('📊 Stats sent:', mockStats);
  });

  socket.on('disconnect', (reason) => {
    console.log('🔌 Client disconnected:', socket.id, 'Reason:', reason);
  });

  // Handle connection errors
  socket.on('connect_error', (error) => {
    console.error('🔌 Socket connection error:', error);
  });

  socket.on('error', (error) => {
    console.error('🔌 Socket error:', error);
  });
});

// Make the Socket.IO server available to other services
realtimeService.setRealtimeServer(io as any);

// Start server
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Socket.IO server ready`);
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
  console.log(`Server accessible at http://localhost:${PORT}`);
}).on('error', (error) => {
  console.error('Server startup error:', error);
  process.exit(1);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  // Don't exit the process, just log the error
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  // Don't exit the process, just log the error
});
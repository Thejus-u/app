const io = require('socket.io-client');

// Test Socket.IO connection
const serverUrl = 'http://localhost:5000';
console.log('Testing Socket.IO connection to:', serverUrl);

const socket = io(serverUrl, {
  transports: ['websocket', 'polling'],
  timeout: 20000,
  forceNew: true,
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 1000,
});

socket.on('connect', () => {
  console.log('✅ Socket.IO connected successfully!');
  console.log('Socket ID:', socket.id);

  // Test joining a user room
  socket.emit('join_user_room', 'test_user_123');
  console.log('Joined user room: test_user_123');

  // Test requesting stats
  socket.emit('request_stats');
  console.log('Requested stats update');

  // Disconnect after 5 seconds
  setTimeout(() => {
    console.log('Disconnecting test client...');
    socket.disconnect();
    process.exit(0);
  }, 5000);
});

socket.on('disconnect', (reason) => {
  console.log('Socket.IO disconnected:', reason);
});

socket.on('connect_error', (error) => {
  console.error('❌ Socket.IO connection error:', error.message);
  process.exit(1);
});

socket.on('stats_update', (stats) => {
  console.log('📊 Received stats update:', stats);
});

socket.on('new_alert', (alert) => {
  console.log('🚨 Received alert:', alert);
});

console.log('Waiting for connection...');
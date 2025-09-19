import { Server } from 'socket.io';

let io: Server | null = null;

export const setRealtimeServer = (server: Server) => {
  io = server;
};

export const emitToUser = (userId: string, event: string, payload: any) => {
  try {
    if (!io) return;
    io.to(`user_${userId}`).emit(event, payload);
  } catch (err) {
    console.warn('Failed to emit to user room:', err && (err as Error).message);
  }
};

export const emitToAdmins = (event: string, payload: any) => {
  try {
    if (!io) return;
    io.to('admin_room').emit(event, payload);
  } catch (err) {
    console.warn('Failed to emit to admin room:', err && (err as Error).message);
  }
};

export default {
  setRealtimeServer,
  emitToUser,
  emitToAdmins
};

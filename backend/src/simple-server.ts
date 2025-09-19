import cors from 'cors';
import express from 'express';

const app = express();
const PORT = 5001; // Changed to 5001

app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    server: 'Tourism Safety Backend',
    version: '1.0.0'
  });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
  console.log(`Server accessible at http://localhost:${PORT}`);
}).on('error', (error) => {
  console.error('Server startup error:', error);
  process.exit(1);
});
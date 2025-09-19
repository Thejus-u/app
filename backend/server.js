const express = require('express');
const app = express();
const admin = require('firebase-admin');
const path = require('path');

// Middleware
app.use(express.json());

// Initialize Firebase Admin SDK
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(
      require(path.join(__dirname, 'serviceAccountKey.json'))
    ),
    databaseURL: 'https://travelshield-69622.firebaseio.com'
  });
}
const db = admin.firestore();

// Update Tourist Location API
app.post('/api/update-location', async (req, res) => {
  try {
    const { touristId, latitude, longitude } = req.body;

    if (!touristId || latitude == null || longitude == null) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Update only latitude, longitude, and timestamp
    await db.collection('tourist_events').doc(touristId).set({
      location: {
        latitude,
        longitude
      },
      timestamp: Date.now()
    }, { merge: true });

    console.log(`Updated location for ${touristId}:`, latitude, longitude);
    return res.json({ success: true, touristId, latitude, longitude });
  } catch (error) {
    console.error('Error updating location:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/user-locations', async (req, res) => {
  try {
    const { touristId, latitude, longitude } = req.body;

    console.log('Received user location:', { touristId, latitude, longitude });

    if (!touristId || latitude === undefined || longitude === undefined) {
      console.log('Missing required fields:', { touristId, latitude, longitude });
      return res.status(400).json({ error: 'Missing required fields' });
    }

    await db.collection('user_locations').doc(touristId).set({
      touristId,
      latitude,
      longitude,
      updatedAt: new Date().toISOString()
    }, { merge: true });

    console.log('Successfully saved user location for:', touristId);
    return res.json({ success: true });
  } catch (error) {
    console.error('Error saving user location:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Start server
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

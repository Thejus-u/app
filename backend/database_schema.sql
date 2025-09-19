-- PostgreSQL Schema for Tracking Module
-- Create database
CREATE DATABASE tourism_tracking;

-- Use the database
\c tourism_tracking;

-- Create danger zones table
CREATE TABLE danger_zones (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    radius_meters INTEGER NOT NULL, -- Radius in meters for circular geofence
    danger_level VARCHAR(50) NOT NULL, -- 'low', 'medium', 'high', 'critical'
    category VARCHAR(100), -- 'crime', 'natural_disaster', 'traffic', 'health', etc.
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create user locations table
CREATE TABLE user_locations (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL, -- Reference to user from main app
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    accuracy DECIMAL(5, 2), -- GPS accuracy in meters
    speed DECIMAL(5, 2), -- Speed in m/s
    altitude DECIMAL(7, 2), -- Altitude in meters
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    device_info JSONB -- Store device information as JSON
);

-- Create geofence alerts table
CREATE TABLE geofence_alerts (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    danger_zone_id INTEGER REFERENCES danger_zones(id),
    alert_type VARCHAR(50) NOT NULL, -- 'enter', 'exit', 'nearby'
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    message TEXT,
    severity VARCHAR(50),
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better performance
CREATE INDEX idx_danger_zones_location ON danger_zones USING GIST (point(longitude, latitude));
CREATE INDEX idx_user_locations_user_id ON user_locations(user_id);
CREATE INDEX idx_user_locations_timestamp ON user_locations(timestamp);
CREATE INDEX idx_geofence_alerts_user_id ON geofence_alerts(user_id);
CREATE INDEX idx_geofence_alerts_created_at ON geofence_alerts(created_at);

-- Insert some sample danger zones
INSERT INTO danger_zones (name, description, latitude, longitude, radius_meters, danger_level, category) VALUES
('Downtown Crime Zone', 'High crime area in downtown', 40.7128, -74.0060, 500, 'high', 'crime'),
('Flood Prone Area', 'Area prone to flooding during heavy rain', 40.7589, -73.9851, 1000, 'medium', 'natural_disaster'),
('Construction Zone', 'Active construction site with safety hazards', 40.7505, -73.9934, 200, 'medium', 'construction'),
('Traffic Accident Hotspot', 'Frequent accident location', 40.7614, -73.9776, 300, 'high', 'traffic');

-- Create function to calculate distance between two points (Haversine formula)
CREATE OR REPLACE FUNCTION calculate_distance(lat1 DECIMAL, lon1 DECIMAL, lat2 DECIMAL, lon2 DECIMAL)
RETURNS DECIMAL AS $$
DECLARE
    dlat DECIMAL;
    dlon DECIMAL;
    a DECIMAL;
    c DECIMAL;
    earth_radius DECIMAL := 6371000; -- Earth radius in meters
BEGIN
    dlat := radians(lat2 - lat1);
    dlon := radians(lon2 - lon1);

    a := sin(dlat/2) * sin(dlat/2) + cos(radians(lat1)) * cos(radians(lat2)) * sin(dlon/2) * sin(dlon/2);
    c := 2 * atan2(sqrt(a), sqrt(1-a));

    RETURN earth_radius * c;
END;
$$ LANGUAGE plpgsql;

-- Create function to check if user is in danger zone
CREATE OR REPLACE FUNCTION check_geofence_alert(user_lat DECIMAL, user_lon DECIMAL, zone_id INTEGER DEFAULT NULL)
RETURNS TABLE (
    zone_id INTEGER,
    zone_name VARCHAR(255),
    distance_meters DECIMAL,
    is_in_zone BOOLEAN,
    danger_level VARCHAR(50)
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        dz.id,
        dz.name,
        calculate_distance(user_lat, user_lon, dz.latitude, dz.longitude) as distance,
        (calculate_distance(user_lat, user_lon, dz.latitude, dz.longitude) <= dz.radius_meters) as is_in_zone,
        dz.danger_level
    FROM danger_zones dz
    WHERE dz.is_active = true
    AND (zone_id IS NULL OR dz.id = zone_id)
    ORDER BY calculate_distance(user_lat, user_lon, dz.latitude, dz.longitude);
END;
$$ LANGUAGE plpgsql;
/**
 * Application Configuration
 * 
 * You can override these values using environmental variables:
 * - VITE_API_BASE_URL
 * - VITE_VIDEO_BASE_URL
 * - VITE_INFLUX_URL
 * - VITE_INFLUX_TOKEN
 */

const HOST = window.location.hostname || "localhost";

export const CONFIG = {
    // Falls back to current host:4000 for the backend API
    API_BASE_URL: import.meta.env.VITE_API_BASE_URL || `http://${HOST}:4000`,
    
    // Falls back to current host:8000 for the video server (FMS-Assessment backend)
    VIDEO_BASE_URL: import.meta.env.VITE_VIDEO_BASE_URL || `http://${HOST}:8000`,
    
    // InfluxDB Configuration
    INFLUX_URL: import.meta.env.VITE_INFLUX_URL || `http://${HOST}:8086`,
    INFLUX_TOKEN: import.meta.env.VITE_INFLUX_TOKEN || "movivo",
};

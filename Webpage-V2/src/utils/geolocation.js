// BASED ON CASA0019 Workshop 08 (Other Realities): GeoLocationService
// wrapping navigator.geolocation.watchPosition() / clearWatch().
// Added (our extension): simulate() so the app can be tested indoors.

export class GeoLocationService {
    /**
     * @param {Function} onPosition  called with { latitude, longitude, altitude, accuracy, timestamp, simulated }
     * @param {Function} onError     called with an error message
     */
    constructor(onPosition, onError) {
        this.onPosition = onPosition;
        this.onError = onError;
        this.watchId = null;
        this.simulated = false;
    }

    start() {
        if (!("geolocation" in navigator)) {
            this.onError?.("Geolocation is not supported by this browser");
            return;
        }
        // Sensor data can only be accessed through a secure connection (HTTPS)
        if (!window.isSecureContext) {
            this.onError?.("Geolocation needs HTTPS");
            return;
        }
        this.watchId = navigator.geolocation.watchPosition(
            (position) => {
                if (this.simulated) return;
                const c = position.coords;
                this.onPosition({
                    latitude: c.latitude,
                    longitude: c.longitude,
                    altitude: c.altitude,
                    accuracy: c.accuracy,
                    timestamp: position.timestamp,
                    simulated: false,
                });
            },
            (error) => this.onError?.(error.message),
            {
                enableHighAccuracy: true,
                maximumAge: 1000,
                timeout: 20000,
            }
        );
    }

    stop() {
        if (this.watchId !== null) {
            navigator.geolocation.clearWatch(this.watchId);
            this.watchId = null;
        }
    }

    // ---- our extension: simulated positions for indoor testing ----
    simulate(latitude, longitude, accuracy = 3) {
        this.simulated = true;
        this.onPosition({
            latitude, longitude, altitude: null, accuracy,
            timestamp: Date.now(), simulated: true,
        });
    }

    stopSimulating() {
        this.simulated = false;
    }
}

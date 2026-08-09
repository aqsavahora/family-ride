import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

function dotIcon(emoji, bg) {
  return L.divIcon({
    className: "map-dot-icon",
    html: `<div style="background:${bg}" class="map-dot">${emoji}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

const PICKUP_ICON = dotIcon("📍", "#276b5c");
const DROPOFF_ICON = dotIcon("🏁", "#c0433a");
const DRIVER_ICON = dotIcon("🚗", "#e2933a");

// Renders pickup, drop-off, and (once reported) the driver's live position.
// Uses raw Leaflet rather than react-leaflet to avoid extra dependency
// version pinning for what's otherwise a small map.
export default function RideMap({ pickupCoords, dropoffCoords, driverLocation, height = 260 }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef({});

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, { zoomControl: true, attributionControl: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors",
    }).addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickupCoords || !dropoffCoords) return;

    const markers = markersRef.current;

    if (!markers.pickup) {
      markers.pickup = L.marker([pickupCoords.lat, pickupCoords.lng], { icon: PICKUP_ICON })
        .addTo(map)
        .bindPopup("Pickup");
    }
    if (!markers.dropoff) {
      markers.dropoff = L.marker([dropoffCoords.lat, dropoffCoords.lng], { icon: DROPOFF_ICON })
        .addTo(map)
        .bindPopup("Drop-off");
    }

    if (driverLocation) {
      if (!markers.driver) {
        markers.driver = L.marker([driverLocation.lat, driverLocation.lng], { icon: DRIVER_ICON })
          .addTo(map)
          .bindPopup("Driver");
      } else {
        markers.driver.setLatLng([driverLocation.lat, driverLocation.lng]);
      }
    }

    const points = [
      [pickupCoords.lat, pickupCoords.lng],
      [dropoffCoords.lat, dropoffCoords.lng],
    ];
    if (driverLocation) points.push([driverLocation.lat, driverLocation.lng]);
    map.fitBounds(points, { padding: [30, 30] });
  }, [pickupCoords, dropoffCoords, driverLocation]);

  return <div ref={containerRef} style={{ height, borderRadius: 10, overflow: "hidden" }} />;
}

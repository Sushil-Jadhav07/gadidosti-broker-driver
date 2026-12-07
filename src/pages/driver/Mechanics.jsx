import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Wrench, MapPin, Phone, Navigation2, Star, Clock, RefreshCw, LocateFixed, AlertTriangle } from "lucide-react";
import { api, getToken } from "../../services/api";

// Keys match the backend's PLACES category whitelist exactly (src/constants/mechanicCategories.js)
// — free text isn't accepted, so these are the only values ever sent.
const CATEGORIES = [
  { key: "truck_repair", label: "Truck Repair" },
  { key: "heavy_vehicle_repair", label: "Heavy Vehicle" },
  { key: "diesel_engine_repair", label: "Diesel Engine" },
  { key: "truck_tyre_repair", label: "Tyre Repair" },
  { key: "roadside_assistance", label: "Roadside Assistance" },
];
const RADIUS_OPTIONS = [10, 25, 50, 100];
const DEFAULT_CATEGORY = "truck_repair";
const DEFAULT_RADIUS = 50;

function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Location is not available on this device."));
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 15000,
    });
  });
}

function MechanicCard({ mechanic }) {
  const { name, address, distanceKm, rating, reviewCount, openNow, businessStatus, openingHours, phone, internationalPhone, phoneAvailable, mapsUrl, directionsUrl, latitude, longitude } = mechanic;
  const directions = directionsUrl || mapsUrl || `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
  const callNumber = internationalPhone || phone;

  return (
    <div className="bg-white rounded-xl border border-slate-100 shadow-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold text-slate-900 text-[15px] truncate">{name}</p>
          {address && <p className="text-xs text-slate-500 mt-0.5 flex items-start gap-1"><MapPin size={12} className="flex-shrink-0 mt-0.5" />{address}</p>}
        </div>
        <span className="flex-shrink-0 text-xs font-bold text-primary bg-primary/10 px-2 py-1 rounded-full whitespace-nowrap">{distanceKm} km</span>
      </div>

      <div className="flex items-center flex-wrap gap-2 mt-2.5">
        {rating != null && (
          <span className="flex items-center gap-1 text-xs font-semibold text-amber-600">
            <Star size={12} className="fill-amber-400 text-amber-400" />
            {rating.toFixed(1)}{reviewCount != null && <span className="text-slate-400 font-normal">({reviewCount})</span>}
          </span>
        )}
        {businessStatus === "CLOSED_TEMPORARILY" ? (
          <span className="text-xs font-semibold text-red-600">Temporarily closed</span>
        ) : openNow != null ? (
          <span className={`text-xs font-semibold ${openNow ? "text-emerald-600" : "text-red-600"}`}>{openNow ? "Open now" : "Closed now"}</span>
        ) : null}
      </div>

      {openingHours && openingHours.length > 0 && (
        <p className="text-[11px] text-slate-400 mt-1.5 flex items-start gap-1"><Clock size={11} className="flex-shrink-0 mt-0.5" />{openingHours[0]}</p>
      )}

      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100">
        {phoneAvailable ? (
          <a href={`tel:${callNumber}`} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-colors">
            <Phone size={13} /> Call
          </a>
        ) : (
          <span className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-100 text-slate-400 text-xs font-semibold">No phone listed</span>
        )}
        <a href={directions} target="_blank" rel="noreferrer" className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold hover:border-primary hover:text-primary transition-colors">
          <Navigation2 size={13} /> Directions
        </a>
      </div>
    </div>
  );
}

export default function Mechanics() {
  const [searchParams] = useSearchParams();
  const initialCategory = CATEGORIES.some((c) => c.key === searchParams.get("category")) ? searchParams.get("category") : DEFAULT_CATEGORY;

  const [category, setCategory] = useState(initialCategory);
  const [radiusKm, setRadiusKm] = useState(DEFAULT_RADIUS);
  const [coords, setCoords] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const requestId = useRef(0);

  const search = useCallback(async (cat, radius) => {
    const thisRequest = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      let position = coords;
      if (!position) {
        try {
          const fix = await getCurrentPosition();
          position = { lat: fix.coords.latitude, lng: fix.coords.longitude };
        } catch {
          if (thisRequest === requestId.current) {
            setError("Enable location access to find mechanics near you.");
            setLoading(false);
          }
          return;
        }
        if (thisRequest === requestId.current) setCoords(position);
      }

      const query = new URLSearchParams({
        latitude: String(position.lat),
        longitude: String(position.lng),
        radius_km: String(radius),
        category: cat,
      });
      const response = await api.get(`/api/mechanics/nearby?${query.toString()}`, getToken());
      if (thisRequest !== requestId.current) return;
      if (response.success) {
        setResult(response.data);
      } else {
        setError(response.message || "Could not search for mechanics right now.");
      }
    } catch {
      if (thisRequest === requestId.current) setError("Network error — could not search for mechanics.");
    } finally {
      if (thisRequest === requestId.current) setLoading(false);
    }
  }, [coords]);

  // One search on mount with whatever category the page was opened with (e.g. from the
  // breakdown banner's "Find a mechanic" link) — every later search is an explicit tap
  // (category/radius button or Refresh), never automatic, per the rate-limit guidance in
  // docs/MECHANIC_DISCOVERY_FLUTTER_GUIDE.md (10 searches/minute, billed per call).
  useEffect(() => {
    search(initialCategory, DEFAULT_RADIUS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCategoryChange = (key) => {
    if (loading || key === category) return;
    setCategory(key);
    search(key, radiusKm);
  };

  const handleRadiusChange = (km) => {
    if (loading || km === radiusKm) return;
    setRadiusKm(km);
    search(category, km);
  };

  const handleRefresh = () => {
    if (loading) return;
    setCoords(null); // force a fresh GPS fix, not the last one used
    search(category, radiusKm);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-100 shadow-card p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center flex-shrink-0">
              <Wrench size={18} className="text-amber-600" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Nearby Mechanics</h1>
              <p className="text-xs text-slate-400">Find a workshop near your current location</p>
            </div>
          </div>
          <button
            onClick={handleRefresh}
            disabled={loading}
            className="w-9 h-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-primary hover:text-primary disabled:opacity-40 transition-colors flex-shrink-0"
            title="Refresh"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              onClick={() => handleCategoryChange(c.key)}
              disabled={loading}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors disabled:opacity-50 ${
                category === c.key ? "bg-primary text-white border-primary" : "bg-white text-slate-600 border-slate-200 hover:border-primary hover:text-primary"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="mt-2.5 flex items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mr-1">Radius</span>
          {RADIUS_OPTIONS.map((km) => (
            <button
              key={km}
              onClick={() => handleRadiusChange(km)}
              disabled={loading}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors disabled:opacity-50 ${
                radiusKm === km ? "bg-slate-800 text-white border-slate-800" : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
              }`}
            >
              {km} km
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-12 flex flex-col items-center gap-3 text-slate-400">
          <div className="w-7 h-7 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
          <p className="text-sm">Finding mechanics near you...</p>
        </div>
      )}

      {!loading && error && (
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-8 text-center">
          <AlertTriangle className="mx-auto mb-2 text-red-400" size={24} />
          <p className="text-sm text-slate-600">{error}</p>
          <button
            onClick={handleRefresh}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-colors"
          >
            <LocateFixed size={13} /> Try Again
          </button>
        </div>
      )}

      {!loading && !error && result && (
        <>
          <div className="flex items-center justify-between px-1">
            <p className="text-xs text-slate-500">{result.count} {result.count === 1 ? "result" : "results"} within {result.radiusKm} km</p>
            <p className="text-[10px] font-semibold text-slate-400">via Google Maps</p>
          </div>

          {result.disclaimer && (
            <p className="text-[11px] text-slate-400 px-1 -mt-2">{result.disclaimer}</p>
          )}

          {result.mechanics.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-100 shadow-card p-10 text-center text-slate-400">
              <Wrench size={26} className="mx-auto mb-2 opacity-30" />
              No mechanics found within {result.radiusKm} km. Try a wider radius or a different category.
            </div>
          ) : (
            <div className="space-y-3">
              {result.mechanics.map((m) => <MechanicCard key={m.placeId} mechanic={m} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

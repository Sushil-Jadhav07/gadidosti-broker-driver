import { useCallback, useEffect, useRef, useState } from "react";
import { Wrench, MapPin, Phone, Navigation2, Star, RefreshCw, User, Loader2, AlertTriangle } from "lucide-react";
import Modal from "../broker/Modal";
import { api, getToken } from "../../services/api";
import { bookingRef } from "../../utils";

// Same category whitelist as driver/Mechanics.jsx (backend only accepts these exact keys),
// just reordered so roadside assistance — the most likely reason this modal gets opened
// mid-trip — is the default instead of general truck repair.
const CATEGORIES = [
  { key: "roadside_assistance", label: "Roadside Assistance" },
  { key: "truck_repair", label: "Truck Repair" },
  { key: "heavy_vehicle_repair", label: "Heavy Vehicle" },
  { key: "diesel_engine_repair", label: "Diesel Engine" },
  { key: "truck_tyre_repair", label: "Tyre Repair" },
];
const RADIUS_OPTIONS = [10, 25, 50, 100];
const DEFAULT_CATEGORY = "roadside_assistance";
const DEFAULT_RADIUS = 25;

function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Location is not available on this device."));
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  });
}

function MechanicRow({ mechanic }) {
  const { name, address, distanceKm, rating, phone, internationalPhone, phoneAvailable, mapsUrl, directionsUrl, latitude, longitude } = mechanic;
  const directions = directionsUrl || mapsUrl || `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
  const callNumber = internationalPhone || phone;

  return (
    <div className="bg-slate-50 rounded-xl p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900 truncate">{name}</p>
          {address && <p className="text-xs text-slate-500 mt-0.5 truncate">{address}</p>}
        </div>
        <span className="flex-shrink-0 text-[11px] font-bold text-primary bg-primary/10 px-2 py-1 rounded-full">{distanceKm} km</span>
      </div>
      {rating != null && (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 mt-1.5">
          <Star size={11} className="fill-amber-400 text-amber-400" /> {rating.toFixed(1)}
        </span>
      )}
      <div className="flex items-center gap-2 mt-2.5">
        {phoneAvailable ? (
          <a href={`tel:${callNumber}`} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-colors">
            <Phone size={12} /> Call
          </a>
        ) : (
          <span className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-200 text-slate-400 text-xs font-semibold">No phone listed</span>
        )}
        <a href={directions} target="_blank" rel="noreferrer" className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:border-primary hover:text-primary transition-colors">
          <Navigation2 size={12} /> Directions
        </a>
      </div>
    </div>
  );
}

// Opened from the maintenance toggle on MyTrip — same nearby-mechanic search as the full
// driver/Mechanics.jsx page (radius + category over /api/mechanics/nearby), just scoped into
// a modal so a driver mid-trip doesn't have to leave the trip view. Adds a second "enter
// manually" mode for a technician the driver already knows and just wants to call.
export default function FindTechnicianModal({ isOpen, onClose, trip }) {
  const [mode, setMode] = useState("radius");
  const [category, setCategory] = useState(DEFAULT_CATEGORY);
  const [radiusKm, setRadiusKm] = useState(DEFAULT_RADIUS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [manualName, setManualName] = useState("");
  const [manualPhone, setManualPhone] = useState("");
  const requestId = useRef(0);
  const coordsRef = useRef(null);

  const search = useCallback(async (cat, radius) => {
    const thisRequest = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      let position = coordsRef.current;
      if (!position) {
        try {
          const fix = await getCurrentPosition();
          position = { lat: fix.coords.latitude, lng: fix.coords.longitude };
          coordsRef.current = position;
        } catch {
          if (thisRequest === requestId.current) {
            setError("Enable location access to find technicians near you.");
            setLoading(false);
          }
          return;
        }
      }
      const query = new URLSearchParams({
        latitude: String(position.lat),
        longitude: String(position.lng),
        radius_km: String(radius),
        category: cat,
      });
      const response = await api.get(`/api/mechanics/nearby?${query.toString()}`, getToken());
      if (thisRequest !== requestId.current) return;
      if (response.success) setResult(response.data);
      else setError(response.message || "Could not search for technicians right now.");
    } catch {
      if (thisRequest === requestId.current) setError("Network error — could not search for technicians.");
    } finally {
      if (thisRequest === requestId.current) setLoading(false);
    }
  }, []);

  // One search the first time the radius tab is actually shown — not on every reopen of an
  // already-searched modal, and never while the manual tab is active.
  useEffect(() => {
    if (isOpen && mode === "radius" && !result && !loading && !error) search(category, radiusKm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode]);

  // Reset to a clean slate each time the modal is closed, so reopening it (possibly for a
  // different breakdown, later in the trip) doesn't show stale results or a stale GPS fix.
  useEffect(() => {
    if (!isOpen) {
      setResult(null);
      setError("");
      setMode("radius");
      coordsRef.current = null;
    }
  }, [isOpen]);

  const handleCategoryChange = (key) => { if (loading || key === category) return; setCategory(key); search(key, radiusKm); };
  const handleRadiusChange = (km) => { if (loading || km === radiusKm) return; setRadiusKm(km); search(category, km); };
  const handleRefresh = () => { if (loading) return; coordsRef.current = null; search(category, radiusKm); };

  const manualPhoneDigits = manualPhone.replace(/\D/g, "");
  const manualReady = manualPhoneDigits.length === 10;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Find a Technician" size="lg">
      <div className="space-y-4">
        {trip && (
          <div className="bg-slate-50 rounded-xl p-3.5 grid grid-cols-2 gap-3">
            <div>
              <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wide">Booking</p>
              <p className="text-sm font-bold text-slate-800 font-mono">{bookingRef(trip)}</p>
            </div>
            <div>
              <p className="text-[10px] text-slate-400 font-semibold uppercase tracking-wide">Truck</p>
              <p className="text-sm font-bold text-slate-800 truncate">{trip.truckReg || trip.truck?.registration || "—"}</p>
            </div>
          </div>
        )}

        <div className="flex gap-1 bg-slate-100 p-1 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setMode("radius")}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 ${mode === "radius" ? "bg-white text-primary shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
          >
            <MapPin size={13} /> Search by Radius
          </button>
          <button
            type="button"
            onClick={() => setMode("manual")}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 ${mode === "manual" ? "bg-white text-primary shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
          >
            <User size={13} /> Enter Manually
          </button>
        </div>

        {mode === "radius" ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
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
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                title="Refresh"
                className="w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-primary hover:text-primary disabled:opacity-40 transition-colors"
              >
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide mr-1">Radius</span>
              {RADIUS_OPTIONS.map((km) => (
                <button
                  key={km}
                  type="button"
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

            {loading && (
              <div className="flex flex-col items-center gap-2.5 py-10 text-slate-400">
                <Loader2 size={24} className="animate-spin" />
                <p className="text-sm">Finding technicians near you...</p>
              </div>
            )}

            {!loading && error && (
              <div className="text-center py-8">
                <AlertTriangle className="mx-auto mb-2 text-red-400" size={22} />
                <p className="text-sm text-slate-600">{error}</p>
                <button
                  type="button"
                  onClick={handleRefresh}
                  className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-colors"
                >
                  Try Again
                </button>
              </div>
            )}

            {!loading && !error && result && (
              <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-0.5">
                <p className="text-xs text-slate-500 px-0.5">{result.count} {result.count === 1 ? "result" : "results"} within {result.radiusKm} km</p>
                {result.mechanics.length === 0 ? (
                  <div className="text-center py-8 text-slate-400">
                    <Wrench size={22} className="mx-auto mb-2 opacity-30" />
                    No technicians found within {result.radiusKm} km. Try a wider radius or a different category.
                  </div>
                ) : (
                  result.mechanics.map((m) => <MechanicRow key={m.placeId} mechanic={m} />)
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-700">
              <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
              Already know a technician? Enter their details below to call them directly.
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Technician Name</label>
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="e.g. Ramesh Auto Works"
                className="input-field px-3 py-2.5 w-full text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">Phone Number</label>
              <input
                type="text"
                inputMode="numeric"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="10-digit phone number"
                className="input-field px-3 py-2.5 w-full text-sm font-mono"
              />
            </div>
            <a
              href={manualReady ? `tel:${manualPhoneDigits}` : undefined}
              className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm transition-all ${
                manualReady ? "bg-primary text-white hover:opacity-90" : "bg-slate-100 text-slate-400 pointer-events-none"
              }`}
            >
              <Phone size={15} /> Call {manualName || "Technician"}
            </a>
          </div>
        )}
      </div>
    </Modal>
  );
}

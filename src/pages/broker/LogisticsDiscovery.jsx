import { useState } from "react";
import { Search, MapPin, Phone, Globe, Star, Building2, AlertTriangle, LocateFixed } from "lucide-react";
import { api, getToken } from "../../services/api";

// Keys match the backend's exact category whitelist (src/constants/logisticsCategories.js) —
// free text is never sent, only these keys (or omitted, which searches both).
const CATEGORIES = [
  { key: "", label: "Both" },
  { key: "goods_transport_broker", label: "Goods Transport Brokers" },
  { key: "logistics_company", label: "Logistics Companies" },
];

const CATEGORY_LABELS = { goods_transport_broker: "Goods Transport Broker", logistics_company: "Logistics Company" };

function getCurrentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Location is not available on this device."));
    navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  });
}

function ResultCard({ item }) {
  const { name, category, address, phone, internationalPhone, phoneAvailable, websiteUrl, mapsUrl, rating, reviewCount, openNow, businessStatus, distanceKm } = item;
  const callNumber = internationalPhone || phone;

  return (
    <div className="bg-white rounded-xl border border-slate-100 shadow-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold text-slate-900 text-[15px] truncate">{name}</p>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full mt-1">
            <Building2 size={11} /> {CATEGORY_LABELS[category] || category}
          </span>
          {address && <p className="text-xs text-slate-500 mt-1.5 flex items-start gap-1"><MapPin size={12} className="flex-shrink-0 mt-0.5" />{address}</p>}
        </div>
        {distanceKm != null && (
          <span className="flex-shrink-0 text-xs font-bold text-slate-600 bg-slate-100 px-2 py-1 rounded-full whitespace-nowrap">{distanceKm} km</span>
        )}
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

      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100">
        {phoneAvailable ? (
          <a href={`tel:${callNumber}`} className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary/90 transition-colors">
            <Phone size={13} /> Call
          </a>
        ) : (
          <span className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-100 text-slate-400 text-xs font-semibold">No phone listed</span>
        )}
        {websiteUrl ? (
          <a href={websiteUrl} target="_blank" rel="noreferrer" className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold hover:border-primary hover:text-primary transition-colors">
            <Globe size={13} /> Website
          </a>
        ) : mapsUrl ? (
          <a href={mapsUrl} target="_blank" rel="noreferrer" className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold hover:border-primary hover:text-primary transition-colors">
            <MapPin size={13} /> Maps
          </a>
        ) : null}
      </div>
    </div>
  );
}

export default function LogisticsDiscovery() {
  // City search is the default — a broker works from a desk, not a moving vehicle, so typing a
  // city is the natural first move; "Near Me" is offered as a secondary option, not the default.
  const [mode, setMode] = useState("city");
  const [city, setCity] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [searched, setSearched] = useState(false);

  const search = async () => {
    if (mode === "city" && !city.trim()) {
      setError("Enter a city to search.");
      return;
    }
    setLoading(true);
    setError("");
    setSearched(true);
    try {
      const query = new URLSearchParams();
      if (category) query.set("category", category);
      if (mode === "city") {
        query.set("city", city.trim());
      } else {
        let position;
        try {
          const fix = await getCurrentPosition();
          position = { lat: fix.coords.latitude, lng: fix.coords.longitude };
        } catch {
          setError("Enable location access to search near you.");
          setLoading(false);
          return;
        }
        query.set("latitude", String(position.lat));
        query.set("longitude", String(position.lng));
        query.set("radius_km", "50");
      }
      const response = await api.get(`/api/logistics/nearby?${query.toString()}`, getToken());
      if (response.success) {
        setResult(response.data);
      } else {
        setError(response.message || "Could not search right now.");
      }
    } catch {
      setError("Network error — could not search right now.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-100 shadow-card p-5">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Search size={18} className="text-primary" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Logistics Discovery</h1>
            <p className="text-xs text-slate-400">Find goods transport brokers and logistics companies</p>
          </div>
        </div>

        <div className="mt-4 flex gap-1.5">
          {[{ key: "city", label: "By City" }, { key: "location", label: "Near Me" }].map((m) => (
            <button
              key={m.key}
              onClick={() => { setMode(m.key); setError(""); }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                mode === m.key ? "bg-primary text-white border-primary" : "bg-white text-slate-600 border-slate-200 hover:border-primary hover:text-primary"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          {mode === "city" ? (
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && search()}
              placeholder="e.g. Nagpur"
              className="flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 outline-none focus:border-primary transition-colors"
            />
          ) : (
            <div className="flex-1 flex items-center gap-2 text-xs text-slate-500 px-1">
              <LocateFixed size={14} className="flex-shrink-0 text-primary" /> Uses your device's current location, 50 km radius.
            </div>
          )}
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-primary transition-colors"
          >
            {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          <button
            onClick={search}
            disabled={loading}
            className="px-5 py-2.5 rounded-lg bg-primary text-white text-sm font-bold hover:bg-primary/90 disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5"
          >
            <Search size={15} /> Search
          </button>
        </div>
      </div>

      {loading && (
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-12 flex flex-col items-center gap-3 text-slate-400">
          <div className="w-7 h-7 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
          <p className="text-sm">Searching...</p>
        </div>
      )}

      {!loading && error && (
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-8 text-center">
          <AlertTriangle className="mx-auto mb-2 text-red-400" size={24} />
          <p className="text-sm text-slate-600">{error}</p>
        </div>
      )}

      {!loading && !error && result && (
        <>
          <div className="flex items-center justify-between px-1">
            <p className="text-xs text-slate-500">
              {result.total} {result.total === 1 ? "result" : "results"}
              {result.searchMode === "city" ? ` in ${result.city}` : ` within ${result.radiusKm} km`}
            </p>
            <p className="text-[10px] font-semibold text-slate-400">via Google Maps</p>
          </div>
          {result.disclaimer && <p className="text-[11px] text-slate-400 px-1 -mt-2">{result.disclaimer}</p>}

          {result.results.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-100 shadow-card p-10 text-center text-slate-400">
              No results found. Try a different city or category.
            </div>
          ) : (
            <div className="space-y-3">
              {result.results.map((item) => <ResultCard key={item.placeId} item={item} />)}
            </div>
          )}
        </>
      )}

      {!loading && !error && !searched && (
        <div className="bg-white rounded-xl border border-slate-100 shadow-card p-10 text-center text-slate-400">
          <Search size={26} className="mx-auto mb-2 opacity-30" />
          Enter a city (or switch to Near Me) and search to find transport brokers and logistics companies.
        </div>
      )}
    </div>
  );
}

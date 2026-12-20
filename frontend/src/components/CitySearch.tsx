"use client";

import { useState } from "react";
import { Search, MapPin } from "lucide-react";

const SUPPORTED = [
  { key: "jaipur", label: "Jaipur" },
  { key: "delhi", label: "New Delhi" },
  { key: "chandigarh", label: "Chandigarh" },
  { key: "churu", label: "Churu" },
  { key: "udaipur", label: "Udaipur" },
  { key: "jodhpur", label: "Jodhpur" },
  { key: "agra", label: "Agra" },
  { key: "gurugram", label: "Gurugram" },
  { key: "noida", label: "Noida" },
  { key: "ajmer", label: "Ajmer" },
  { key: "bikaner", label: "Bikaner" },
  { key: "kota", label: "Kota" },
  { key: "amritsar", label: "Amritsar" },
  { key: "lucknow", label: "Lucknow" },
  { key: "dehradun", label: "Dehradun" },
];

interface Props {
  activeCity: string;
  onSelectCity: (cityKey: string) => void;
}

export default function CitySearch({ activeCity, onSelectCity }: Props) {
  const [query, setQuery] = useState("");
  const [notFoundCity, setNotFoundCity] = useState("");

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = query.trim().toLowerCase();
    if (!cleaned) return;

    const match = SUPPORTED.find(
      (c) =>
        c.key === cleaned ||
        c.label.toLowerCase() === cleaned ||
        c.label.toLowerCase().includes(cleaned)
    );

    if (match) {
      setNotFoundCity("");
      onSelectCity(match.key);
      setQuery("");
    } else {
      setNotFoundCity(query.trim());
    }
  }

  return (
    <div className="w-full max-w-xl">
      <form
        onSubmit={handleSearch}
        className="flex items-center gap-2 rounded-full bg-white/95 p-1.5 pl-5 shadow-lg backdrop-blur-md"
      >
        <Search className="h-5 w-5 shrink-0 text-neutral-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (notFoundCity) setNotFoundCity("");
          }}
          placeholder="Search your city (e.g., Jaipur, Delhi)..."
          className="w-full bg-transparent text-base text-neutral-900 placeholder:text-neutral-400 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-full bg-neutral-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700"
        >
          Check
        </button>
      </form>

      {notFoundCity && (
        <div className="mt-3 rounded-2xl border border-white/20 bg-white/95 p-4 text-left text-neutral-900 shadow-xl backdrop-blur-md">
          <p className="text-sm font-semibold text-neutral-900">
            Currently we don&apos;t serve &ldquo;{notFoundCity}&rdquo; — we&apos;ll add it soon.
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Available cities right now:
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {SUPPORTED.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => {
                  setNotFoundCity("");
                  setQuery("");
                  onSelectCity(c.key);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeCity === c.key
                    ? "bg-neutral-900 text-white"
                    : "bg-neutral-100 text-neutral-800 hover:bg-neutral-200"
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

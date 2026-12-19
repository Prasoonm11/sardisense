"use client";

import { motion } from "framer-motion";

interface Props {
  score: number;
  riskLevel: string;
}

export default function ScoreGauge({ score, riskLevel }: Props) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const offset = circumference - (clamped / 100) * circumference;

  const color =
    clamped >= 80
      ? "#16a34a"
      : clamped >= 55
      ? "#d97706"
      : clamped >= 30
      ? "#ea580c"
      : "#dc2626";

  return (
    <div className="relative flex h-44 w-44 items-center justify-center">
      <svg className="h-full w-full -rotate-90" viewBox="0 0 160 160">
        <circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth="14"
        />
        <motion.circle
          cx="80"
          cy="80"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.9, ease: "easeOut" }}
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-4xl font-bold tracking-tight text-neutral-900">
          {clamped}
        </span>
        <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
          {riskLevel}
        </span>
      </div>
    </div>
  );
}

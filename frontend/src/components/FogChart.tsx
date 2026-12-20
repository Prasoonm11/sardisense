"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import type { HourlyPoint } from "@/lib/api";

interface Props {
  data: HourlyPoint[];
  metric: "visibility_m" | "aqi";
}

function formatTime12Hour(value: string) {
  const parts = String(value).split(":");
  if (parts.length < 2) return value;

  const hour24 = Number(parts[0]);
  const minutes = parts[1].padStart(2, "0");
  if (Number.isNaN(hour24)) return value;

  const period = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return `${hour12}:${minutes} ${period}`;
}

export default function FogChart({ data, metric }: Props) {
  const isVisibility = metric === "visibility_m";
  const color = isVisibility ? "#6366f1" : "#8b5cf6";

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id={`grad-${metric}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.28} />
              <stop offset="95%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
          <XAxis
            dataKey="time"
            tickFormatter={formatTime12Hour}
            tick={{ fill: "#64748b", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            interval={3}
          />
          <YAxis
            tick={{ fill: "#64748b", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            labelFormatter={(label) => formatTime12Hour(String(label))}
            contentStyle={{
              backgroundColor: "#0f0c1d",
              border: "none",
              borderRadius: "12px",
              color: "#ffffff",
              fontSize: "12px",
            }}
          />
          <Area
            type="monotone"
            dataKey={metric}
            stroke={color}
            strokeWidth={2.5}
            fill={`url(#grad-${metric})`}
            name={isVisibility ? "Visibility (m)" : "US AQI"}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

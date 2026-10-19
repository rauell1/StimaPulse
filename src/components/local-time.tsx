"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

function formatLocalDate(date: Date | string | number, showTime: boolean): string {
  try {
    const parsed = new Date(date);
    return showTime
      ? parsed.toLocaleString(undefined, {
          month: "short", day: "numeric", year: "numeric",
          hour: "numeric", minute: "2-digit",
        })
      : parsed.toLocaleDateString(undefined, {
          month: "short", day: "numeric", year: "numeric",
        });
  } catch {
    return "Invalid date";
  }
}

export function LocalTime({ 
  date, 
  showTime = true 
}: { 
  date: Date | string | number; 
  showTime?: boolean;
}) {
  const formatted = useSyncExternalStore(
    subscribe,
    () => formatLocalDate(date, showTime),
    () => "",
  );

  // Prevent hydration mismatch by rendering a placeholder on the server
  if (!formatted) {
    return <span className="local-time-pending">...</span>;
  }

  return <span>{formatted}</span>;
}

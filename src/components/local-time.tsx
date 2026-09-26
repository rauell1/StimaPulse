"use client";

import { useEffect, useState } from "react";

export function LocalTime({ 
  date, 
  showTime = true 
}: { 
  date: Date | string | number; 
  showTime?: boolean;
}) {
  const [formatted, setFormatted] = useState<string>("");

  useEffect(() => {
    try {
      const d = new Date(date);
      setFormatted(
        showTime 
          ? d.toLocaleString(undefined, { 
              month: "short", day: "numeric", year: "numeric", 
              hour: "numeric", minute: "2-digit" 
            })
          : d.toLocaleDateString(undefined, { 
              month: "short", day: "numeric", year: "numeric" 
            })
      );
    } catch {
      setFormatted("Invalid date");
    }
  }, [date, showTime]);

  // Prevent hydration mismatch by rendering a placeholder on the server
  if (!formatted) {
    return <span style={{ opacity: 0 }}>...</span>;
  }

  return <span>{formatted}</span>;
}

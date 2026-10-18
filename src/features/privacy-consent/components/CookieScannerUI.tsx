"use client";

import React, { useState } from "react";
import { usePrivacyConsent } from "../context/PrivacyConsentContext";

export function CookieScannerUI() {
  const { cookies, rescanCookies } = usePrivacyConsent();
  const [filter, setFilter] = useState<string>("");

  const filteredCookies = cookies.filter(
    (c) =>
      c.name.toLowerCase().includes(filter.toLowerCase()) ||
      c.provider.toLowerCase().includes(filter.toLowerCase()) ||
      c.category.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="privacy-panel">
      <div className="privacy-panel-head">
        <div>
          <h3 className="privacy-panel-title">
            Cookie and script scan
          </h3>
          <p className="ws-muted">
            Real-time automated inspection of client cookies, local storage items, and third-party scripts.
          </p>
        </div>

        <button
          type="button"
          onClick={rescanCookies}
          className="secondary-button"
        >
          Scan again
        </button>
      </div>

      {/* Filter Input */}
      <div className="privacy-filter">
        <input
          type="text"
          placeholder="Filter by name, provider, or category..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label="Filter cookies and scripts"
        />
        <span className="ws-muted">
          Showing {filteredCookies.length} of {cookies.length} items
        </span>
      </div>

      {/* Inventory Table */}
      <div className="privacy-table">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Type</th>
              <th>Category</th>
              <th>Provider</th>
              <th>Duration</th>
              <th>Security</th>
            </tr>
          </thead>
          <tbody>
            {filteredCookies.map((item) => (
              <tr key={item.id}>
                <td className="privacy-mono"><strong>{item.name}</strong></td>
                <td className="privacy-capitalize">{item.type}</td>
                <td>
                  <span
                    className={`privacy-category is-${item.category}`}
                  >
                    {item.category}
                  </span>
                </td>
                <td>{item.provider}</td>
                <td>{item.duration}</td>
                <td className="privacy-mono">
                  {item.security ? (
                    <span>
                      {item.security.secure ? "Secure " : ""}
                      {item.security.sameSite ? `SameSite=${item.security.sameSite}` : ""}
                    </span>
                  ) : (
                    "N/A"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

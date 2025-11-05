import React, { useEffect, useState } from "react"
import "~style.css";

export default function Index() {
  const [enabled, setEnabled] = useState(true);

  // Load initial toggle from storage
  useEffect(() => {
    try {
      chrome.storage?.sync?.get(["imogenEnabled"], (res) => {
        if (typeof res?.imogenEnabled === "boolean") setEnabled(res.imogenEnabled)
      })
    } catch {}
  }, [])

  const handleRootClick = () => {
    window.open("https://wplace.live");
  };

  return (
    <div
      className="bg-[#eceff4] overflow-hidden relative rounded-[20px] p-6 w-[460px] cursor-pointer"
      onClick={handleRootClick}
      role="button"
      aria-label="Open workspace"
    >
      <div className="text-[#2b3440] not-italic">
        <p className="leading-[1] text-[48px] font-medium">
          <span className="align-middle">imogen is </span>
          <span
            className={`bg-clip-text bg-gradient-to-r from-[#2b3440] ${enabled ? "to-[#a3be8c]" : "to-[#bf616a]"} text-transparent`}
            style={{ WebkitTextFillColor: "transparent" }}
          >
            working
          </span>
        </p>
      </div>

      <div className="mt-3 text-[#2b3440] text-[14px]">click anywhere to go to wplace</div>

      <div className="mt-6 flex items-center justify-between">
        <div className="text-[#2b3440] text-[12px] w-[260px]">here’s a cute toggle to turn imogen off and on</div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            setEnabled((s) => {
              const next = !s
              try {
                chrome.storage?.sync?.set({ imogenEnabled: next })
              } catch {}
              return next
            });
          }}
          aria-pressed={enabled}
          className={`relative inline-flex items-center rounded-full p-1 w-[80px] h-[44px] transition-colors duration-200 ${
            enabled ? "bg-gradient-to-r from-[#a3be8c] to-[#bf616a]" : "bg-gray-300"
          }`}
        >
          <span
            className={`bg-[#d8dee9] box-border inline-flex items-center justify-center h-[36px] w-[56px] rounded-[125px] shadow-[0px_0px_25px_rgba(0,0,0,0.25)] text-[18px] font-semibold text-[#a3be8c] transform transition-transform duration-200 ${
              enabled ? "translate-x-[24px]" : "translate-x-0"
            }`}
          >
            {enabled ? "ON" : "OFF"}
          </span>
        </button>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";

import { subscribeToast } from "@/lib/toastBus";

const VARIANT_CLASS = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-950",
  error: "border-red-200 bg-red-50 text-red-900",
  info: "border-stone-200 bg-white text-aguara-ink",
};

export default function ToastHost() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    return subscribeToast((toast) => {
      if (!toast?.id) return;
      setToasts((prev) => [...prev.slice(-3), toast]);
      const ttl = toast.durationMs || 3200;
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, ttl);
    });
  }, []);

  if (!toasts.length) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-3 z-[80] flex flex-col items-center gap-2 px-3 sm:top-4"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`pointer-events-auto max-w-md rounded-xl border px-3.5 py-2.5 text-sm shadow-lg shadow-stone-900/10 ${
            VARIANT_CLASS[toast.variant] || VARIANT_CLASS.info
          }`}
          role="status"
        >
          {toast.message}
        </div>
      ))}
    </div>
  );
}

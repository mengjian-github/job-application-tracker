"use client";

import { useEffect, useState } from "react";

import CapabilityPanel from "@/components/CapabilityPanel";
import { capabilityById, capabilityRunners } from "@/lib/capabilities";
import { loadStore, type App } from "@/lib/tracker";

/**
 * The site's product surface: the stock capability panel, with the tracker
 * store read behind it. Its dataset lives with the panel so both the tool
 * and any view built on it always show the same applications.
 */
export default function CapabilityBoard() {
  const contract = capabilityById("job-application-tracker");
  const runner = capabilityRunners["job-application-tracker"];

  const [apps, setApps] = useState<App[]>([]);

  useEffect(() => {
    const sync = () => setApps(loadStore().apps);
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("jat-updated", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("jat-updated", sync);
    };
  }, []);

  if (!contract || !runner) return null;

  return <CapabilityPanel contract={contract} runner={runner} />;
}

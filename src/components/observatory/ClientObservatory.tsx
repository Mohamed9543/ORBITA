"use client";
import dynamic from "next/dynamic";

// Client-only: simulated time starts at "now", which would differ between server and browser.
const Observatory = dynamic(() => import("./Observatory"), { ssr: false });
export default function ClientObservatory() {
  return <Observatory />;
}

"use client";

import { useEffect, useState } from "react";
import { isDemo } from "./demo";

/** Whether this tab shows the demo. False on the first render (the static page), then the real answer. */
export function useDemo() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(isDemo()), []);
  return on;
}

"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/** False only while a page's ready-made HTML is being picked up. True from the first render when the app is already
 *  running, so a page opened from another one can read what this browser keeps right away. */
export const useLive = () => useSyncExternalStore(never, () => true, () => false);

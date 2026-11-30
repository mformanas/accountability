/**
 * The site may live in a subfolder (GitHub Pages serves it at /accountability/).
 * Next's <Link> and router add this by themselves; plain window.location changes need withBase.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const withBase = (path: string) => BASE_PATH + path;

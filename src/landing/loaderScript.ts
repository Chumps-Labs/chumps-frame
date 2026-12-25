/** Runs before the first paint, on every load of the landing page. Never without JavaScript or with reduced motion. */
export const LOADER_SCRIPT = `if(location.pathname==="/"&&!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.setAttribute("data-loading","")`;

export const THEME_KEY = "theme";

/** Runs while the page is still loading (see the root layout): dark if chosen, or if the device is dark and nothing was chosen. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

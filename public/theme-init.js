// Runs before first paint so the wrong theme never flashes. A file, not inline, because the CSP blocks inline scripts.
if (localStorage.getItem("theme") !== "light") document.documentElement.classList.add("dark");

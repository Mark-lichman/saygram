// Set the browser color scheme before Cloudscape mounts.
export const themeInitScript = `
(function () {
  var dark = true;
  try { dark = window.matchMedia("(prefers-color-scheme: dark)").matches; } catch {}
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
`.trim();

const prefix = "kuntur.v1.";
export function get(k, d) {
  try {
    return JSON.parse(localStorage.getItem(prefix + k)) ?? d;
  } catch {
    return d;
  }
}
export function put(k, v) {
  try {
    localStorage.setItem(prefix + k, JSON.stringify(v));
    return true;
  } catch {
    window.dispatchEvent(new CustomEvent("storage-error"));
    return false;
  }
}
export function clear() {
  Object.keys(localStorage)
    .filter((k) => k.startsWith(prefix))
    .forEach((k) => localStorage.removeItem(k));
}

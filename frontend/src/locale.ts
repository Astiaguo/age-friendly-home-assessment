import messages from "./en";
function preferredLanguage() {
  if (typeof window === "undefined") return "en";
  if (location.hash === "#zh" || location.hash === "#en")
    return location.hash.slice(1);
  try {
    return localStorage.getItem("afh.lang") === "zh" ? "zh" : "en";
  } catch {
    return "en";
  }
}
export const english = preferredLanguage() === "en";
const words: Record<string, string> = messages;
// Keep original choice values in API requests and replay files.
export function tr(text: string): string {
  if (!english || !text) return text;
  const key = text.trim().replace(/\s+/g, " ");
  if (Object.hasOwn(words, key)) return text.replace(text.trim(), words[key]);
  if (key.includes("、")) return key.split("、").map(tr).join(", ");
  if (key.startsWith("已否认「")) return "Ruled out · " + tr(key.slice(4, -1));
  return text;
}

export function setLanguage(language: string) {
  try {
    localStorage.setItem("afh.lang", language);
    if (location.hash === "#zh" || location.hash === "#en")
      history.replaceState(null, "", location.pathname + location.search);
  } catch {
    location.hash = language;
  }
  location.reload();
}
export function itemUnit(n: number) {
  return english && n === 1 ? "item" : tr("项");
}

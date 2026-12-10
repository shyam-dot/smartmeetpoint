// Shared plumbing for every Geoapify call. Errors are explained, never swallowed into made-up numbers.
const KEY = import.meta.env.VITE_GEOAPIFY_API_KEY;
export const BASE = "https://api.geoapify.com";
export const TILE_URL = `https://maps.geoapify.com/v1/tile/positron/{z}/{x}/{y}{r}.png?apiKey=${KEY}`;

const explain = (status, detail) => {
  if (status === 401 || status === 403) {
    return "Geoapify rejected the API key. Check VITE_GEOAPIFY_API_KEY, and that your site address is allowed in the key's settings.";
  }
  if (status === 429) return "Geoapify's free limit for today or for this second was reached. Wait a moment, or try again tomorrow.";
  if (status === 400) return `Geoapify could not handle this request${detail ? `: ${detail}` : "."}`;
  return `Geoapify error (${status})${detail ? `: ${detail}` : ""}`;
};

export const call = async (path, { params = {}, body } = {}) => {
  const qs = new URLSearchParams({ ...params, apiKey: KEY });
  let res;
  try {
    res = await fetch(`${BASE}${path}?${qs}`, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  } catch {
    throw new Error("Could not reach Geoapify. Check your connection and try again.");
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(explain(res.status, data && (data.message || data.error)));
  }
  return res.json();
};

// "catering.cafe.coffee_shop" -> "Coffee shop"
export const labelFromCategories = (cats = []) => {
  const pick = [...cats].sort((a, b) => b.split(".").length - a.split(".").length)[0] || ""; // most specific first
  const last = pick.split(".").pop().replace(/_/g, " ");
  return last ? last.charAt(0).toUpperCase() + last.slice(1) : "";
};

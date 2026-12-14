const latest = "https://api.github.com/repos/iamejaaz/alter/releases/latest";
const releases = "https://github.com/iamejaaz/alter/releases";

function versionParts(version: string) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Unexpected version");
  const parts = version.split(".").map(Number);
  if (!parts.every(Number.isSafeInteger)) throw new Error("Unexpected version");
  return parts;
}

export async function checkRelease(installed: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(latest, { credentials: "omit", cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("Release unavailable");
    const { tag_name } = await response.json();
    if (typeof tag_name !== "string") throw new Error("Missing version");
    const version = tag_name.replace(/^v/, "");
    const current = versionParts(installed);
    const difference = versionParts(version).map((part, i) => part - current[i]).find(Boolean);
    if (difference && difference > 0) {
      return { ok: true, text: `Version ${version} is available.`, url: `${releases}/tag/${tag_name}` };
    }
    return { ok: true, text: "No newer release available." };
  } catch {
    return { ok: false, text: "Couldn’t check for updates. Try again or check GitHub.", url: releases + "/latest" };
  } finally {
    clearTimeout(timeout);
  }
}

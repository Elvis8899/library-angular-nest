/**
 * `serveApi`'s `trustProxy` from the environment
 * (`parseTrustProxy(process.env.TRUST_PROXY)`): unset or "false" ignores
 * the forwarded headers, "true" trusts any proxy, and a comma-separated
 * list trusts only those IPs or CIDRs (`172.18.0.0/16`).
 */
export const parseTrustProxy = (
  value: string | undefined,
): boolean | string[] => {
  const proxies = (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
  const [first] = proxies;
  if (proxies.length > 1) return proxies;
  if (first === undefined || first === "false") return false;
  return first === "true" || proxies;
};

import ipaddr from "ipaddr.js";

const privateRanges: ReadonlySet<string> = new Set(["private", "uniqueLocal"]);

export function publicAddress(address: string): boolean
{
  if (!ipaddr.isValid(address)) return false;
  const ip = ipaddr.process(address);
  if (ip.range() !== "unicast") return false;
  if (ip.kind() === "ipv6") return ip.match(ipaddr.parseCIDR("2000::/3"));
  return true;
}

/** Of a private network, and never the machine's own nor a link-local one, where clouds answer with credentials. */
export function privateAddress(address: string): boolean
{
  return ipaddr.isValid(address) && privateRanges.has(ipaddr.process(address).range());
}

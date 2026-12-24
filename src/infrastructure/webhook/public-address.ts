import ipaddr from "ipaddr.js";

export function publicAddress(address: string): boolean
{
  if (!ipaddr.isValid(address)) return false;
  const ip = ipaddr.process(address);
  if (ip.range() !== "unicast") return false;
  if (ip.kind() === "ipv6") return ip.match(ipaddr.parseCIDR("2000::/3"));
  return true;
}

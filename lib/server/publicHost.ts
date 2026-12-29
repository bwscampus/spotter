import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

// =============================================================================
// Reading a page on a host a person typed (a school's own site) without letting
// it reach anything of ours. The name is looked up as the connection is made and
// that same answer is what's connected to, so a name can't pass a check and then
// point somewhere else. Every address it gives has to be public. https on 443
// only, redirects are never followed, and nothing of ours is sent: no key, no
// cookie.
// =============================================================================

const closed = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const)
  closed.addSubnet(net, bits, "ipv4");
// Public IPv6 is 2000::/3, less the parts that wrap an IPv4 address or are for examples.
const open6 = new BlockList();
open6.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
] as const)
  closed.addSubnet(net, bits, "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !closed.check(address, "ipv4");
  return family === 6 && open6.check(address, "ipv6") && !closed.check(address, "ipv6");
}

type Resolve = (host: string, options: { all: true }, done: (error: NodeJS.ErrnoException | null, found: LookupAddress[]) => void) => void;

/** A lookup that fails unless every address the name has is public. */
export const publicLookup =
  (resolve: Resolve = dnsLookup): LookupFunction =>
  (host, options, done) =>
    resolve(host, { all: true }, (error, found) => {
      if (error) return done(error, "", 0);
      if (!found.length || !found.every(({ address }) => isPublicAddress(address)))
        return done(Object.assign(new Error("not public"), { code: "ENOTPUBLIC" }), "", 0);
      if (options.all) return done(null, found);
      done(null, found[0].address, found[0].family);
    });

/** SIDEARM's school sites answer a request with no User-Agent with an empty page (seen Dec 29). It names nobody. */
export const HEADERS = { Accept: "text/html", "User-Agent": "Mozilla/5.0 (compatible; live-stats-reader)" };

/** The answer from a host that passed as a school's name (parseFeed). Rejects on a timeout, a non-public address, or anything over `max`. */
export function readPublic(url: URL, { timeout, max }: { timeout: number; max: number }): Promise<{ status: number; body: Buffer }> {
  return new Promise((done, fail) => {
    if (url.protocol !== "https:" || url.port || isIP(url.hostname.replace(/^\[|\]$/g, ""))) return fail(new Error("refused"));
    const asked = request(url, { method: "GET", headers: HEADERS, lookup: publicLookup(), agent: false, signal: AbortSignal.timeout(timeout) }, (response) => {
      const status = response.statusCode ?? 0;
      if (status !== 200) {
        response.destroy();
        return done({ status, body: Buffer.alloc(0) });
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > max) asked.destroy(Object.assign(new Error("too big"), { code: "TOOBIG" }));
        else chunks.push(chunk);
      });
      response.on("end", () => done({ status, body: Buffer.concat(chunks) }));
      response.on("error", fail);
    });
    asked.on("error", fail);
    asked.end();
  });
}

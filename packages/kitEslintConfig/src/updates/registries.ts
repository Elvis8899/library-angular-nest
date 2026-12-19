import { list, record, text } from "./json.js";

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** The registry didn't answer: nothing is known, and a later try may work */
export class Unreachable extends Error {
  constructor(host: string, reason: string) {
    super(`couldn't reach ${host} (${reason})`);
  }
}

/** The registry answered that it doesn't have it, or doesn't show it without a login */
export class NotThere extends Error {}

export interface Advisory {
  severity: string;
  title: string;
  url: string;
  /** The versions it affects */
  versions: string;
}

export interface Registries {
  latest: (npmName: string) => Promise<string>;
  /** Every version but the deprecated ones */
  versions: (npmName: string) => Promise<string[]>;
  advisories: (
    installed: Record<string, string[]>,
  ) => Promise<Record<string, Advisory[]>>;
  tags: (image: string) => Promise<string[]>;
}

const npm = "https://registry.npmjs.org";
const requestTimeout = 20_000;

/** npm's and the images' registries, over HTTP and without a login; `signal` ends every request */
export const registries = (fetch: Fetch, signal?: AbortSignal): Registries => {
  // One signal a request, so that a slow registry fails by itself
  const send = async (
    url: string,
    init: RequestInit = {},
  ): Promise<Response> => {
    const { host } = new URL(url);
    const signals = [
      AbortSignal.timeout(requestTimeout),
      ...(signal ? [signal] : []),
    ];
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.any(signals),
    }).catch((error: unknown) => {
      throw new Unreachable(
        host,
        error instanceof Error && error.name === "TimeoutError"
          ? "no answer"
          : "no internet?",
      );
    });
    if (response.status === 429 || response.status >= 500) {
      throw new Unreachable(host, `it answered ${String(response.status)}`);
    }
    return response;
  };

  const read = async (url: string, response: Response): Promise<unknown> => {
    const { host } = new URL(url);
    if (!response.ok) {
      throw new NotThere(
        `${host} answers ${String(response.status)}: private, or only here?`,
      );
    }
    return await response.json().catch(() => {
      throw new Unreachable(host, "its answer was cut short or isn't JSON");
    });
  };

  const json = async (url: string, init?: RequestInit): Promise<unknown> =>
    await read(url, await send(url, init));

  const npmPath = (name: string) => name.replace("/", "%2f");

  return {
    latest: async (name) => {
      const tags = record(
        await json(`${npm}/-/package/${npmPath(name)}/dist-tags`),
      );
      return text(tags["latest"]);
    },

    versions: async (name) => {
      const headers = { accept: "application/vnd.npm.install-v1+json" };
      const { versions } = record(
        await json(`${npm}/${npmPath(name)}`, { headers }),
      );
      return Object.entries(record(versions))
        .filter(([, manifest]) => !record(manifest)["deprecated"])
        .map(([version]) => version);
    },

    // What `bun audit` asks
    advisories: async (installed) => {
      const answer = await json(`${npm}/-/npm/v1/security/advisories/bulk`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(installed),
      });
      return Object.fromEntries(
        Object.entries(record(answer)).map(([name, advisories]) => [
          name,
          list(advisories)
            .map(record)
            .map((advisory) => ({
              severity: text(advisory["severity"]),
              title: text(advisory["title"]),
              url: text(advisory["url"]),
              versions: text(advisory["vulnerable_versions"]),
            })),
        ]),
      );
    },

    // The registries' common protocol: the first answer, a 401, says where to
    // get the anonymous token
    tags: async (image) => {
      const slash = image.indexOf("/");
      const first = image.slice(0, Math.max(slash, 0));
      const elsewhere = first.includes(".");
      const host = elsewhere ? first : "registry-1.docker.io";
      const name = elsewhere
        ? image.slice(slash + 1)
        : slash === -1
          ? `library/${image}`
          : image;

      const headers: Record<string, string> = {};
      const found: string[] = [];
      let url: string | undefined = `https://${host}/v2/${name}/tags/list`;
      while (url !== undefined) {
        let page = await send(url, { headers });
        const challenge = page.headers.get("www-authenticate") ?? "";
        const { realm, service, scope } = Object.fromEntries(
          [...challenge.matchAll(/(\w+)="([^"]*)"/g)].map(([, key, value]) => [
            key,
            value,
          ]),
        );
        if (
          page.status === 401 &&
          realm !== undefined &&
          headers["authorization"] === undefined
        ) {
          const query = new URLSearchParams({
            service: service ?? host,
            scope: scope ?? `repository:${name}:pull`,
          });
          const answer = record(await json(`${realm}?${query.toString()}`));
          headers["authorization"] =
            `Bearer ${text(answer["token"]) || text(answer["access_token"])}`;
          page = await send(url, { headers });
        }
        found.push(...list(record(await read(url, page))["tags"]).map(text));
        const next = /<([^>]+)>;\s*rel="next"/.exec(
          page.headers.get("link") ?? "",
        )?.[1];
        url = next === undefined ? undefined : new URL(next, url).href;
      }
      return found;
    },
  };
};

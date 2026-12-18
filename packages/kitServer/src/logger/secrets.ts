/** What the request log writes in a secret's place. */
export const hidden = "[Redacted]";

// How a credential is named, whatever comes before it and however it's
// spelled: X-Auth-Token, access_token, refreshToken, X-Api-Key
const secretEndings =
  /(?:authorization|cookie|token|secret|password|passwd|apikey|jwt|signature|credentials?)$/;

const bare = (name: string): string =>
  name.toLowerCase().replace(/[^a-z0-9]/g, "");

// A credential under any name: an Authorization scheme's, or a JWT
const secretValue = /^(?:bearer|basic) |\beyJ[\w-]+\.eyJ[\w-]+/i;

// The headers holding an address: the page that asked, which may be the one
// a link with a token opened, and what a proxy was asked for
const addressHeaders = new Set([
  "referer",
  "xoriginalurl",
  "xoriginaluri",
  "xforwardeduri",
  "xrewriteurl",
]);

/** A request as Fastify reads it: what `hideSecrets` takes of one. */
export interface RequestAddress {
  url: string;
  /** The route's path, its parameters named (`/v1/invites/:token`); none
   * when no route matches. */
  routeUrl?: string;
  query: unknown;
  headers: Readonly<Record<string, unknown>>;
}

// A long segment mixing letters and digits (or capitals): a token, or an id
const isOpaque = (segment: string): boolean =>
  segment.length >= 16 && /[0-9A-Z]/.test(segment);

// Which parts of a path are the parameters of one of the app's pages, if
// it's one of them
const parametersOf = (
  path: string,
  pages: readonly (readonly string[])[],
): readonly boolean[] | undefined => {
  const parts = path.split("/");
  return pages
    .find(
      (page) =>
        page.length === parts.length &&
        page.every((part, i) => part.startsWith(":") || part === parts[i]),
    )
    ?.map((part) => part.startsWith(":"));
};

const textOf = (encoded: string): string => {
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
};

/**
 * A request's address and headers without the secrets in them, for the
 * log: a header, query parameter or path parameter named as a credential
 * (its name's end: `Authorization`, `Cookie`, `X-Api-Key`, `accessToken`,
 * `:token`), or by the app's own `names`, and any value that is a bearer
 * token or a JWT whatever its name. Where nothing names a path's parts (a
 * path no route matches, the page in `Referer`), its long opaque segments,
 * and every parameter of the app's `pages` (`/invites/:token`), however
 * short.
 */
export const hideSecrets = (
  { url, routeUrl, query, headers }: RequestAddress,
  names: readonly string[] = [],
  pages: readonly string[] = [],
): { url: string; query: unknown; headers: Record<string, unknown> } => {
  const own = new Set(names.map(bare));
  const isSecret = (name: string): boolean =>
    secretEndings.test(bare(name)) || own.has(bare(name));
  const valueOf = (name: string, value: unknown): unknown =>
    isSecret(name) ||
    [value].flat().some((one) => secretValue.test(String(one)))
      ? hidden
      : value;

  const secretPages = pages.map((page) => page.split("/"));

  const pathOf = (address: string, route?: string): string => {
    const origin = /^\w+:\/\/[^/]*/.exec(address)?.[0] ?? "";
    const path = address.slice(origin.length).replace(/\/$/, "");
    const slash = address.slice(origin.length + path.length);
    const declared = route?.split("/");
    const parameters = declared ? [] : parametersOf(path, secretPages);
    const shown = path
      .split("/")
      .map((segment, index) => {
        if (parameters?.[index]) return hidden;
        const secret = declared
          ? [...(declared[index] ?? "").matchAll(/:(\w+)/g)].some(
              ([, name = ""]) => isSecret(name),
            )
          : isOpaque(segment);
        return secret || secretValue.test(segment) ? hidden : segment;
      })
      .join("/");
    return origin + shown + slash;
  };
  const searchOf = (search: string): string =>
    search
      .split("&")
      .map((part) => {
        const [name = "", ...value] = part.split("=");
        return value.length > 0 &&
          valueOf(textOf(name), textOf(value.join("="))) === hidden
          ? `${name}=${hidden}`
          : part;
      })
      .join("&");
  const addressOf = (address: string, route?: string): string =>
    address.replace(
      /^([^?#]*)(?:\?([^#]*))?(#.*)?$/s,
      (_, path: string, search?: string, fragment?: string) =>
        [
          pathOf(path, route),
          search === undefined ? "" : `?${searchOf(search)}`,
          // Never sent by a browser, so nothing a reader would miss
          fragment ? `#${hidden}` : "",
        ].join(""),
    );
  const recordOf = (
    record: object,
    read: (name: string, value: unknown) => unknown,
  ): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(record).map(([name, value]) => [name, read(name, value)]),
    );

  return {
    url: addressOf(url, routeUrl),
    query:
      typeof query === "object" && query !== null
        ? recordOf(query, valueOf)
        : query,
    headers: recordOf(headers, (name, value) =>
      typeof value === "string" && addressHeaders.has(bare(name))
        ? addressOf(value)
        : valueOf(name, value),
    ),
  };
};

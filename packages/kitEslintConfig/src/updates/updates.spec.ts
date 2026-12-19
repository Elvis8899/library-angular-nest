import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Fetch } from "./registries.js";
import { remind } from "./reminder.js";
import { printUpdates } from "./updates.js";

const npm = "https://registry.npmjs.org";
const hub = "https://registry-1.docker.io/v2";
const stamp = "node_modules/.cache/kit-updates/lastCheck";

let root: string;
let printed: string[];
/** What the registries answer, by URL; any other is a 404 */
let answers: Record<string, unknown>;
let requests: { url: string; init: RequestInit }[];

const write = (files: Record<string, string>) => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
};

const fetch: Fetch = (url, init) => {
  requests.push({ url, init });
  const answer = answers[url];
  if (answer instanceof Error) {
    return Promise.reject(answer);
  }
  if (answer instanceof Response) {
    return Promise.resolve(answer.clone());
  }
  return Promise.resolve(
    answer === undefined
      ? new Response("", { status: 404 })
      : Response.json(answer),
  );
};

const distTags = (name: string) => `${npm}/-/package/${name}/dist-tags`;
const tagsList = (name: string) => `${hub}/${name}/tags/list`;
const audit = `${npm}/-/npm/v1/security/advisories/bulk`;

const lock = (workspaces: object, packages: object, overrides = {}) =>
  // As Bun writes it, with trailing commas
  JSON.stringify({
    lockfileVersion: 2,
    workspaces,
    overrides,
    packages,
  }).replace(/\}$/, ",}");

const oneDependency = (dependency: string, version: string) =>
  lock(
    { "": { name: "app", dependencies: { [dependency]: `^${version}` } } },
    { [dependency]: [`${dependency}@${version}`, "", {}, "sha512-x"] },
  );

const noPackages = lock({ "": { name: "app" } }, {});

const run = async (): Promise<{ code: number; lines: string[] }> => {
  printed = [];
  const code = await printUpdates({
    root,
    fetch,
    print: (line) => printed.push(line),
  });
  return { code, lines: printed };
};

/** The lines under a title, up to the blank one */
const section = (lines: string[], title: string): string[] => {
  const rest = lines.slice(lines.findIndex((line) => line.startsWith(title)));
  return rest.slice(0, rest.indexOf(""));
};

const npmLines = async () => section((await run()).lines, "npm packages");
const imageLines = async () => section((await run()).lines, "Docker images");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "kit-updates-"));
  printed = [];
  requests = [];
  answers = { [audit]: {} };
  write({ "bun.lock": noPackages });
});

afterEach(() => {
  rmSync(root, { recursive: true });
});

describe("printUpdates", () => {
  it("Should say when there's nothing to update", async () => {
    expect(await run()).toEqual({
      code: 0,
      lines: [
        "npm packages: none",
        "",
        "Docker images: none",
        "",
        "Security problems: none",
        "",
        "What .github/dependabot.yml ignores isn't listed.",
      ],
    });
  });

  describe("npm packages", () => {
    it("Should list each package once, with who asks for it and the version installed for them", async () => {
      write({
        "bun.lock": lock(
          {
            "": { name: "app", devDependencies: { husky: "^9.0.0" } },
            backend: {
              name: "api",
              dependencies: {
                "@x/zod": "^4.0.0",
                typescript: "^5.0.0",
                "@app/contracts": "workspace:*",
              },
            },
            frontend: {
              name: "web",
              dependencies: { "@x/zod": "^4.0.0", typescript: "^6.0.0" },
              optionalDependencies: { gone: "1.0.0" },
            },
          },
          {
            husky: ["husky@9.1.7", "", {}, ""],
            "@x/zod": ["@x/zod@4.1.0", "", {}, ""],
            typescript: ["typescript@6.0.3", "", {}, ""],
            "api/typescript": ["typescript@5.9.0", "", {}, ""],
            "@app/contracts": ["@app/contracts@workspace:packages/contracts"],
          },
        ),
      });
      answers[distTags("husky")] = { latest: "9.1.7" };
      answers[distTags("@x%2fzod")] = { latest: "4.10.0" };
      answers[distTags("typescript")] = { latest: "6.0.4" };

      expect(await npmLines()).toEqual([
        "npm packages (3)",
        "  @x/zod      4.1.0 → 4.10.0  backend, frontend",
        "  typescript  5.9.0 → 6.0.4   backend",
        "  typescript  6.0.3 → 6.0.4   frontend",
      ]);
      expect(
        requests.filter(({ url }) => url === distTags("typescript")),
      ).toHaveLength(1);
    });

    it("Should list the root's overrides and an alias by its npm name", async () => {
      write({
        "bun.lock": lock(
          {
            "": {
              name: "app",
              devDependencies: { native: "npm:typescript@^7.0.0" },
            },
          },
          {
            native: ["typescript@7.0.0", "", {}, ""],
            vite: ["vite@8.3.8", "", {}, ""],
          },
          { vite: "~8.3.0" },
        ),
      });
      answers[distTags("typescript")] = { latest: "7.1.0" };
      answers[distTags("vite")] = { latest: "8.3.9" };

      expect(await npmLines()).toEqual([
        "npm packages (2)",
        "  typescript  7.0.0 → 7.1.0  package.json",
        "  vite        8.3.8 → 8.3.9  package.json",
      ]);
    });

    it("Should offer the newest version that isn't held back, deprecated or a prerelease", async () => {
      write({
        "bun.lock": lock(
          {
            "": {
              name: "app",
              dependencies: {
                vite: "8.3.8",
                prisma: "7.0.0",
                ts: "npm:typescript@6",
                rc: "1",
              },
            },
          },
          {
            vite: ["vite@8.3.8", "", {}, ""],
            prisma: ["prisma@7.0.0", "", {}, ""],
            ts: ["typescript@6.0.3", "", {}, ""],
            rc: ["rc@1.0.0-rc.1", "", {}, ""],
          },
        ),
        ".github/dependabot.yml": `
updates:
  - package-ecosystem: bun
    ignore:
      - dependency-name: vite
        versions: [">=8.4.0"]
      - dependency-name: typescript
        update-types: [version-update:semver-major]
  - package-ecosystem: github-actions
`,
      });
      answers[distTags("vite")] = { latest: "8.4.4" };
      answers[`${npm}/vite`] = {
        versions: {
          "8.3.8": {},
          "8.3.9": {},
          "8.3.11": { deprecated: "broken" },
          "8.3.10": {},
          "8.4.4": {},
        },
      };
      // A prerelease published as the latest
      answers[distTags("prisma")] = { latest: "8.0.0-rc.45" };
      answers[`${npm}/prisma`] = {
        versions: {
          "7.0.0": {},
          "7.0.1": {},
          "8.0.0-rc.45": {},
          "9.0.0": {},
          odd: {},
        },
      };
      answers[distTags("typescript")] = { latest: "7.1.2" };
      answers[`${npm}/typescript`] = { versions: { "6.0.3": {}, "7.1.2": {} } };
      answers[distTags("rc")] = { latest: "1.0.0" };

      expect(await npmLines()).toEqual(
        [
          "npm packages (3)",
          "  prisma  7.0.0 → 7.0.1        package.json",
          "  rc      1.0.0-rc.1 → 1.0.0  package.json",
          "  vite    8.3.8 → 8.3.10      package.json",
        ].map((line) =>
          expect.stringMatching(
            new RegExp(
              `^${line.replace(/[().]/g, "\\$&").replace(/ {2,}/g, " {2,}")}$`,
            ),
          ),
        ),
      );
    });

    it("Should note a package npm doesn't show, and go on", async () => {
      write({ "bun.lock": oneDependency("private", "1.0.0") });
      expect(await run()).toMatchObject({ code: 0 });
      expect(await npmLines()).toEqual([
        "npm packages: none",
        "  ! private: registry.npmjs.org answers 404: private, or only here?",
      ]);
    });
  });

  describe("Docker images", () => {
    it("Should find the images of every kind of file, each once under its short name", async () => {
      write({
        ".docker/docker-compose.yml": `
services:
  # image: old/one:1.0
  web: { image: docker.io/library/nginx:1.31.10, restart: always }
  api:
    image: &api \${API_IMAGE:?set}:\${TAG}
  same:
    image: *api
  built:
    image: localhost/app:1.0
  any:
    image: redis:latest
  proxy:
    extra_hosts: ["host.docker.internal:9323"]
`,
        ".github/workflows/ci.yml": `
        run: |
          docker run -d -p 8333:8333 \\
            chrislusf/seaweedfs:4.57 mini -dir=/data
`,
        "web/Dockerfile": `FROM --platform=linux/amd64 nginx:1.31.10@sha256:abc AS web
FROM web
COPY --from=web / /
COPY --from=library/busybox:1.36 /bin/sh /bin/sh
`,
        "scripts/run.sh": `image=quay.io/some/tool:v1.0
# docker run commented/out:1.0
psql postgres:5432
podmanRun network 'docker.io/library/nginx:1.31.10' >/dev/null
`,
        "README.md": "docker run only/told:1.0",
        "node_modules/x/Dockerfile": "FROM not/ours:1.0",
        "worktree/.git": "gitdir: elsewhere",
        "worktree/Dockerfile": "FROM not/ours:1.0",
      });
      answers[tagsList("library/nginx")] = {
        tags: [
          "1.31.10",
          "1.31.9",
          "1.31.11",
          "1.32",
          "latest",
          "1.31.12-alpine",
        ],
      };
      // Its old tags have a shape of their own
      answers[tagsList("chrislusf/seaweedfs")] = {
        tags: ["v3.33", "4.58", "4.58_full", "4.57"],
      };
      answers[tagsList("library/busybox")] = { tags: ["1.36"] };
      answers["https://quay.io/v2/some/tool/tags/list"] = {
        tags: ["v1.1", "1.2"],
      };

      expect(await imageLines()).toEqual([
        "Docker images (3)",
        "  chrislusf/seaweedfs  4.57 → 4.58        .github/workflows/ci.yml",
        "  nginx                1.31.10 → 1.31.11  .docker/docker-compose.yml, scripts/run.sh, web/Dockerfile",
        "  quay.io/some/tool    v1.0 → v1.1        scripts/run.sh",
      ]);
      expect(
        requests.filter(({ url }) => url.includes("/tags/list")),
      ).toHaveLength(4);
    });

    it("Should hold back what dependabot.yml ignores, under any of an image's names", async () => {
      write({
        Dockerfile: [
          "postgres:18",
          "oven/bun:1.4.5",
          "node:26.1-slim",
          "a/two:2.0",
          "a/one:1.0",
          "b/x:1.0.0",
        ]
          .map((image) => `FROM ${image}`)
          .join("\n"),
        ".github/dependabot.yml": `
updates:
  - package-ecosystem: docker
    ignore:
      - dependency-name: oven/*
      - dependency-name: node
        update-types: [version-update:semver-major, version-update:semver-minor]
      - dependency-name: a/two
        versions: ["~> 2.1", ">= 3, < 4"]
      - dependency-name: a/one
        versions: "~> 1"
      - dependency-name: b/x
        versions: ["~> 1.0.0"]
  - package-ecosystem: docker-compose
    ignore:
      - dependency-name: library/postgres
        update-types: [version-update:semver-major]
`,
      });
      answers[tagsList("library/postgres")] = { tags: ["18", "19"] };
      answers[tagsList("oven/bun")] = { tags: ["1.5.0"] };
      answers[tagsList("library/node")] = { tags: ["26.2-slim", "27.0-slim"] };
      answers[tagsList("a/two")] = { tags: ["2.1", "2.9", "3.5", "4.0"] };
      answers[tagsList("a/one")] = { tags: ["1.1", "2.0"] };
      answers[tagsList("b/x")] = { tags: ["1.0.9", "1.1.0"] };

      expect(await imageLines()).toEqual([
        "Docker images (2)",
        "  a/two  2.0 → 4.0      Dockerfile",
        "  b/x    1.0.0 → 1.1.0  Dockerfile",
      ]);
    });

    it("Should say when files name an image at different versions, and when its registry doesn't show it", async () => {
      write({
        "a/Dockerfile": "FROM postgres:17\nFROM nginx:1.0\nFROM only/built:1.0",
        "b/Dockerfile": "FROM postgres:18-alpine\nFROM nginx:1.0-slim",
      });
      answers[tagsList("library/postgres")] = { tags: [] };
      answers[tagsList("library/nginx")] = { tags: [] };
      expect(await imageLines()).toEqual([
        "Docker images: none",
        "  ! postgres is named at 2 versions: 17 in a/Dockerfile; 18 in b/Dockerfile",
        "  ! only/built: registry-1.docker.io answers 404: private, or only here?",
      ]);
    });

    it("Should get an anonymous token when asked for one, and every page of the tags", async () => {
      write({ Dockerfile: "FROM a/b:1.0\nFROM ghcr.io/c/d:1.0" });
      const asksToken =
        (challenge: string, pages: Record<string, () => Response>): Fetch =>
        (url, init) => {
          const page = pages[url];
          const authorized =
            new Headers(init.headers).get("authorization") === "Bearer secret";
          return page === undefined
            ? fetch(url, init)
            : Promise.resolve(
                authorized
                  ? page()
                  : new Response("", {
                      status: 401,
                      headers: { "www-authenticate": challenge },
                    }),
              );
        };
      answers[
        "https://auth.example/token?service=hub&scope=repository%3Aa%2Fb%3Apull"
      ] = { token: "secret" };
      answers[
        "https://ghcr.io/token?service=ghcr.io&scope=repository%3Ac%2Fd%3Apull"
      ] = { access_token: "secret" };
      const ofHub = asksToken(
        'Bearer realm="https://auth.example/token",service="hub",scope="repository:a/b:pull"',
        {
          [tagsList("a/b")]: () =>
            Response.json(
              { tags: ["1.1"] },
              { headers: { link: '</v2/a/b/tags/list?last=1.1>; rel="next"' } },
            ),
          [`${tagsList("a/b")}?last=1.1`]: () =>
            Response.json({ tags: ["1.2"] }),
        },
      );
      const ofGhcr = asksToken('Bearer realm="https://ghcr.io/token"', {
        "https://ghcr.io/v2/c/d/tags/list": () =>
          Response.json({ tags: ["1.3"] }),
      });
      await printUpdates({
        root,
        fetch: (url, init) =>
          (url.startsWith("https://ghcr.io/v2") ? ofGhcr : ofHub)(url, init),
        print: (line) => printed.push(line),
      });
      expect(section(printed, "Docker images")).toEqual([
        "Docker images (2)",
        "  a/b          1.0 → 1.2  Dockerfile",
        "  ghcr.io/c/d  1.0 → 1.3  Dockerfile",
      ]);
    });
  });

  describe("Security problems", () => {
    it("Should name the versions affected and the dependencies that bring them", async () => {
      write({
        "bun.lock": lock(
          {
            "": { name: "app", dependencies: { prisma: "7" } },
            backend: { name: "api", dependencies: { direct: "1" } },
          },
          {
            prisma: [
              "prisma@7.0.0",
              "",
              { dependencies: { "@prisma/config": "7" } },
              "",
            ],
            "@prisma/config": [
              "@prisma/config@7.0.0",
              "",
              { optionalDependencies: { effect: "3" } },
              "",
            ],
            effect: ["effect@3.20.0", "", {}, ""],
            "other/effect": ["effect@4.0.0", "", {}, ""],
            direct: ["direct@1.0.0", "", { dependencies: { effect: "3" } }, ""],
          },
        ),
      });
      for (const name of ["prisma", "direct"]) {
        answers[distTags(name)] = { latest: "1.0.0" };
      }
      const advisory = {
        severity: "high",
        title: "ReDoS",
        url: "https://advisory",
        vulnerable_versions: "<=3.22.0",
      };
      answers[audit] = {
        effect: [advisory, { ...advisory, vulnerable_versions: "<1" }],
        unasked: [advisory],
      };

      const { code, lines } = await run();
      expect(code).toBe(0);
      expect(section(lines, "Security problems")).toEqual([
        "Security problems (1)",
        "  effect 3.20.0  high: ReDoS",
        "    through direct, prisma; https://advisory",
      ]);
      const asked = requests.find(({ url }) => url === audit)?.init.body;
      expect(asked).toBe(
        JSON.stringify({
          prisma: ["7.0.0"],
          "@prisma/config": ["7.0.0"],
          effect: ["3.20.0", "4.0.0"],
          direct: ["1.0.0"],
        }),
      );
    });
  });

  describe("What it can't check", () => {
    it("Should say which registry didn't answer, and print the rest", async () => {
      write({
        "bun.lock": oneDependency("zod", "4.0.0"),
        Dockerfile: "FROM nginx:1.0",
      });
      answers[distTags("zod")] = new TypeError("fetch failed");
      answers[tagsList("library/nginx")] = new Response("", { status: 429 });
      answers[audit] = new Response("<html>");

      expect(await run()).toEqual({
        code: 1,
        lines: [
          "npm packages: not checked, couldn't reach registry.npmjs.org (no internet?)",
          "",
          "Docker images: not checked, couldn't reach registry-1.docker.io (it answered 429)",
          "",
          "Security problems: not checked, couldn't reach registry.npmjs.org (its answer was cut short or isn't JSON)",
          "",
          "What .github/dependabot.yml ignores isn't listed.",
        ],
      });

      answers[audit] = new DOMException("late", "TimeoutError");
      expect((await run()).lines).toContain(
        "Security problems: not checked, couldn't reach registry.npmjs.org (no answer)",
      );
    });

    it("Should ask to run from the repository's root", async () => {
      rmSync(join(root, "bun.lock"));
      expect(await run()).toEqual({
        code: 1,
        lines: ["updates: no bun.lock here: run it from the repository's root"],
      });
    });

    it("Should refuse an ignored version it can't read", async () => {
      write({
        ".github/dependabot.yml": `{ updates: [{ package-ecosystem: npm, ignore: [{ versions: [soon] }] }] }`,
      });
      expect(await run()).toEqual({
        code: 1,
        lines: [
          `updates: .github/dependabot.yml: can't read "soon", a version ignored for *`,
        ],
      });
    });
  });
});

describe("remind", () => {
  const monday = new Date("2026-12-14T12:00:00Z");
  const later = (days: number) =>
    new Date(monday.getTime() + days * 24 * 60 * 60 * 1000);

  const remindOn = async (now: Date, ask: Fetch = fetch): Promise<string[]> => {
    printed = [];
    await remind({
      root,
      fetch: ask,
      print: (line) => printed.push(line),
      now: () => now,
      timeout: 50,
    });
    return printed;
  };

  beforeEach(() => {
    write({
      "bun.lock": oneDependency("zod", "4.0.0"),
      Dockerfile: "FROM nginx:1.0",
    });
    answers[distTags("zod")] = { latest: "4.1.0" };
    answers[tagsList("library/nginx")] = { tags: ["1.1"] };
    answers[audit] = {
      zod: [
        {
          severity: "low",
          title: "A problem",
          url: "https://advisory",
          vulnerable_versions: "*",
        },
      ],
    };
  });

  it("Should print one line at most once a week", async () => {
    expect(await remindOn(monday)).toEqual([
      "2 updates available, 1 security problem: bun run updates",
    ]);
    expect(readFileSync(join(root, stamp), "utf8")).toBe(monday.toISOString());

    requests = [];
    expect(await remindOn(later(6))).toEqual([]);
    expect(requests).toEqual([]);

    expect(await remindOn(later(7))).toHaveLength(1);
  });

  it("Should check again after a time still to come, a wrong clock's", async () => {
    await remindOn(later(30));
    expect(await remindOn(monday)).toHaveLength(1);
  });

  it("Should leave out what there's none of, and say nothing when all is up to date", async () => {
    answers[audit] = {};
    answers[distTags("zod")] = { latest: "4.0.0" };
    expect(await remindOn(monday)).toEqual([
      "1 update available: bun run updates",
    ]);

    answers[tagsList("library/nginx")] = { tags: ["1.0"] };
    expect(await remindOn(later(7))).toEqual([]);
    expect(readFileSync(join(root, stamp), "utf8")).toBe(
      later(7).toISOString(),
    );
  });

  it("Should say nothing without internet, and try again the next time", async () => {
    answers[audit] = new TypeError("fetch failed");
    expect(await remindOn(monday)).toEqual([]);
    expect(existsSync(join(root, stamp))).toBe(false);

    answers[audit] = {};
    expect(await remindOn(monday)).toHaveLength(1);
  });

  it("Should give up on a registry that doesn't answer in time", async () => {
    let ended = false;
    const hangs: Fetch = (_, { signal }) =>
      new Promise(() => {
        signal?.addEventListener("abort", () => (ended = true));
      });
    expect(await remindOn(monday, hangs)).toEqual([]);
    expect(existsSync(join(root, stamp))).toBe(false);
    expect(ended).toBe(true);
  });
});

describe("kit-updates", () => {
  it("Should start under Bun and tell its usage", () => {
    const bin = join(import.meta.dirname, "bin.ts");
    expect(
      execFileSync("bun", [bin, "--help"], { encoding: "utf8" }),
    ).toContain("usage: kit-updates [--reminder]");
  });
});

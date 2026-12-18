import Fastify from "fastify";
import { pinoHttp } from "pino-http";
import { describe, expect, it, vi } from "vitest";
import { createAppLog } from "./appLog.js";
import { logRequests } from "./logger.js";

vi.mock("pino-http", { spy: true });

type Line = Record<string, unknown>;

const reading = () => {
  const lines: Line[] = [];
  const stream = {
    write: (line: string) => {
      lines.push(JSON.parse(line) as Line);
    },
  };
  return { lines, stream };
};

describe("createAppLog", () => {
  it("Should log under the app's name from its level, the time in ISO", () => {
    const { lines, stream } = reading();
    const { logger, requestLog } = createAppLog({
      name: "my-app",
      level: "warn",
      stream,
    });

    logger.info("unheard");
    logger.withContext("Seed").warn({ rows: 2 }, "seeded");

    expect(lines).toEqual([
      {
        level: 40,
        time: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/),
        name: "my-app",
        context: "Seed",
        rows: 2,
        msg: "seeded",
      },
    ]);
    expect(requestLog.logger.level).toBe("warn");
  });

  it("Should build its pino once, when first used, pretty through the app's pino-pretty", () => {
    vi.mocked(pinoHttp).mockReturnValue(pinoHttp({ level: "silent" }));
    vi.mocked(pinoHttp).mockClear();
    const pretty = createAppLog({ name: "a", level: "info", pretty: true });
    expect(pinoHttp).not.toHaveBeenCalled();

    expect(pretty.requestLog).toBe(pretty.requestLog);
    const plain = createAppLog({ name: "a", level: "info" }).requestLog;

    expect(plain).toBeDefined();
    expect(vi.mocked(pinoHttp).mock.calls).toEqual([
      [
        expect.objectContaining({
          transport: {
            target: expect.stringMatching(/^\/.*pino-pretty/),
            options: { singleLine: true },
          },
        }),
      ],
      [expect.not.objectContaining({ transport: expect.anything() })],
    ]);
    vi.mocked(pinoHttp).mockReset();
  });
});

describe("A request's log", () => {
  it.each([
    ["the app's log", createAppLog],
    [
      "a pino-http of the app's own",
      ({ stream }: { stream: { write: (line: string) => void } }) => ({
        requestLog: pinoHttp({}, stream),
      }),
    ],
  ])(
    "Should never hold a credential, with %s, while the route reads it",
    async (_, build) => {
      const { lines, stream } = reading();
      const { requestLog } = build({ name: "a", level: "info", stream });
      const fastify = Fastify();
      logRequests(fastify, requestLog, ["pin"]);
      fastify.get<{ Params: { token: string } }>(
        "/invites/:token",
        (request, reply) => {
          request.raw.log.info("handling");
          return reply.send({
            token: request.params.token,
            url: request.url,
            sent: request.headers.authorization,
          });
        },
      );

      const answer = await fastify.inject({
        url: "/invites/s3cret?pin=s3cret&page=2",
        headers: { authorization: "Bearer s3cret", "user-agent": "spec" },
      });
      await fastify.close();

      expect(answer.json()).toEqual({
        token: "s3cret",
        url: "/invites/s3cret?pin=s3cret&page=2",
        sent: "Bearer s3cret",
      });
      expect(JSON.stringify(lines)).not.toContain("s3cret");
      expect(lines).toHaveLength(2);
      for (const line of lines)
        expect(line.req).toMatchObject({
          id: "req-1",
          method: "GET",
          url: "/invites/[Redacted]?pin=[Redacted]&page=2",
          query: { pin: "[Redacted]", page: "2" },
          headers: { authorization: "[Redacted]", "user-agent": "spec" },
          remoteAddress: "127.0.0.1",
        });
      expect(lines[1]).toMatchObject({
        msg: "request completed",
        res: { statusCode: 200 },
      });
    },
  );

  it("Should hide the cookies an answer sets", async () => {
    const { lines, stream } = reading();
    const fastify = Fastify();
    logRequests(
      fastify,
      createAppLog({ name: "a", level: "info", stream }).requestLog,
    );
    fastify.get("/", (_request, reply) =>
      reply.header("set-cookie", "session=s3cret").send("ok"),
    );

    const answer = await fastify.inject({ url: "/" });
    await fastify.close();

    expect(answer.headers["set-cookie"]).toBe("session=s3cret");
    expect(lines[0]).toMatchObject({
      res: { headers: { "set-cookie": "[Redacted]" } },
    });
  });
});

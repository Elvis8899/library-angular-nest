import { FastifyInstance } from "fastify";

/** The health check, outside the contracts: `GET /check/status`, "ok". */
export const healthCheckPath = "/check/status";

export const registerHealthCheck = (fastify: FastifyInstance): void => {
  fastify.get(healthCheckPath, (_request, reply) => reply.send("ok"));
};

/** The health check in Swagger. */
export const healthCheckDocument = {
  [healthCheckPath]: {
    get: {
      operationId: "serverStatus",
      parameters: [],
      responses: { 200: { description: "" } },
      tags: ["Padrão"],
    },
  },
};

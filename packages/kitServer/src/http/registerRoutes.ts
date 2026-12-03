import type { FastifyInstance, FastifyRequest } from "fastify";
import { FPF } from "../application/monads.js";
import type { Run } from "../application/useCases.js";
import type {
  BoundRoute,
  CheckClass,
  FileContent,
  RouteCheck,
} from "./bindRoutes.js";

/** Where a route is served: the API's prefix (`/v1/`) and the contract's
 * path. */
export const servedPath = (prefix: string, path: string): string =>
  `${prefix}${path}`;

/** Opens in the browser, under its name; the plain one keeps ASCII only. */
export const inlineDisposition = (name: string): string =>
  `inline; filename="${name.replace(/[^\x20-\x7e]|["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`;

export interface RouteServices {
  /** What every route's path starts with: `/v1/`. */
  prefix: string;
  /** Runs a binding's use case (`UseCases`). */
  execute: (run: Run<unknown>) => Promise<unknown>;
  /** The checks every route but a public one passes first, in order (the
   * app's: the token, then the password change, the access and the
   * section). */
  checks: readonly RouteCheck[];
  /** A binding's check that needs services, from the container. */
  resolve: (check: CheckClass) => RouteCheck;
  /** Runs once a request passed its route's checks, before its use case
   * (the app keeps who asks, for the audit). */
  onChecked?: (request: FastifyRequest) => void;
}

const isCheckClass = (check: RouteCheck | CheckClass): check is CheckClass =>
  typeof check === "function";

/**
 * Serves the bound routes on Fastify, each at the prefix and its path: its
 * checks first (none on a public route), then `onChecked`, then its
 * binding's use case (the one its call chooses) runs with
 * the input its call gives it, built per request, and the answer goes out
 * with the route's status and the binding's headers. A route answering nothing sends nothing of
 * what its use case answered; one answering a file's bytes sends them to
 * open in the browser under the file's name.
 */
export const registerRoutes = (
  fastify: FastifyInstance,
  routes: readonly BoundRoute[],
  { prefix, execute, checks: everyRoute, resolve, onChecked }: RouteServices,
): void => {
  // Each class once, whichever routes check with it
  const resolved = new Map<CheckClass, RouteCheck>();
  const instanceOf = (check: RouteCheck | CheckClass): RouteCheck => {
    if (!isCheckClass(check)) return check;
    const known = resolved.get(check) ?? resolve(check);
    resolved.set(check, known);
    return known;
  };
  for (const bound of routes) {
    const { route, binding } = bound;
    const checks = binding.public
      ? []
      : [...everyRoute, ...(binding.checks ?? []).map(instanceOf)];
    const status = route.spec.status ?? 200;
    fastify.route({
      method: route.method,
      url: servedPath(prefix, route.path),
      ...(binding.rateLimit && { config: { rateLimit: binding.rateLimit } }),
      preHandler: async (request) => {
        for (const check of checks) await check.check(request, bound);
        onChecked?.(request);
      },
      handler: async (request, reply) => {
        const { params, query, body } = request;
        // What the route's contract carries, as Fastify parsed it
        const call: unknown = { params, query, body };
        // Its use case (the one the call chooses), with the input the call
        // gives it
        const { run } = binding;
        const bound =
          "options" in run ? run.choose(FPF.unsafeCoerce(call), request) : run;
        const answer = await execute({
          useCase: bound.useCase,
          input: await bound.input(FPF.unsafeCoerce(call), request),
        });
        reply.status(status);
        if (binding.headers) reply.headers(binding.headers);
        if (route.spec.content) {
          const file = FPF.unsafeCoerce<unknown, FileContent>(answer);
          reply
            .header("content-type", file.mimeType)
            .header("content-length", file.body.length);
          if (file.name !== undefined)
            reply.header("content-disposition", inlineDisposition(file.name));
          return reply.send(file.body);
        }
        return route.spec.answers === undefined
          ? reply.send()
          : reply.send(answer);
      },
    });
  }
};

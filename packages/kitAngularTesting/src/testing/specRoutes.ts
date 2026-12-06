// The routes the kit's specs call, registered as an app registers its own
import { route, type ApiRoutesOf } from "@elvis8899/kit-routes";
import { z } from "zod";

const Reason = z.object({ id: z.string(), name: z.string() });
const ReasonRequest = z.object({ name: z.string() });

export const specRoutes = {
  reasons: route.get("reasons", { answers: [Reason] }),
  updateReason: route.put("reasons/:id", {
    body: ReasonRequest,
    answers: Reason,
    errors: ["reason.notFound"],
  }),
  closeReason: route.post("reasons/:id/close", {
    body: z.object({ note: z.string().nullable() }),
  }),
  removeTag: route.delete("reasons/:id/tags/:tag", { status: 204 }),
  file: route.get("files/:id", { content: ["application/pdf"] }),
  preview: route.post("previews", {
    body: ReasonRequest,
    content: ["application/pdf"],
  }),
};

export type SpecRoutes = ApiRoutesOf<{ spec: typeof specRoutes }>;

declare module "@elvis8899/kit-angular" {
  interface ApiRegister {
    routes: SpecRoutes;
  }
}

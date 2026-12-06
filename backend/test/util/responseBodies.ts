import { z } from "zod";

// The parts of answers no contract describes, which the e2e specs read
// (the contracts' routes are read with their own, through e2e.api). Parsing
// checks the answer too, where a cast would only assume its shape

export const SwaggerDocumentBody = z.object({
  info: z.object({ title: z.string() }),
  paths: z.record(z.string(), z.unknown()),
  components: z.object({
    securitySchemes: z.record(z.string(), z.unknown()),
    schemas: z.record(z.string(), z.unknown()),
  }),
});

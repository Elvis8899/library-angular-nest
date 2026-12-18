// The routes the kit's specs call, registered as an app registers its own
import {
  optionalParam,
  page,
  PageQuery,
  route,
  Timestamp,
  type ApiRoutesOf,
} from "@elvis8899/kit-routes";
import { z } from "zod";

const Item = z.object({ id: z.string(), name: z.string() });
const ItemRequest = z.object({ name: z.string() });

export const specRoutes = {
  items: route.get("items", {
    query: PageQuery.extend({
      name: optionalParam(z.string()),
      open: optionalParam(z.stringbool()),
      from: optionalParam(Timestamp),
    }),
    answers: page(Item),
  }),
  item: route.get("items/:id", { answers: Item, errors: ["item.notFound"] }),
  tags: route.get("tags", { answers: [z.string()] }),
  addItem: route.post("items", {
    body: ItemRequest,
    answers: z.object({ id: z.string() }),
    status: 201,
    errors: [["item.nameTaken", "details.itemId: the item with that name"]],
  }),
  updateItem: route.put("items/:id", {
    body: ItemRequest,
    errors: ["item.notFound", "item.nameTaken"],
  }),
  renameAll: route.post("items/renames", { body: ItemRequest.optional() }),
  removeItem: route.delete("items/:id/tags/:tag", {
    status: 204,
    errors: ["item.notFound"],
  }),
  picture: route.get("items/:id/picture", {
    query: z.object({ v: optionalParam(z.string()) }),
    content: ["image/png"],
  }),
  preview: route.post("items/:id/preview", {
    body: ItemRequest,
    content: ["application/pdf"],
  }),
  changePicture: route.put("items/:id/picture", {
    upload: z.object({ caption: z.string(), file: z.unknown() }),
  }),
  refresh: route.post("refresh", {
    body: z.object({ refreshToken: z.string() }),
    answers: z.object({ accessToken: z.string() }),
  }),
};

export type SpecRoutes = ApiRoutesOf<{ spec: typeof specRoutes }>;

declare module "../api/apiRoutes" {
  interface ApiRegister {
    routes: SpecRoutes;
    change: { resource: "users" | "stock"; key?: string; section?: string };
  }
}

declare module "@elvis8899/kit-routes" {
  interface ErrorDetailsOf {
    "item.nameTaken": { itemId: string };
  }
}

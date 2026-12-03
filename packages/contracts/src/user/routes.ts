import { PageQuery, route } from "@elvis8899/kit-routes";
import {
  UserChangesRequest,
  UserPage,
  UserRequest,
  UserResponse,
} from "./schemas.js";

const notFound = "user.notFound";

/** The user module's routes. */
export const userRoutes = {
  users: route.get("users", { query: PageQuery, answers: UserPage }),
  user: route.get("users/:id", { answers: UserResponse, errors: [notFound] }),
  createUser: route.post("users", {
    body: UserRequest,
    status: 201,
    errors: ["user.cpfTaken", "user.emailTaken"],
  }),
  updateUser: route.put("users/:id", {
    body: UserChangesRequest,
    errors: [notFound, "user.cpfTaken", "user.emailTaken"],
  }),
  deleteUser: route.delete("users/:id", {
    errors: [
      notFound,
      // Lending example
      ["user.hasActiveRentals", "um empréstimo dele não terminou"],
    ],
  }),
  deactivateUser: route.post("users/:id/deactivate", {
    errors: [notFound, ["user.deactivateSelf", "a conta é a de quem pede"]],
  }),
  reactivateUser: route.post("users/:id/reactivate", { errors: [notFound] }),
};

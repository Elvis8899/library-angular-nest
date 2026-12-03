import { UserRole } from "@library/contracts";

// What the app's checks read of a route's binding (rolesCheck), beside what
// the HTTP layer knows
declare module "@elvis8899/kit-server" {
  interface BindingOptions {
    // The roles that may call it; none, every logged-in account
    roles?: readonly UserRole[];
  }
}

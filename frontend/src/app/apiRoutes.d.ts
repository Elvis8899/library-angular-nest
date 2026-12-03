import type { ApiRoutes } from "@library/contracts";

// The contracts' routes, which ApiService calls by method and path
declare module "@elvis8899/kit-angular" {
  interface ApiRegister {
    routes: ApiRoutes;
  }
}

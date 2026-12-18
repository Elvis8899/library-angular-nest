import { parseTrustProxy } from "@elvis8899/kit-server";
import "@shared/utils/config/dotenv";

export const envConfig = {
  isProduction: process.env.NODE_ENV === "production",
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
};

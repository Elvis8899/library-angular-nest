import { dayStartIn } from "@elvis8899/kit-server";
import { businessTimeZone } from "@library/contracts";

export { BusinessDate, businessDateOf, YearMonth } from "@library/contracts";

/** The instant a business day starts. */
export const businessDayStart = dayStartIn(businessTimeZone);

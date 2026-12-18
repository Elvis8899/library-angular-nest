import { registerLocaleData } from "@angular/common";
import localePt from "@angular/common/locales/pt";

// The pipes format with en-US data by default; pt-BR needs its own (R$ 39,90
// and 20/10/2026)
registerLocaleData(localePt, "pt-BR");

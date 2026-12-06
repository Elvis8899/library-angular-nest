import { kitAngularTemplates } from "@elvis8899/kit-eslint-config/angularTemplates";

// Angular's template rules, which Oxlint can't run (it parses no templates):
// the .html files and the inline templates. Every other rule is Oxlint's
// (oxlint.config.mts)
export default kitAngularTemplates();

// The specs' setup, as an app's: kit-angular-testing's DOM matchers and the
// kit's texts
import {
  defineGlobalsInjections,
  domMatchers,
} from "@elvis8899/kit-angular-testing";
import { provideKitTexts } from "@elvis8899/kit-angular/i18n";
import { specTexts } from "./specTexts";

expect.extend(domMatchers);
defineGlobalsInjections({
  teardown: { destroyAfterEach: true },
  providers: [provideKitTexts(specTexts)],
});

// Each test's mocks start afresh, as with the apps' `mockReset`
beforeEach(() => {
  vi.resetAllMocks();
});

// The kit's own specs, set up as an app's test setup sets up its own
import { domMatchers } from "../matchers";
import { defineGlobalsInjections } from "../spectator";

expect.extend(domMatchers);

defineGlobalsInjections({ teardown: { destroyAfterEach: true } });

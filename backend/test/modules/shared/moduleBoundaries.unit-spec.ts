import { moduleBoundaries } from "@elvis8899/kit-server/testing";
import { appModules } from "@src/app.modules";

// One container holds every module's providers, so any class could take
// any of them: each module lists what it takes of other modules' among its
// `uses` (`defineModule`), and the kit's check holds every class to its own
// module's providers, the shared infrastructure's (the `shared` module) and
// those uses
describe("[Unit] Module boundaries", () => {
  it("Should keep every module to its uses", () => {
    expect(appModules.length).toBeGreaterThan(5);
    expect(moduleBoundaries(appModules)).toEqual([]);
  });
});

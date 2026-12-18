/** The browser's history as `PlatformLocation` gives it, for what listens to
 * Back: `emit()` is a Back (or Forward) that happened, `forward` and `back`
 * mocks that go nowhere by themselves. */
export const fakeHistory = () => {
  const heard: ((event: PopStateEvent) => void)[] = [];
  return {
    pathname: "/",
    search: "",
    hash: "",
    getBaseHrefFromDOM: () => "/",
    onPopState: (hear: (event: PopStateEvent) => void) => {
      heard.push(hear);
      return () => {
        heard.splice(heard.indexOf(hear), 1);
      };
    },
    onHashChange: () => () => undefined,
    forward: vi.fn<() => void>(),
    back: vi.fn<() => void>(),
    emit: () => {
      heard.forEach((hear) => {
        hear(new PopStateEvent("popstate"));
      });
    },
  };
};

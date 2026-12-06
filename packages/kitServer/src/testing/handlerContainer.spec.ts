import { describe, expect, it } from "vitest";
import { Container } from "../application/container.js";
import {
  UseCaseObserver,
  type UseCaseRun,
} from "../application/useCaseObserver.js";
import { handlerContainer, typedGet } from "./handlerContainer.js";

class Clock {
  now = "default";
}
class StoppedClock extends Clock {
  override now = "stopped";
}
class Silent extends UseCaseObserver {
  ran(_run: UseCaseRun): void {
    return undefined;
  }
}
class Watching extends Silent {}

describe("handlerContainer", () => {
  const defaults = [Clock, { provide: UseCaseObserver, useClass: Silent }];

  it("Should provide the defaults, each replaced by the spec's own", () => {
    expect(handlerContainer({ defaults }).get(Clock).now).toBe("default");
    expect(
      handlerContainer({
        defaults,
        providers: [{ provide: Clock, useClass: StoppedClock }],
      }).get(Clock).now,
    ).toBe("stopped");
  });

  it("Should give its use cases the specs' observer", () => {
    const observer = new Watching();

    const { container, get } = handlerContainer({ defaults, observer });

    expect(get(UseCaseObserver)).toBe(observer);
    expect(container.get(UseCaseObserver)).toBe(observer);
    expect(handlerContainer({ defaults }).get(UseCaseObserver)).toBeInstanceOf(
      Silent,
    );
  });
});

describe("typedGet", () => {
  it("Should get from the container", () => {
    const container = new Container([Clock]);

    expect(typedGet(container)(Clock)).toBe(container.get(Clock));
  });
});

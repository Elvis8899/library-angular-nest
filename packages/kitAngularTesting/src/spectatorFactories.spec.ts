import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  inject,
  Injectable,
  InjectionToken,
  input,
  output,
  Pipe,
  type PipeTransform,
} from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import {
  createComponentFactory,
  createDirectiveFactory,
  createHostFactory,
  createInjectionContextFactory,
  createPipeFactory,
  createServiceFactory,
  createSpyObject,
} from "./spectator";

/** The factories' options and the actions' less common paths */
const GREETING = new InjectionToken<string>("GREETING");

@Injectable({ providedIn: "root" })
class Clock {
  now(): string {
    return "real";
  }
}

@Directive({ selector: "[kitTag]" })
class TagDirective {
  readonly kitTag = input("");
  readonly tagged = output<string>();
}

@Pipe({ name: "shout" })
class ShoutPipe implements PipeTransform {
  transform(text: string): string {
    return `${text.toUpperCase()}!`;
  }
}

@Component({
  selector: "kit-spec-greeter",
  imports: [TagDirective],
  providers: [{ provide: GREETING, useValue: "own" }],
  template: `
    <p class="greeting" kitTag="p" (tagged)="events.push($event)">
      {{ greeting }} {{ name() }}
    </p>
    <input
      name="field"
      (focus)="events.push('focus')"
      (blur)="events.push('blur')"
    />
    <div
      class="box"
      (focus)="events.push('box focus')"
      (custom)="events.push('custom')"
    ></div>
    <button type="button" (click)="events.push('clicked')">Ok</button>
    <svg><circle class="dot"></circle></svg>
  `,
})
class GreeterComponent {
  readonly name = input("");
  readonly greeting = inject(GREETING);
  readonly clock = inject(Clock);
  readonly events: string[] = [];
}

@Component({
  selector: "kit-spec-on-push",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p>{{ clock.now() }}</p>`,
})
class OnPushComponent {
  readonly clock = inject(Clock);
}

describe("spectator's factories and actions", () => {
  describe("an OnPush component", () => {
    const create = createComponentFactory({
      component: OnPushComponent,
      mocks: [Clock],
    });

    it("Should check it when told, though nothing marked it", () => {
      const spectator = create();
      spectator.inject(Clock).now.mockReturnValue("agora");
      spectator.detectChanges();
      expect(spectator.query("p")).toHaveText("agora");
    });
  });

  describe("components", () => {
    const create = createComponentFactory({
      component: GreeterComponent,
      providers: [{ provide: GREETING, useValue: "Olá" }],
      mocks: [Clock],
      detectChanges: false,
    });

    it("Should wait for the test to check it when told, and mock the services", () => {
      const spectator = create({ props: { name: "Ana" } });
      expect(spectator.query(".greeting")).toHaveText("");
      spectator.detectChanges();
      expect(spectator.query(".greeting")).toHaveText("own Ana");
      expect(spectator.inject(GREETING)).toBe("Olá");
      expect(spectator.inject(GREETING, true)).toBe("own");
      expect(spectator.component.clock.now()).toBeUndefined();
      expect(spectator.inject(Clock).now).toHaveBeenCalled();
    });

    it("Should replace a provider for one test, leaving other kinds alone", () => {
      const spectator = create({
        providers: [{ provide: GREETING, useValue: "Oi" }, Clock],
      });
      expect(spectator.inject(GREETING)).toBe("Oi");
    });

    it("Should take an input it doesn't declare by the name given", () => {
      const spectator = create();
      expect(() => {
        spectator.setInput("unknown", 1);
      }).toThrow();
    });

    it("Should click the subject itself, and refuse what isn't an HTMLElement", () => {
      const spectator = create();
      const clicked = vi.fn();
      spectator.element.addEventListener("click", clicked);
      spectator.click();
      expect(clicked).toHaveBeenCalled();
      const text = spectator.get("button").firstChild!;
      expect(() => {
        spectator.click(text as never);
      }).toThrow("Cannot click: [object Text] is not an HTMLElement");
      expect(() => {
        spectator.click(".dot");
      }).toThrow("Cannot click: .dot is not an HTMLElement");
    });

    it("Should focus and blur, firing what the DOM doesn't", () => {
      const spectator = create();
      spectator.focus("input[name='field']");
      spectator.focus(spectator.get(".box"));
      spectator.blur("input[name='field']");
      expect(spectator.component.events).toEqual([
        "focus",
        "blur",
        "box focus",
        "blur",
      ]);
      spectator.focus();
      spectator.blur();
      // An element the browser won't focus (hidden, say): both events fired
      const box = spectator.get<HTMLElement>(".box");
      const before = spectator.get<HTMLElement>("input[name='field']");
      spectator.focus(before);
      vi.spyOn(box, "focus").mockImplementation(() => undefined);
      spectator.component.events.length = 0;
      spectator.focus(box);
      expect(spectator.component.events).toEqual(["blur", "box focus"]);
      expect(() => {
        spectator.focus(".dot");
      }).toThrow("Cannot focus: .dot is not an HTMLElement");
      expect(() => {
        spectator.blur(".missing");
      }).toThrow("Cannot blur: .missing is not an HTMLElement");
    });

    it("Should dispatch an event on an element, a DebugElement or the subject", () => {
      const spectator = create();
      const event = spectator.dispatchFakeEvent(".box", "custom");
      expect(event.bubbles).toBe(false);
      expect(
        spectator.dispatchFakeEvent(
          spectator.debugElement.query(By.css(".box")),
          "custom",
          true,
        ).bubbles,
      ).toBe(true);
      spectator.dispatchFakeEvent(
        new ElementRef(spectator.get(".box")),
        "custom",
      );
      expect(spectator.component.events).toEqual([
        "custom",
        "custom",
        "custom",
      ]);
      const subject = vi.fn();
      spectator.element.addEventListener("custom", subject);
      spectator.dispatchFakeEvent(undefined, "custom");
      expect(subject).toHaveBeenCalled();
      expect(() => spectator.dispatchFakeEvent(".missing", "custom")).toThrow(
        "Cannot dispatch custom: .missing not found",
      );
    });

    it("Should run a template's handler by selector, DebugElement or directive", () => {
      const spectator = create();
      spectator.triggerEventHandler("button", "click", null);
      spectator.triggerEventHandler(
        spectator.debugElement.query(By.css(".box")),
        "custom",
      );
      spectator.triggerEventHandler(TagDirective, "tagged", "tag");
      expect(spectator.component.events).toEqual(["clicked", "custom", "tag"]);
      expect(() => {
        spectator.triggerEventHandler(".missing", "click");
      }).toThrow("Cannot trigger click: .missing not found");
      expect(() => {
        spectator.triggerEventHandler(TagDirective, "tagged", "x", {
          within: null,
        });
      }).toThrow(/^Cannot trigger tagged: class _?TagDirective/);
    });

    it("Should read a directive, by its type, or nothing", () => {
      const spectator = create();
      expect(
        spectator.query(TagDirective, { read: TagDirective })?.kitTag(),
      ).toBe("p");
      expect(spectator.query(".missing", { read: TagDirective })).toBeNull();
      expect(spectator.queryLast(".missing")).toBeNull();
    });
  });

  describe("choosing an option", () => {
    const create = createComponentFactory(GreeterComponent);
    const panel = (id: string, ...options: string[]) => {
      const element = document.createElement("div");
      element.id = id;
      element.innerHTML = options
        .map((option) => `<mat-option>${option}</mat-option>`)
        .join("");
      document.body.append(element);
      return element;
    };

    it("Should choose in the panel an autocomplete owns, or in the document", () => {
      const spectator = create({
        providers: [{ provide: GREETING, useValue: "" }],
      });
      const owned = panel("owned", "Ana", "Bia");
      const field = spectator.get("input[name='field']");
      field.setAttribute("aria-owns", "owned");
      const chosen = vi.fn();
      owned.addEventListener("click", (event) => {
        chosen((event.target as Element).textContent);
      });
      try {
        spectator.chooseOption(field, "Bia");
        field.removeAttribute("aria-owns");
        spectator.chooseOption(field, 0);
        expect(chosen.mock.calls).toEqual([["Bia"], ["Ana"]]);
        expect(() => {
          spectator.chooseOption(spectator.get(".dot"), 0);
        }).toThrow(/^Cannot choose in <circle/);
      } finally {
        owned.remove();
      }
    });
  });

  describe("hosts", () => {
    const createHost = createHostFactory({
      component: GreeterComponent,
      imports: [TagDirective, [ShoutPipe]],
      providers: [{ provide: GREETING, useValue: "Oi" }],
      template: `<section><kit-spec-greeter [name]="name" /></section>`,
      detectChanges: false,
    });

    it("Should create the options' template, checking it when told", () => {
      const spectator = createHost<{ name: string }>(undefined, {
        hostProps: { name: "Ana" },
      });
      expect(spectator.query(".greeting")).toHaveText("");
      spectator.detectChanges();
      expect(spectator.component).toBeInstanceOf(GreeterComponent);
      expect(spectator.query(".greeting")).toHaveText("own Ana");
      expect(spectator.hostElement.querySelector("section")).toExist();
      expect(spectator.hostDebugElement.query(By.css("section"))).toExist();
      // The whole tree, from the host's root
      expect(spectator.queryAll(TagDirective, { root: true })).toHaveLength(1);
    });

    it("Should refuse a template without the component", () => {
      expect(() => createHost("<p></p>")).toThrow(
        /^The template has no _?GreeterComponent$/,
      );
    });
  });

  describe("an empty host", () => {
    const createHost = createHostFactory(GreeterComponent);

    it("Should have no template unless given one", () => {
      expect(() => createHost()).toThrow(/The template has no/);
    });
  });

  describe("directives", () => {
    const createDirective = createDirectiveFactory({
      directive: TagDirective,
      detectChanges: false,
    });

    it("Should give its host's component, and change it", () => {
      const spectator = createDirective<{ tag: string }>(
        `<b [kitTag]="tag">x</b>`,
        { hostProps: { tag: "um" } },
      );
      spectator.detectChanges();
      expect(spectator.directive.kitTag()).toBe("um");
      spectator.setHostInput({ tag: "dois" });
      expect(spectator.directive.kitTag()).toBe("dois");
      expect(spectator.hostComponent.tag).toBe("dois");
    });

    it("Should find one on an ng-template, its element the host's", () => {
      const spectator = createDirective(`<ng-template kitTag="t" />`, {
        detectChanges: true,
      });
      expect(spectator.directive.kitTag()).toBe("t");
      expect(spectator.element).toBe(spectator.fixture.nativeElement);
    });

    it("Should refuse a template without it", () => {
      expect(() => createDirective("<p></p>")).toThrow(
        /^The template has no _?TagDirective$/,
      );
    });
  });

  describe("pipes", () => {
    const createPipe = createPipeFactory(ShoutPipe);
    const createPipeLater = createPipeFactory({ pipe: ShoutPipe });

    it("Should render it in a template, and change the host", () => {
      const spectator = createPipe<{ text: string }>(`{{ text | shout }}`, {
        hostProps: { text: "oi" },
      });
      expect(spectator.element).toHaveText("OI!");
      spectator.setHostInput({ text: "tchau" });
      expect(spectator.element).toHaveText("TCHAU!");
      expect(spectator.hostComponent.text).toBe("tchau");
    });

    it("Should wait for the test to check it when told", () => {
      const spectator = createPipeLater(`{{ "a" | shout }}`, {
        detectChanges: false,
      });
      expect(spectator.element).toHaveText("");
    });
  });

  describe("services and injection contexts", () => {
    const createService = createServiceFactory({
      service: Clock,
      providers: [{ provide: GREETING, useValue: "Oi" }],
    });
    const createContext = createInjectionContextFactory({ mocks: [Clock] });

    it("Should inject, run in the context, and refuse to click what isn't there", () => {
      const spectator = createService({
        providers: [{ provide: GREETING, useValue: "Olá" }],
      });
      expect(spectator.inject(GREETING)).toBe("Olá");
      expect(spectator.runInInjectionContext(() => inject(GREETING))).toBe(
        "Olá",
      );
      expect(spectator.queryLast(".missing")).toBeNull();
      expect(() => {
        spectator.click(undefined);
      }).toThrow("Cannot click: no element (a query found nothing)");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.classList.add("kit-svg");
      document.body.append(svg);
      try {
        expect(() => {
          spectator.click(".kit-svg");
        }).toThrow("Cannot click: .kit-svg is not an HTMLElement");
      } finally {
        svg.remove();
      }
    });

    it("Should give a context whose services are the factory's", () => {
      const spectator = createContext({ providers: [] });
      expect(spectator.inject(Clock).now()).toBeUndefined();
      spectator.detectChanges();
      expect(TestBed.inject(Clock)).toBe(spectator.inject(Clock));
    });
  });

  describe("createSpyObject", () => {
    class WithSetter {
      private _value = "";
      // Only a setter: neither a method nor a getter, left out
      set value(value: string) {
        this._value = value;
      }
      read(): string {
        return this._value;
      }
    }

    it("Should leave out what's neither a method nor a getter", () => {
      const spy = createSpyObject(WithSetter);
      expect("value" in spy).toBe(false);
      expect(vi.isMockFunction(spy.read)).toBe(true);
    });
  });
});

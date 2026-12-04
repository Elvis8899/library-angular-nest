import {
  Component,
  Directive,
  inject,
  Injectable,
  input,
  output,
  signal,
} from "@angular/core";
import { MatSelectModule } from "@angular/material/select";
import { expectTypeOf } from "vitest";
import {
  createComponentFactory,
  createDirectiveFactory,
  createHostFactory,
  createServiceFactory,
  createSpyObject,
  type ElementOf,
  textOf,
} from "./spectator";

/** A mark on an element, for the queries by directive */
@Directive({ selector: "[appMark]" })
class MarkDirective {
  readonly appMark = input("");
}

/** Clicks, keys, typing and a select: what the actions drive */
@Component({
  selector: "kit-spec-subject",
  imports: [MatSelectModule, MarkDirective],
  template: `
    <h2 class="title">
      Fornecedor
      <small>de madeira</small>
    </h2>
    <form>
      <input #field name="name" (input)="name.set(field.value)" />
      <button
        class="save"
        name="save"
        type="button"
        (click)="count.set(count() + 1)"
      >
        Salvar
      </button>
    </form>
    <p class="count">{{ count() }}</p>
    <ul>
      <li appMark="a">Ana</li>
      <li appMark="b">Bia</li>
    </ul>
    <section class="row" data-row="r1"><span class="cell">Um</span></section>
    <section class="row" data-row="r2"><span class="cell">Dois</span></section>
    <input name="keys" (keydown)="keys.push($event.key)" />
    <mat-select name="person" [(value)]="person">
      <mat-option value="ana">Ana</mat-option>
      <mat-option value="bia">Bia Souza</mat-option>
    </mat-select>
    <p class="label">{{ label() }}</p>
  `,
})
class SubjectComponent {
  // An alias on purpose: setInput takes the class's name or the public one
  // eslint-disable-next-line @angular-eslint/no-input-rename
  readonly label = input("", { alias: "caption" });
  readonly saved = output<string>();
  readonly count = signal(0);
  readonly name = signal("");
  readonly person = signal("");
  readonly keys: string[] = [];
}

/** Opens boxes in the document, as a service opens a snack bar */
@Injectable({ providedIn: "root" })
class OpensThings {
  readonly opened = signal(0);
  open(): void {
    const box = document.createElement("div");
    box.className = "opened";
    box.innerHTML = `<button type="button">Fechar ${String(this.opened())}</button>`;
    box.querySelector("button")?.addEventListener("click", () => {
      box.remove();
    });
    document.body.append(box);
    this.opened.update((count) => count + 1);
  }
}

@Injectable({ providedIn: "root" })
class Root {}

describe("spectator", () => {
  const create = createComponentFactory(SubjectComponent);

  describe("queries", () => {
    it("Should type what a selector finds by its last compound's tag", () => {
      const spectator = create();
      expectTypeOf(
        spectator.query("input[name='name']"),
      ).toEqualTypeOf<HTMLInputElement | null>();
      expectTypeOf(
        spectator.get("form button.save"),
      ).toEqualTypeOf<HTMLButtonElement>();
      expectTypeOf(spectator.queryAll("ul > li")).toEqualTypeOf<
        HTMLLIElement[]
      >();
      expectTypeOf(spectator.query(".count")).toEqualTypeOf<Element | null>();
      expectTypeOf(
        spectator.query<HTMLElement>(".count"),
      ).toEqualTypeOf<HTMLElement | null>();
      expectTypeOf(
        spectator.query(MarkDirective),
      ).toEqualTypeOf<MarkDirective | null>();
    });

    it("Should read the tag past [...] and (...) parts, and give up on lists", () => {
      expectTypeOf<
        ElementOf<"li:not(.a b) a[title='x y']">
      >().toEqualTypeOf<HTMLAnchorElement>();
      expectTypeOf<
        ElementOf<`input[name='${string}']`>
      >().toEqualTypeOf<HTMLInputElement>();
      expectTypeOf<ElementOf<"svg path">>().toEqualTypeOf<SVGPathElement>();
      expectTypeOf<ElementOf<"a, button">>().toEqualTypeOf<Element>();
      expectTypeOf<ElementOf<"mat-select">>().toEqualTypeOf<Element>();
      expectTypeOf<ElementOf<string>>().toEqualTypeOf<Element>();
    });

    it("Should look in the component, then in the document, or only there", () => {
      const spectator = create();
      const overlay = document.createElement("aside");
      overlay.className = "overlay-only";
      document.body.append(overlay);
      try {
        expect(spectator.query(".count")).toHaveText("0");
        expect(spectator.query(".overlay-only")).toBe(overlay);
        expect(spectator.query(".count", { root: true })).toExist();
        expect(spectator.queryAll(".overlay-only", { root: true })).toEqual([
          overlay,
        ]);
      } finally {
        overlay.remove();
      }
    });

    it("Should look only within an element, and find nothing within none", () => {
      const spectator = create();
      const second = spectator.get("[data-row='r2']");
      expect(spectator.query(".cell", { within: second })).toHaveText("Dois");
      expect(spectator.queryAll(".cell", { within: second })).toHaveLength(1);
      expect(spectator.query(".cell", { within: null })).not.toExist();
      expect(spectator.queryAll(".cell", { within: undefined })).toEqual([]);
      expect(() => spectator.get(".cell", { within: null })).toThrow(
        "Not found: .cell",
      );
    });

    it("Should find directives, within an element and by what they read", () => {
      const spectator = create();
      expect(spectator.queryAll(MarkDirective).map((d) => d.appMark())).toEqual(
        ["a", "b"],
      );
      // Inside the element, as querySelector looks: the list's first mark
      const marks = spectator.get("ul");
      expect(spectator.get(MarkDirective, { within: marks }).appMark()).toBe(
        "a",
      );
      expect(spectator.query(MarkDirective, { within: null })).toBeNull();
      expect(spectator.query("li", { read: MarkDirective })?.appMark()).toBe(
        "a",
      );
    });

    it("Should give the last one found, and throw for none with get and getAll", () => {
      const spectator = create();
      expect(spectator.queryLast("li")).toHaveText("Bia");
      expect(spectator.getAll("li")).toHaveLength(2);
      expect(() => spectator.get(".missing")).toThrow("Not found: .missing");
      expect(() => spectator.getAll(".missing")).toThrow("Not found: .missing");
      // The class's name, as the build gives it
      expect(() => spectator.get(MarkDirective, { within: null })).toThrow(
        /^Not found: _?MarkDirective$/,
      );
    });
  });

  describe("texts", () => {
    it("Should read a text as a person does, spaces collapsed and trimmed", () => {
      const spectator = create();
      expect(spectator.text("h2")).toBe("Fornecedor de madeira");
      expect(spectator.text(spectator.get("h2"))).toBe("Fornecedor de madeira");
      expect(spectator.texts("li")).toEqual(["Ana", "Bia"]);
      expect(
        spectator.text(".cell", { within: spectator.get("[data-row='r1']") }),
      ).toBe("Um");
      expect(textOf(null)).toBe("");
    });

    it("Should throw for a missing element, never read it as empty", () => {
      const spectator = create();
      expect(() => spectator.text(".missing")).toThrow("Not found: .missing");
    });
  });

  describe("actions", () => {
    it("Should click and check, and throw for what isn't there", () => {
      const spectator = create();
      spectator.click("button.save");
      spectator.click(spectator.get("button.save"));
      expect(spectator.query(".count")).toHaveText("2");
      expect(() => spectator.click(spectator.query(".missing"))).toThrow(
        "Cannot click: no element (a query found nothing)",
      );
      expect(() => spectator.click(".missing")).toThrow("Not found: .missing");
    });

    it("Should type in a field, firing input", () => {
      const spectator = create();
      spectator.typeInElement("Ana", "input[name='name']");
      expect(spectator.component.name()).toBe("Ana");
      expect(() => spectator.typeInElement("x", "button.save")).toThrow(
        "Cannot type in button.save: not an input or a textarea",
      );
    });

    it("Should press a key on an element or the document, bubbling", () => {
      const spectator = create();
      const pressed: string[] = [];
      const listen = (event: Event) => {
        pressed.push((event as KeyboardEvent).key);
      };
      document.addEventListener("keydown", listen);
      try {
        const event = spectator.keydown("input[name='keys']", "Enter");
        spectator.keydown(document, "Escape");
        expect(event.key).toBe("Enter");
        expect(spectator.component.keys).toEqual(["Enter"]);
        expect(pressed).toEqual(["Enter", "Escape"]);
        expect(() => spectator.keydown(".missing", "Enter")).toThrow(
          "Cannot press Enter: .missing not found",
        );
      } finally {
        document.removeEventListener("keydown", listen);
      }
    });

    it("Should choose a select's option by its text or its place", () => {
      const spectator = create();
      spectator.chooseOption("mat-select[name='person']", "Bia");
      expect(spectator.component.person()).toBe("bia");
      spectator.chooseOption("mat-select[name='person']", 0);
      expect(spectator.component.person()).toBe("ana");
      spectator.chooseOption("mat-select[name='person']", -1);
      expect(spectator.component.person()).toBe("bia");
    });

    it("Should choose only in the panel the select opened, not in one closed before", () => {
      const spectator = create();
      // A panel closed earlier, still in the overlay with the same texts
      const stale = document.createElement("div");
      stale.innerHTML =
        "<mat-option>Ana</mat-option><mat-option>Zé</mat-option>";
      document.body.prepend(stale);
      try {
        spectator.chooseOption("mat-select[name='person']", "Ana");
        expect(spectator.component.person()).toBe("ana");
        expect(() =>
          spectator.chooseOption("mat-select[name='person']", "Zé"),
        ).toThrow(
          'Cannot choose "Zé" in mat-select[name=\'person\']: its options are ["Ana","Bia Souza"]',
        );
      } finally {
        stale.remove();
      }
    });

    it("Should say when there's no select to choose in", () => {
      const spectator = create();
      expect(() => spectator.chooseOption("mat-select[name='x']", 0)).toThrow(
        "Cannot choose in mat-select[name='x']: no such select",
      );
    });

    it("Should set inputs by the class's name or the public one", () => {
      const spectator = create();
      spectator.setInput("label", "pela classe");
      expect(spectator.query(".label")).toHaveText("pela classe");
      spectator.setInput({ label: "por objeto" });
      expect(spectator.query(".label")).toHaveText("por objeto");
      spectator.setInput("caption", "pelo nome público");
      expect(spectator.query(".label")).toHaveText("pelo nome público");
    });

    it("Should give an output to subscribe to", () => {
      const spectator = create();
      const saved = vi.fn();
      spectator.output("saved").subscribe(saved);
      spectator.component.saved.emit("x");
      expect(saved).toHaveBeenCalledWith("x");
    });
  });

  describe("hosts and directives", () => {
    const createHost = createHostFactory(SubjectComponent);
    const createDirective = createDirectiveFactory(MarkDirective);

    it("Should put the component in the spec's template, and change the host", () => {
      const spectator = createHost<{ caption: string }>(
        `<kit-spec-subject [caption]="caption" />`,
        { hostProps: { caption: "primeiro" } },
      );
      expect(spectator.query(".label")).toHaveText("primeiro");
      spectator.setHostInput({ caption: "segundo" });
      expect(spectator.query(".label")).toHaveText("segundo");
    });

    it("Should find the directive in its template", () => {
      const spectator = createDirective(`<p appMark="x">Marcado</p>`);
      expect(spectator.directive.appMark()).toBe("x");
      expect(spectator.element).toHaveText("Marcado");
    });
  });

  describe("services", () => {
    const createService = createServiceFactory(OpensThings);

    afterEach(() => {
      for (const each of document.querySelectorAll(".opened")) each.remove();
    });

    it("Should query the document, where what a service opens is", () => {
      const spectator = createService();
      spectator.service.open();
      spectator.service.open();
      const newest = spectator.queryLast(".opened");
      expect(spectator.queryAll(".opened")).toHaveLength(2);
      expect(spectator.text("button", { within: newest })).toBe("Fechar 1");
      expect(spectator.query("button", { within: null })).toBeNull();
      spectator.click(spectator.get("button", { within: newest }));
      expect(spectator.queryAll(".opened")).toHaveLength(1);
      expect(() => spectator.get(".missing")).toThrow("Not found: .missing");
      expect(() => spectator.click(spectator.query(".missing"))).toThrow(
        "Cannot click: no element (a query found nothing)",
      );
    });
  });

  describe("createSpyObject", () => {
    class Service {
      // A getter on purpose: createSpyObject makes getters plain properties
      // eslint-disable-next-line @typescript-eslint/class-literal-property-style
      get current(): string {
        return "real";
      }
      load(): string {
        return "real";
      }
      save(): string {
        return "real";
      }
    }

    it("Should mock the methods, make the getters plain and keep the template's", () => {
      const save = vi.fn(() => "given");
      const mock = createSpyObject(Service, { save });
      expect(mock.load()).toBeUndefined();
      expect(mock.load).toHaveBeenCalled();
      expect(mock.save()).toBe("given");
      expect(mock.current).toBeUndefined();
      mock.castToWritable().current = "set";
      expect(mock.current).toBe("set");
    });
  });

  it("Should inject from the test's injector or the component's", () => {
    const spectator = create();
    expect(spectator.inject(Root)).toBeInstanceOf(Root);
    expect(spectator.runInInjectionContext(() => inject(Root))).toBe(
      spectator.inject(Root),
    );
  });
});

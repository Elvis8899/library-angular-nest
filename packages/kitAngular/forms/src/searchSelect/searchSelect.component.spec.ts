import { LiveAnnouncer } from "@angular/cdk/a11y";
import { Component, Provider, signal } from "@angular/core";
import { FormControl, Validators } from "@angular/forms";
import { MATERIAL_ANIMATIONS } from "@angular/material/core";
import { MatFormFieldModule } from "@angular/material/form-field";
import { MatSelect, MatSelectModule } from "@angular/material/select";
import {
  createComponentFactory,
  createHostFactory,
  textOf,
  type SpectatorHost,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService } from "@ngx-translate/core";
import { PersonSelectComponent, type Person } from "./personSelect.component";
import {
  SearchSelectComponent,
  type SelectOption,
} from "./searchSelect.component";

const operations: SelectOption[] = [
  { value: "reactivate", label: "Reativou uma máquina" },
  { value: "arrive", label: "Registrou a chegada a uma parada" },
  { value: "old", label: "Apagou um item", active: false },
  { value: "close", label: "Encerrou uma ordem" },
];

describe("SearchSelectComponent", () => {
  let spectator: SpectatorHost<SearchSelectComponent>;
  const createHost = createHostFactory({
    component: SearchSelectComponent,
    providers: [provideTranslateService()],
  });
  const tick = async () => {
    spectator.detectChanges();
    await spectator.fixture.whenStable();
  };
  const open = async () => {
    spectator.click("mat-select .mat-mdc-select-trigger");
    await tick();
    return spectator.get<HTMLInputElement>("input.option-search", {
      root: true,
    });
  };
  const labels = () => spectator.texts("mat-option", { root: true });
  const typeIn = async (search: HTMLInputElement, text: string) => {
    spectator.typeInElement(text, search);
    await tick();
  };

  describe("on a form's control", () => {
    const control = new FormControl<string | null>(null, Validators.required);

    beforeEach(() => {
      control.reset(null);
      spectator = createHost(
        `<app-search-select
          [control]="control"
          [options]="options"
          [first]="[{ value: null, label: 'tasks.any' }]"
          [last]="[{ value: 'other', label: 'tasks.other' }]"
          error="tasks.required"
          hint="tasks.kind"
          label="tasks.kind"
          name="operation"
        />`,
        { hostProps: { control, options: operations } },
      );
    });

    it("Should list the active options in their language's order, between the fixed ones", async () => {
      // Act
      const search = await open();
      // Assert
      expect(document.activeElement).toBe(search);
      expect(search).toHaveAttribute("placeholder", "searchSelect.search");
      expect(search).toHaveAttribute("aria-label", "searchSelect.search");
      expect(labels()).toEqual([
        "tasks.any",
        "Encerrou uma ordem",
        "Reativou uma máquina",
        "Registrou a chegada a uma parada",
        "tasks.other",
      ]);
      expect(spectator.query("mat-label")).toHaveText("tasks.kind");
      expect(spectator.query("mat-select")).toHaveAttribute(
        "name",
        "operation",
      );
    });

    it("Should filter by every word typed, ignoring accents, case and spaces, keeping the one picked", async () => {
      // Arrange
      control.setValue("close");
      const search = await open();
      // Act
      await typeIn(search, "  REGISTROU   parada ");
      // Assert: the fixed ones stay, and so does the one picked
      expect(labels()).toEqual([
        "tasks.any",
        "Encerrou uma ordem",
        "Registrou a chegada a uma parada",
        "tasks.other",
      ]);
      expect(
        spectator.query(".option-search-none", { root: true }),
      ).not.toExist();
      // Act
      await typeIn(search, "maquína");
      // Assert
      expect(labels()).toContain("Reativou uma máquina");
      // Act
      await typeIn(search, "nada disso");
      // Assert
      expect(spectator.query(".option-search-none", { root: true })).toHaveText(
        "searchSelect.none",
      );
    });

    it("Should make the first option found the one Enter picks", async () => {
      // Arrange
      const search = await open();
      // Act
      await typeIn(search, "chegada");
      // Assert
      expect(spectator.get(MatSelect)._keyManager.activeItem?.value).toBe(
        "arrive",
      );
    });

    it("Should make it so over the option picked before, which stays listed", async () => {
      // Arrange
      control.setValue("close");
      const search = await open();
      // Act
      await typeIn(search, "chegada");
      // Assert
      expect(labels()).toContain("Encerrou uma ordem");
      const active = spectator.get(MatSelect)._keyManager.activeItem;
      expect(active?.value).toBe("arrive");
      expect(search).toHaveAttribute("aria-activedescendant", active?.id);
    });

    it("Should leave the active option alone when the search finds nothing", async () => {
      // Arrange
      const search = await open();
      const manager = spectator.get(MatSelect)._keyManager;
      const active = manager.activeItem;
      // Act
      await typeIn(search, "nada disso");
      // Assert
      expect(manager.activeItem).toBe(active);
    });

    it("Should pick nothing when it closes right after the typing", async () => {
      // Arrange
      const search = await open();
      // Act
      search.value = "chegada";
      search.dispatchEvent(new Event("input"));
      spectator.get(MatSelect).close();
      await tick();
      // Assert
      expect(control.value).toBeNull();
      expect(control.dirty).toBe(false);
    });

    it("Should start blank each time it opens", async () => {
      // Arrange
      await typeIn(await open(), "chegada");
      // Act
      spectator.click(
        spectator.get<HTMLElement>(".cdk-overlay-backdrop", { root: true }),
      );
      await tick();
      const search = await open();
      // Assert
      expect(search.value).toBe("");
      expect(labels()).toHaveLength(5);
    });

    it("Should keep the keys typed in the search from the select, but those that leave, move and pick", async () => {
      // Arrange
      const search = await open();
      const heard = vi.fn();
      spectator
        .get(".mat-mdc-select-panel", { root: true })
        .addEventListener("keydown", heard);
      const reaches = (key: string) => {
        heard.mockClear();
        search.dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true }),
        );
        return heard.mock.calls.length > 0;
      };
      // Assert
      expect(
        [
          " ",
          "a",
          "Home",
          "Enter",
          "ArrowDown",
          "ArrowUp",
          "Tab",
          "Escape",
        ].map(reaches),
      ).toEqual([false, false, false, true, true, true, true, true]);
    });

    it("Should offer an inactive option only while it's the one picked, marked", async () => {
      // Arrange
      control.setValue("old");
      // Act
      await open();
      // Assert
      expect(labels()).toContain("Apagou um item (searchSelect.inactive)");
      expect(
        spectator.query(".mat-mdc-form-field-hint-wrapper mat-hint"),
      ).toHaveText("tasks.kind");
      // Act
      spectator.click(
        spectator.get<HTMLElement>(".cdk-overlay-backdrop", { root: true }),
      );
      control.setValue(null);
      await tick();
      await open();
      // Assert
      expect(labels().join()).not.toContain("Apagou");
    });

    it("Should show its error once touched without a value", () => {
      // Act
      control.markAsTouched();
      spectator.detectChanges();
      // Assert
      expect(spectator.query("mat-error")).toHaveText("tasks.required");
    });
  });

  describe("on a signal", () => {
    const value = signal<string | null>("reactivate");
    const values = signal<string[]>([]);

    it("Should set the value bound, and follow it", async () => {
      // Arrange
      spectator = createHost(
        `<app-search-select [(value)]="value" [options]="options" label="tasks.kind" />`,
        { hostProps: { value, options: operations } },
      );
      await tick();
      // Act
      spectator.chooseOption("mat-select", "Encerrou uma ordem");
      // Assert
      expect(value()).toBe("close");
      // A pick isn't a form's change: the screen says what it means
      expect(spectator.component.formControl().dirty).toBe(false);
      // Act
      value.set("arrive");
      await tick();
      // Assert
      expect(spectator.query(".mat-mdc-select-value")).toHaveText(
        "Registrou a chegada a uma parada",
      );
      expect(spectator.query("mat-select")).not.toHaveAttribute("name");
      expect(spectator.query("mat-hint")).not.toExist();
    });

    it("Should set the value bound to none on the empty choice", async () => {
      // Arrange
      spectator = createHost(
        `<app-search-select [(value)]="value" [first]="[{ value: null, label: 'tasks.any' }]" [options]="options" label="tasks.kind" />`,
        { hostProps: { value, options: operations } },
      );
      await tick();
      // Act
      spectator.chooseOption("mat-select", "tasks.any");
      // Assert
      expect(value()).toBeNull();
    });

    it("Should set the values bound when it picks several", async () => {
      // Arrange
      spectator = createHost(
        `<app-search-select [(values)]="values" [options]="options" label="tasks.kind" multiple />`,
        { hostProps: { values, options: operations } },
      );
      await tick();
      // Act
      spectator.chooseOption("mat-select", "Encerrou uma ordem");
      // Assert
      expect(values()).toEqual(["close"]);
    });

    it("Should say there's nothing to offer", async () => {
      // Arrange
      spectator = createHost(
        `<app-search-select [options]="[]" empty="tasks.nobody" label="tasks.kind" />`,
      );
      // Act
      await open();
      // Assert
      const none = spectator.get("mat-option", { root: true });
      expect(none).toHaveText("tasks.nobody");
      expect(none).toHaveClass("mdc-list-item--disabled");
    });

    it("Should keep the order given when ordered, and note and hold an option", async () => {
      // Arrange
      spectator = createHost(
        `<app-search-select [options]="options" label="tasks.kind" ordered />`,
        {
          hostProps: {
            options: [
              { value: "b", label: "Pinho 100x20" },
              {
                value: "a",
                label: "Pinho 20x20",
                disabled: true,
                note: "tasks.kind",
              },
            ],
          },
        },
      );
      // Act
      await open();
      // Assert
      const options = spectator.queryAll("mat-option", { root: true });
      expect(options).toHaveText(["Pinho 100x20", "Pinho 20x20 tasks.kind"]);
      expect(options[1]).toHaveClass("mdc-list-item--disabled");
      expect(spectator.query(".small-note", { root: true })).toHaveText(
        "tasks.kind",
      );
    });

    it("Should not open without anything to offer nor an empty text", async () => {
      // Arrange
      spectator = createHost(
        `<app-search-select [options]="[]" label="tasks.kind" />`,
      );
      // Act
      spectator.click("mat-select .mat-mdc-select-trigger");
      await tick();
      // Assert
      expect(spectator.query("mat-option", { root: true })).not.toExist();
    });
  });
});

describe("SearchSelectComponent over records", () => {
  let spectator: SpectatorHost<SearchSelectComponent>;
  const createHost = createHostFactory({
    component: SearchSelectComponent,
    providers: [provideTranslateService()],
  });
  interface Packaging {
    code: string;
    content: number;
  }
  const box: Packaging = { code: "CX", content: 12 };
  const bag: Packaging = { code: "SC", content: 25 };
  const packagings: SelectOption<Packaging>[] = [
    { value: box, label: "Caixa (12 KG)" },
    { value: bag, label: "Saco (25 KG)" },
  ];

  it("Should hold the record picked, a text of its own for the empty choice, and find it by search", async () => {
    // Arrange
    const control = new FormControl<Packaging | null>(bag);
    spectator = createHost(
      `<app-search-select [control]="control" [first]="[{ value: null, text: 'Quilograma (KG)' }]" [options]="options" label="tasks.kind" />`,
      { hostProps: { control, options: packagings } },
    );
    spectator.detectChanges();
    await spectator.fixture.whenStable();
    // Assert
    expect(spectator.query(".mat-mdc-select-value")).toHaveText("Saco (25 KG)");
    // Act
    spectator.click("mat-select .mat-mdc-select-trigger");
    await spectator.fixture.whenStable();
    spectator.typeInElement(
      "caixa",
      spectator.get("input.option-search", { root: true }),
    );
    spectator.detectChanges();
    await spectator.fixture.whenStable();
    // Assert
    expect(spectator.texts("mat-option", { root: true })).toEqual([
      "Quilograma (KG)",
      "Caixa (12 KG)",
      "Saco (25 KG)",
    ]);
    expect(spectator.get(MatSelect)._keyManager.activeItem?.value).toBe(box);
    // Act
    spectator.chooseOption("mat-select", "Quilograma (KG)");
    // Assert
    expect(control.value).toBeNull();
  });

  it("Should compare the records by the function given", async () => {
    // Arrange: a copy of the one picked, as a reload gives
    const control = new FormControl<Packaging | null>({ ...box });
    const sameCode = (a: unknown, b: unknown) =>
      (a as Packaging | null)?.code === (b as Packaging | null)?.code;
    spectator = createHost(
      `<app-search-select [compareWith]="sameCode" [control]="control" [options]="options" label="tasks.kind" />`,
      { hostProps: { control, options: packagings, sameCode } },
    );
    spectator.detectChanges();
    await spectator.fixture.whenStable();
    // Assert
    expect(spectator.query(".mat-mdc-select-value")).toHaveText(
      "Caixa (12 KG)",
    );
  });

  it("Should take a cleared control's null as none picked when it picks several", async () => {
    // Arrange
    const control = new FormControl<Packaging[] | null>(null);
    spectator = createHost(
      `<app-search-select [control]="control" [options]="options" label="tasks.kind" multiple />`,
      { hostProps: { control, options: packagings } },
    );
    spectator.detectChanges();
    await spectator.fixture.whenStable();
    // Act
    spectator.chooseOption("mat-select", "Saco (25 KG)");
    // Assert
    expect(control.value).toEqual([bag]);
  });

  it("Should leave the value bound alone when a control's value isn't text", async () => {
    // Arrange
    const value = signal<string | null>("x");
    spectator = createHost(
      `<app-search-select [(value)]="value" [options]="options" label="tasks.kind" />`,
      { hostProps: { value, options: packagings } },
    );
    spectator.detectChanges();
    await spectator.fixture.whenStable();
    // Act
    spectator.chooseOption("mat-select", "Saco (25 KG)");
    // Assert
    expect(value()).toBeNull();
  });
});

describe("PersonSelectComponent", () => {
  let spectator: SpectatorHost<PersonSelectComponent>;
  const createHost = createHostFactory({
    component: PersonSelectComponent,
    providers: [provideTranslateService()],
  });
  const people: Person[] = [
    { id: "w1", name: "Zé Ninguém", note: "tasks.kind" },
    { id: "w2", name: "Ângela Souza", active: true },
    { id: "w3", name: "Bruno Lima", active: false },
  ];

  it("Should offer the people by name, in order, the inactive one only while picked", async () => {
    // Arrange
    const control = new FormControl<string[]>(["w3"], { nonNullable: true });
    spectator = createHost(
      `<app-person-select [control]="control" [people]="people" hint="tasks.kind" label="tasks.assignees" multiple />`,
      { hostProps: { control, people } },
    );
    spectator.detectChanges();
    await spectator.fixture.whenStable();
    // Act
    spectator.click("mat-select .mat-mdc-select-trigger");
    // Assert
    expect(spectator.texts("mat-option", { root: true })).toEqual([
      "Ângela Souza",
      "Bruno Lima (searchSelect.inactive)",
      "Zé Ninguém tasks.kind",
    ]);
    // Act
    spectator.chooseOption("mat-select", "Zé Ninguém");
    // Assert
    expect(control.value).toEqual(["w3", "w1"]);
  });

  it("Should take what any search select takes", async () => {
    // Arrange
    const control = new FormControl<string | null>(null, Validators.required);
    spectator = createHost(
      `<app-person-select
        [control]="control"
        [people]="[]"
        [first]="[{ value: null, label: 'tasks.any' }]"
        [last]="[{ value: 'other', label: 'tasks.other' }]"
        empty="tasks.nobody"
        error="tasks.required"
        hint="tasks.kind"
        label="tasks.assignees"
        hideRequiredMarker
      />`,
      { hostProps: { control } },
    );
    control.markAsTouched();
    spectator.detectChanges();
    // Act
    spectator.click("mat-select .mat-mdc-select-trigger");
    await spectator.fixture.whenStable();
    const search = spectator.get("input.option-search", { root: true });
    spectator.keydown(search, "n");
    spectator.typeInElement("ninguém", search);
    // Assert
    expect(spectator.texts("mat-option", { root: true })).toEqual([
      "tasks.any",
      "tasks.nobody",
      "tasks.other",
    ]);
    expect(spectator.query(".option-search-none", { root: true })).toExist();
    // Touched without a value, the error takes the hint's place
    expect(spectator.query("mat-error")).toHaveText("tasks.required");
  });
});

describe("SearchSelectComponent by keyboard, mouse and screen reader", () => {
  let spectator: SpectatorHost<SearchSelectComponent>;
  const announce = vi.fn(() => Promise.resolve());
  const createHost = createHostFactory({
    component: SearchSelectComponent,
    providers: [
      provideTranslateService(),
      { provide: LiveAnnouncer, useValue: { announce } },
    ],
  });
  const settle = async () => {
    spectator.detectChanges();
    await spectator.fixture.whenStable();
  };
  const create = async (
    attributes = "",
    hostProps = {},
    providers: Provider[] = [],
  ) => {
    spectator = createHost(
      `<app-search-select [options]="options" label="tasks.kind" ${attributes} />`,
      { hostProps: { options: operations, ...hostProps }, providers },
    );
    await settle();
  };
  const trigger = () => spectator.get<HTMLElement>("mat-select");
  const panel = () =>
    spectator.get<HTMLElement>(".mat-mdc-select-panel", { root: true });
  const search = () =>
    spectator.get<HTMLInputElement>("input.option-search", { root: true });
  const list = () => spectator.get('[role="listbox"]', { root: true });
  const isOpen = () => spectator.get(MatSelect).panelOpen;
  // As the browser sends it: from what has the focus, up through the panel and
  // the field. Material reads the keyCode alone
  const codes: Record<string, number> = {
    Tab: 9,
    Enter: 13,
    Escape: 27,
    " ": 32,
    End: 35,
    Home: 36,
    ArrowUp: 38,
    ArrowDown: 40,
  };
  const press = async (key: string) => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- Material's select reads the keyCode alone
        keyCode: codes[key] ?? key.toUpperCase().charCodeAt(0),
        bubbles: true,
        cancelable: true,
      }),
    );
    await settle();
  };
  const open = async () => {
    trigger().focus();
    await press("Enter");
  };
  const clickWith = async (pointerType: string, on: Element) => {
    on.dispatchEvent(new PointerEvent("click", { pointerType, bubbles: true }));
    await settle();
  };
  // A browser runs what the first listener of a click leaves waiting, the
  // list's opening, before the next ones: here it opens before the click
  const openWith = async (pointerType: string) => {
    spectator.get(MatSelect).open();
    await settle();
    await clickWith(
      pointerType,
      spectator.get("mat-select .mat-mdc-select-trigger"),
    );
  };
  // The option the search names, by its text
  const named = () => {
    const id = search().getAttribute("aria-activedescendant");
    return id && textOf(document.getElementById(id));
  };

  // A browser with popovers has the panel inside the field the first time it
  // opens, where a key reaches both; happy-dom has no popovers
  beforeEach(() => {
    Object.assign(HTMLElement.prototype, {
      showPopover: () => undefined,
      hidePopover: () => undefined,
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
  });

  it("Should move one option per arrow and pick once with Enter, closing the list", async () => {
    // Arrange
    const value = signal<string | null>(null);
    await create('[(value)]="value"', { value });
    await open();
    expect(trigger().contains(panel())).toBe(true);
    expect(named()).toBe("Encerrou uma ordem");
    // Act
    await press("ArrowDown");
    // Assert
    expect(named()).toBe("Reativou uma máquina");
    // Act
    await press("ArrowDown");
    await press("ArrowUp");
    // Assert
    expect(named()).toBe("Reativou uma máquina");
    // Act
    await press("Enter");
    // Assert
    expect(value()).toBe("reactivate");
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger());
  });

  it("Should pick once with Enter when it picks several, staying open", async () => {
    // Arrange
    const values = signal<string[]>([]);
    await create('[(values)]="values" multiple', { values });
    await open();
    // Act
    await press("Enter");
    // Assert
    expect(values()).toEqual(["close"]);
    expect(isOpen()).toBe(true);
    // Act
    search().focus();
    await press("Enter");
    // Assert
    expect(values()).toEqual([]);
  });

  it("Should keep text keys in the search, close on Escape, and pick and leave on Tab", async () => {
    // Arrange
    const value = signal<string | null>(null);
    await create('[(value)]="value"', { value });
    await open();
    // Act
    await press("End");
    await press("Home");
    await press(" ");
    await press("r");
    // Assert
    expect(named()).toBe("Encerrou uma ordem");
    expect(isOpen()).toBe(true);
    // Act
    await press("Escape");
    // Assert
    expect(isOpen()).toBe(false);
    expect(value()).toBeNull();
    // Act
    await open();
    await press("ArrowDown");
    await press("Tab");
    // Assert
    expect(isOpen()).toBe(false);
    expect(value()).toBe("reactivate");
  });

  it("Should focus the search when a mouse opens it, and leave it on the field when a finger does", async () => {
    // Arrange
    await create("multiple");
    // Act
    await openWith("mouse");
    // Assert
    expect(document.activeElement).toBe(search());
    // Act: a pick gives the focus to the field, as Material does
    await clickWith("mouse", spectator.get("mat-option", { root: true }));
    // Assert
    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(trigger());
    // Act
    await press("Escape");
    await openWith("touch");
    // Assert
    expect(isOpen()).toBe(true);
    expect(document.activeElement).toBe(trigger());
  });

  it("Should leave the focus alone when a click opens nothing", async () => {
    // Arrange
    const control = new FormControl({ value: null, disabled: true });
    await create('[control]="control"', { control });
    // Act
    await clickWith("mouse", spectator.get("mat-form-field"));
    // Assert
    expect(isOpen()).toBe(false);
    expect(document.activeElement).not.toHaveAttribute("name", "optionSearch");
  });

  it("Should name the search, the list it filters and the field they're of", async () => {
    // Arrange
    await create();
    // Act
    await open();
    // Assert: the panel is a group, and its only list holds every option
    expect(panel()).toHaveAttribute("role", "group");
    expect(panel()).not.toHaveAttribute("aria-multiselectable");
    expect(
      textOf(document.getElementById(panel().getAttribute("aria-labelledby")!)),
    ).toBe("tasks.kind");
    expect(spectator.queryAll('[role="listbox"]', { root: true })).toHaveLength(
      1,
    );
    expect(list()).toHaveAttribute("aria-label", "tasks.kind");
    expect(list()).toHaveAttribute("aria-multiselectable", "false");
    expect(list().contains(search())).toBe(false);
    expect(spectator.queryAll("mat-option", { within: list() })).toHaveLength(
      spectator.queryAll("mat-option", { root: true }).length,
    );
    expect(search()).toHaveAttribute("role", "combobox");
    expect(search()).toHaveAttribute("aria-expanded", "true");
    expect(search()).toHaveAttribute("aria-autocomplete", "list");
    expect(search()).toHaveAttribute("aria-controls", list().id);
    expect(trigger()).toHaveAttribute("aria-controls", list().id);
    // Act
    await press("Escape");
    // Assert
    expect(trigger()).not.toHaveAttribute("aria-controls");
    // Act: opened again, Material makes its panel anew
    await open();
    // Assert
    expect(panel()).toHaveAttribute("role", "group");
    expect(trigger()).toHaveAttribute("aria-controls", list().id);
  });

  it("Should say several may be picked, on the list", async () => {
    // Arrange
    await create("multiple");
    // Act
    await open();
    // Assert
    expect(list()).toHaveAttribute("aria-multiselectable", "true");
    expect(panel()).not.toHaveAttribute("aria-multiselectable");
  });

  it("Should name no option when the search leaves the active one out", async () => {
    // Arrange
    await create();
    await open();
    // Act
    spectator.typeInElement("nada disso", search());
    await settle();
    // Assert
    expect(named()).toBeNull();
    expect(trigger()).not.toHaveAttribute("aria-activedescendant");
    // Act
    spectator.typeInElement("chegada", search());
    await settle();
    // Assert
    expect(named()).toBe("Registrou a chegada a uma parada");
    expect(trigger()).toHaveAttribute(
      "aria-activedescendant",
      search().getAttribute("aria-activedescendant")!,
    );
  });

  it("Should announce how many it finds once typing pauses, only when that changes", async () => {
    // Arrange
    await create();
    await open();
    vi.useFakeTimers();
    const type = (text: string) => {
      spectator.typeInElement(text, search());
    };
    // Act
    type("r");
    type("re");
    type("uma parada");
    expect(announce).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    // Assert
    expect(announce).toHaveBeenCalledExactlyOnceWith(
      "searchSelect.found",
      "polite",
      10_000,
    );
    // Act: still one
    type("chegada");
    vi.advanceTimersByTime(1000);
    // Assert
    expect(announce).toHaveBeenCalledTimes(1);
    // Act
    type("nada disso");
    vi.advanceTimersByTime(1000);
    // Assert
    expect(announce).toHaveBeenLastCalledWith(
      "searchSelect.none",
      "polite",
      10_000,
    );
    // Act: closed before the pause
    type("chegada");
    spectator.get(MatSelect).close();
    await vi.advanceTimersByTimeAsync(1000);
    vi.useRealTimers();
    // Assert
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it("Should take a list closed before it's shown", async () => {
    // Arrange: without animations it's gone at once
    await create("", {}, [
      { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
    ]);
    // Act
    spectator.get(MatSelect).open();
    spectator.get(MatSelect).close();
    await settle();
    // Assert
    expect(isOpen()).toBe(false);
    expect(trigger()).not.toHaveAttribute("aria-controls");
  });
});

// What the search select puts right in Material's panel, and how: if an
// upgrade changes this, see whether it still has to, and still can
describe("Material's select, as the search select relies on it", () => {
  @Component({
    imports: [MatFormFieldModule, MatSelectModule],
    template: `
      <mat-form-field>
        <mat-label>Campo</mat-label>
        <mat-select><mat-option [value]="1">Um</mat-option></mat-select>
      </mat-form-field>
    `,
  })
  class PlainSelectComponent {}

  const createComponent = createComponentFactory(PlainSelectComponent);

  it("Should make the whole panel the list, named by the field", async () => {
    // Arrange
    const spectator = createComponent();
    // Act
    spectator.click("mat-select .mat-mdc-select-trigger");
    await spectator.fixture.whenStable();
    spectator.detectChanges();
    // Assert
    const field = spectator.get("mat-select");
    const panel = spectator.get(".mat-mdc-select-panel", { root: true });
    expect(panel).toHaveAttribute("role", "listbox");
    expect(panel).toHaveAttribute("aria-multiselectable", "false");
    expect(
      textOf(document.getElementById(panel.getAttribute("aria-labelledby")!)),
    ).toBe("Campo");
    expect(field).toHaveAttribute("aria-controls", panel.id);
    expect(spectator.get("mat-option", { root: true }).parentElement).toBe(
      panel,
    );
    // Act: what's set by hand outlives the panel's next renders
    panel.setAttribute("role", "group");
    spectator.get(MatSelect)._keyManager.setActiveItem(-1);
    spectator.detectChanges();
    // Assert
    expect(panel).toHaveAttribute("role", "group");
  });
});

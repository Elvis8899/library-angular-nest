/**
 * What specs render and drive components with: a small TestBed wrapper
 * keeping the API of Spectator (`@openng/spectator`), as far as the kit's
 * apps use it. `createComponentFactory(options)` (and the host, directive,
 * pipe, service and injection-context ones) configures TestBed before each
 * test and answers the function that creates the subject; the `Spectator`
 * it gives queries the DOM (`query`, `queryAll`, `queryLast`, and `get`,
 * `getAll`, which throw when they find nothing), acts on it (`click`,
 * `typeInElement`, `keydown`, `dispatchFakeEvent`, `triggerEventHandler`,
 * `focus`, `blur`, each running change detection after) and reaches the
 * subject (`component`, `setInput`, `output`, `inject`). The DOM matchers
 * are `matchers.ts`.
 *
 * A selector looks in the component's element first, then in the whole
 * document, where Material's overlays (a menu's or a dialog's content) are;
 * `{ root: true }` looks only in the document, `{ within: element }` only
 * inside that element. What a selector finds is
 * typed by the tag of its last compound (`"form button.save"` an
 * `HTMLButtonElement`), `Element` when it names none; `query<T>(selector)`
 * names the type of one without a tag.
 */
import {
  type AbstractType,
  ANIMATION_MODULE_TYPE,
  ApplicationRef,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DebugElement,
  ElementRef,
  getDebugNode,
  type InputSignalWithTransform,
  type ModuleWithProviders,
  type OutputRef,
  type Provider,
  type ProviderToken,
  reflectComponentType,
  type Type,
} from "@angular/core";
import {
  type ComponentFixture,
  type ModuleTeardownOptions,
  TestBed,
} from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import type { Observable } from "rxjs";
import { beforeEach, type Mock, vi } from "vitest";

type AnyFunction = (...args: never[]) => unknown;

/** A service whose methods are mocks, as `mocks: [X]` provides it */
export type SpyObject<T> = T & {
  [P in keyof T]: T[P] extends AnyFunction ? T[P] & Mock<T[P]> : T[P];
} & {
  /** The same object, its readonly members writable */
  castToWritable(): { -readonly [P in keyof T]: T[P] };
};

/**
 * A stand-in for `type`: each of its methods a `vi.fn()` (answering
 * undefined), each getter a plain property, and `template`'s members as
 * given.
 */
export const createSpyObject = <T>(
  type: Type<T> | AbstractType<T>,
  template: Partial<Record<keyof T, unknown>> = {},
): SpyObject<T> => {
  const mock: Record<string, unknown> = { ...template };
  for (
    let proto: object | null = type.prototype as object;
    proto && proto !== Object.prototype;
    proto = Object.getPrototypeOf(proto) as object | null
  ) {
    for (const [key, descriptor] of Object.entries(
      Object.getOwnPropertyDescriptors(proto),
    )) {
      if (key === "constructor" || key in mock) continue;
      if (typeof descriptor.value === "function") mock[key] = vi.fn();
      else if (descriptor.get) {
        let value: unknown;
        Object.defineProperty(mock, key, {
          get: () => value,
          set: (set: unknown) => (value = set),
          configurable: true,
          enumerable: true,
        });
      }
    }
  }
  mock["castToWritable"] = () => mock;
  return mock as SpyObject<T>;
};

const mockProvider = <T>(type: Type<T> | AbstractType<T>): Provider => ({
  provide: type,
  useFactory: () => createSpyObject(type),
});

type InferInputSignal<T> =
  // The transform's input type is any: only the value's is kept
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  T extends InputSignalWithTransform<infer K, infer _> ? K : T;
type InferInputSignals<C> = { [P in keyof C]+?: InferInputSignal<C[P]> };
type OutputKeys<C> = keyof {
  [
    P in keyof C as C[P] extends OutputRef<unknown> | Observable<unknown>
      ? P
      : never
  ]: P;
} &
  keyof C;
type OutputType<P> = P extends OutputRef<infer T> ? T : never;

/** A selector with its `[…]` and `(…)` parts left out, which may hold anything */
type Bare<S extends string> = S extends `${infer A}[${string}]${infer B}`
  ? Bare<`${A}${B}`>
  : S extends `${infer A}(${string})${infer B}`
    ? Bare<`${A}${B}`>
    : S;
/** What follows the last combinator */
type LastCompound<S extends string> =
  S extends `${string}${" " | ">" | "+" | "~"}${infer R}` ? LastCompound<R> : S;
/** A compound's tag: what comes before its first class, id or pseudo-class */
type TagOf<S extends string> = S extends `${infer T}${"." | "#" | ":"}${string}`
  ? T
  : S;
type ElementOfTag<T extends string> =
  Lowercase<T> extends keyof HTMLElementTagNameMap
    ? HTMLElementTagNameMap[Lowercase<T>]
    : Lowercase<T> extends keyof SVGElementTagNameMap
      ? SVGElementTagNameMap[Lowercase<T>]
      : Element;

/**
 * The element a selector finds, from its last compound's tag
 * (`"input[name='x']"` an `HTMLInputElement`); `Element` without one, for a
 * selector list, or a selector known only as a string
 */
export type ElementOf<S extends string> = string extends S
  ? Element
  : Bare<S> extends `${string},${string}`
    ? Element
    : ElementOfTag<TagOf<LastCompound<Bare<S>>>>;

export type SpectatorElement =
  string | Element | DebugElement | ElementRef | Window | Document;

interface QueryOptions {
  /** Only in the document, where the overlays are */
  root?: boolean;
  /**
   * Only inside this element: a row, a card, a panel. Given but missing
   * (`{ within: rows()[3] }` with no fourth row), it finds nothing.
   */
  within?: Element | null | undefined;
}

type WithinOptions = Pick<QueryOptions, "within">;

/** What `read` answers instead of the element: a directive on it */
interface ReadOptions<R> extends QueryOptions {
  read: ProviderToken<R>;
}

type Imports = (
  Type<unknown> | ModuleWithProviders<unknown> | readonly unknown[]
)[];

interface ModuleOptions {
  imports?: Imports;
  providers?: unknown[];
  /** Services provided as `createSpyObject` stand-ins */
  mocks?: (Type<unknown> | AbstractType<unknown>)[];
}

interface CreateOverrides {
  /** Each replaces its token's provider, for this test */
  providers?: Provider[];
  detectChanges?: boolean;
}

/** Configures TestBed with these before each test of the describe */
const configureBeforeEach = (
  options: ModuleOptions,
  ...subjects: unknown[]
): void => {
  const imports = [...(options.imports ?? []), ...subjects];
  const providers = [
    // Material's animations off, as the browser module's would turn them
    { provide: ANIMATION_MODULE_TYPE, useValue: "NoopAnimations" },
    ...(options.providers ?? []),
    ...(options.mocks ?? []).map(mockProvider),
  ];
  beforeEach(() => {
    TestBed.configureTestingModule({ imports, providers });
  });
};

interface GlobalOptions extends ModuleOptions {
  /** TestBed's teardown: `{ destroyAfterEach: true }` destroys each test's module */
  teardown?: ModuleTeardownOptions;
}

/**
 * What every spec's TestBed gets, before its factory's own: called once, at
 * the top of the test runner's setup file (Spectator's
 * `defineGlobalsInjections`), it configures TestBed before each test of
 * every spec file. `{ providers: [{ provide: ErrorNotifier, useExisting:
 * NotificationService }], teardown: { destroyAfterEach: true } }`.
 */
export const defineGlobalsInjections = (options: GlobalOptions): void => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: options.imports ?? [],
      providers: [
        ...(options.providers ?? []),
        ...(options.mocks ?? []).map(mockProvider),
      ],
      ...(options.teardown && { teardown: options.teardown }),
    });
  });
};

const overrideProviders = (providers: Provider[] = []): void => {
  for (const provider of providers) {
    if (typeof provider === "object" && "provide" in provider) {
      TestBed.overrideProvider(provider.provide, provider as never);
    }
  }
};

const setInputs = (
  fixture: ComponentFixture<unknown>,
  inputs: Record<string, unknown>,
): void => {
  // A test names an input as its class does; setInput takes its public name
  // A fixture's component is always one: its mirror is never null
  const declared = reflectComponentType(
    fixture.componentRef.componentType,
  )!.inputs;
  for (const [key, value] of Object.entries(inputs)) {
    const input = declared.find(
      ({ templateName, propName }) => templateName === key || propName === key,
    );
    fixture.componentRef.setInput(input?.templateName ?? key, value);
  }
};

const setHostProps = (host: object, props: object = {}): void => {
  Object.assign(host, props);
};

/**
 * An element's text as a person reads it: its spaces and line breaks
 * collapsed into one space, trimmed ("" for no element)
 */
export const textOf = (element: Element | null | undefined): string =>
  element?.textContent.replace(/\s+/g, " ").trim() ?? "";

const firstIn = (root: Element, selector: string): Element | null =>
  root.querySelector(selector) ?? root.ownerDocument.querySelector(selector);

const describeSelector = (selector: unknown): string =>
  typeof selector === "string" ? selector : String(selector);

const notFound = (selector: string | Type<unknown>): Error =>
  new Error(
    `Not found: ${typeof selector === "string" ? selector : selector.name}`,
  );

/** The panel a mat-select or autocomplete input says it opened, if any */
const openPanelOf = (element: Element): Element | null => {
  const id =
    element.getAttribute("aria-controls") ?? element.getAttribute("aria-owns");
  return id ? document.getElementById(id) : null;
};

/** Queries and events, shared by the component, host and directive ones */
abstract class DomSpectator<I> {
  constructor(
    public fixture: ComponentFixture<unknown>,
    public debugElement: DebugElement,
    protected instance: I,
    public element: HTMLElement,
  ) {}

  /** From the test's injector, or the subject's with `fromComponentInjector` */
  inject<T>(
    token: ProviderToken<T>,
    fromComponentInjector = false,
  ): SpyObject<T> {
    return (
      fromComponentInjector
        ? this.debugElement.injector.get(token)
        : TestBed.inject(token)
    ) as SpyObject<T>;
  }

  runInInjectionContext<T>(fn: () => T): T {
    return TestBed.runInInjectionContext(fn);
  }

  /**
   * Checks the subject, then the whole app: Material's overlays (a menu, a
   * select's options, a dialog) and root effects render too
   */
  detectChanges(): void {
    this.fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
  }

  query<R>(
    selectorOrType: string | Type<unknown>,
    options: ReadOptions<R>,
  ): R | null;
  query<S extends string>(
    selector: S,
    options?: QueryOptions,
  ): ElementOf<S> | null;
  // The caller names the element's type, as querySelector<T> does
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  query<R extends Element>(selector: string, options?: QueryOptions): R | null;
  query<R>(directive: Type<R>, options?: QueryOptions): R | null;
  query(
    selectorOrType: string | Type<unknown>,
    options?: QueryOptions | ReadOptions<unknown>,
  ): unknown {
    if (options && "read" in options) {
      const found = this.debugRoot(options)?.query(
        typeof selectorOrType === "string"
          ? By.css(selectorOrType)
          : By.directive(selectorOrType),
      ) as DebugElement | null;
      return found?.injector.get(options.read) ?? null;
    }
    if (typeof selectorOrType !== "string") {
      return this.queryAll(selectorOrType, options)[0] ?? null;
    }
    if (options && "within" in options) {
      return options.within?.querySelector(selectorOrType) ?? null;
    }
    return options?.root
      ? document.querySelector(selectorOrType)
      : firstIn(this.debugElement.nativeElement as Element, selectorOrType);
  }

  /** What `query` finds, throwing `Not found: <selector>` when it finds nothing */
  get<R>(selectorOrType: string | Type<unknown>, options: ReadOptions<R>): R;
  get<S extends string>(selector: S, options?: QueryOptions): ElementOf<S>;
  // The caller names the element's type, as querySelector<T> does
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  get<R extends Element>(selector: string, options?: QueryOptions): R;
  get<R>(directive: Type<R>, options?: QueryOptions): R;
  get(
    selectorOrType: string | Type<unknown>,
    options?: QueryOptions | ReadOptions<unknown>,
  ): unknown {
    const found: unknown = this.query(
      selectorOrType as string,
      options as QueryOptions,
    );
    if (found === null) throw notFound(selectorOrType);
    return found;
  }

  queryAll<S extends string>(
    selector: S,
    options?: QueryOptions,
  ): ElementOf<S>[];
  queryAll<R extends Element>(selector: string, options?: QueryOptions): R[];
  queryAll<R>(directive: Type<R>, options?: QueryOptions): R[];
  queryAll(
    selectorOrType: string | Type<unknown>,
    options?: QueryOptions,
  ): unknown[] {
    if (typeof selectorOrType !== "string") {
      return (
        this.debugRoot(options)?.queryAll(By.directive(selectorOrType)) ?? []
      ).map((found) => found.injector.get(selectorOrType));
    }
    if (options && "within" in options) {
      return Array.from(options.within?.querySelectorAll(selectorOrType) ?? []);
    }
    if (options?.root) {
      return Array.from(document.querySelectorAll(selectorOrType));
    }
    const root = this.debugElement.nativeElement as Element;
    const found = root.querySelectorAll(selectorOrType);
    return Array.from(
      found.length
        ? found
        : root.ownerDocument.querySelectorAll(selectorOrType),
    );
  }

  /** What `queryAll` finds, throwing `Not found: <selector>` when it finds none */
  getAll<S extends string>(selector: S, options?: QueryOptions): ElementOf<S>[];
  getAll<R extends Element>(selector: string, options?: QueryOptions): R[];
  getAll<R>(directive: Type<R>, options?: QueryOptions): R[];
  getAll(
    selectorOrType: string | Type<unknown>,
    options?: QueryOptions,
  ): unknown[] {
    const found: unknown[] = this.queryAll(selectorOrType as string, options);
    if (!found.length) throw notFound(selectorOrType);
    return found;
  }

  queryLast<S extends string>(
    selector: S,
    options?: QueryOptions,
  ): ElementOf<S> | null;
  // The caller names the element's type, as querySelector<T> does
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  queryLast<R extends Element>(
    selector: string,
    options?: QueryOptions,
  ): R | null;
  queryLast<R>(directive: Type<R>, options?: QueryOptions): R | null;
  queryLast(
    selectorOrType: string | Type<unknown>,
    options?: QueryOptions,
  ): unknown {
    return this.queryAll(selectorOrType as string, options).at(-1) ?? null;
  }

  /**
   * The text of what the selector finds first, as `textOf` reads it,
   * throwing `Not found: <selector>` when it finds nothing: an empty text and
   * a missing element are two different things to assert
   */
  text(selector: string | Element, options?: QueryOptions): string {
    return textOf(
      typeof selector === "string" ? this.get(selector, options) : selector,
    );
  }

  /** The texts of everything the selector finds, as `textOf` reads them */
  texts(selector: string, options?: QueryOptions): string[] {
    return this.queryAll(selector, options).map(textOf);
  }

  /**
   * Opens the mat-select (or an autocomplete's input) and clicks its option:
   * the index-th, or the first whose text contains `option`, of the panel
   * it opened
   */
  chooseOption(select: string | Element, option: string | number): void {
    const element = typeof select === "string" ? this.query(select) : select;
    const trigger =
      element?.querySelector(".mat-mdc-select-trigger") ?? element;
    const name =
      typeof select === "string" ? select : select.outerHTML.slice(0, 80);
    if (!(trigger instanceof HTMLElement)) {
      throw new Error(`Cannot choose in ${name}: no such select`);
    }
    this.click(trigger);
    // The panel this select opened: a panel closed earlier may still be in
    // the overlay, finishing its exit, with options of the same texts
    const panel = element && openPanelOf(element);
    const options = Array.from(
      (panel ?? document).querySelectorAll<HTMLElement>("mat-option"),
    );
    const chosen =
      typeof option === "number"
        ? options.at(option)
        : options.find((each) => textOf(each).includes(option));
    if (!chosen) {
      throw new Error(
        `Cannot choose ${JSON.stringify(option)} in ${name}: its options are ${JSON.stringify(options.map(textOf))}`,
      );
    }
    this.click(chosen);
  }

  /** The subject's output, to subscribe to */
  output<K extends OutputKeys<I>>(name: K): I[K] {
    return this.instance[name];
  }

  /**
   * Clicks it, the subject itself when given nothing; a missing element (a
   * selector that finds nothing, a query's null) throws rather than doing
   * nothing, as `element?.click()` would
   */
  click(...target: [] | [SpectatorElement | null | undefined]): void {
    const selector = target.length ? target[0] : this.element;
    if (selector === null || selector === undefined) {
      throw new Error("Cannot click: no element (a query found nothing)");
    }
    const element = this.nativeElement(selector);
    if (element === null) throw notFound(describeSelector(selector));
    if (!(element instanceof HTMLElement)) {
      throw new Error(
        `Cannot click: ${describeSelector(selector)} is not an HTMLElement`,
      );
    }
    element.click();
    this.detectChanges();
  }

  /** Focuses it, firing focus (and the blur of what had it) when the DOM doesn't */
  focus(selector: SpectatorElement = this.element): void {
    const element = this.htmlElement(selector, "focus");
    const before = element.ownerDocument.activeElement;
    let focused = false;
    let blurred = false;
    const onFocus = () => (focused = true);
    const onBlur = () => (blurred = true);
    element.addEventListener("focus", onFocus);
    before?.addEventListener("blur", onBlur);
    element.focus();
    element.removeEventListener("focus", onFocus);
    before?.removeEventListener("blur", onBlur);
    if (before && !blurred) before.dispatchEvent(new Event("blur"));
    if (!focused) element.dispatchEvent(new Event("focus"));
    this.detectChanges();
  }

  /** Fires blur on it, as leaving it does */
  blur(selector: SpectatorElement = this.element): void {
    this.htmlElement(selector, "blur").dispatchEvent(new Event("blur"));
    this.detectChanges();
  }

  dispatchFakeEvent(
    selector: SpectatorElement | undefined,
    type: string,
    canBubble = false,
  ): Event {
    const event = new Event(type, { bubbles: canBubble, cancelable: true });
    const target = this.nativeElement(selector ?? this.element);
    if (!target) {
      throw new Error(
        `Cannot dispatch ${type}: ${describeSelector(selector)} not found`,
      );
    }
    target.dispatchEvent(event);
    this.detectChanges();
    return event;
  }

  /** Fires a keydown of `key` ("Enter", "Escape"…) on it, as pressing it does */
  keydown(selector: SpectatorElement, key: string): KeyboardEvent {
    const event = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
    });
    const target = this.nativeElement(selector);
    if (!target) {
      throw new Error(
        `Cannot press ${key}: ${describeSelector(selector)} not found`,
      );
    }
    target.dispatchEvent(event);
    this.detectChanges();
    return event;
  }

  /** Focuses the field, sets its value and fires input, as typing does */
  typeInElement(
    value: string,
    selector: SpectatorElement = this.element,
  ): void {
    const element = this.nativeElement(selector);
    if (
      !(element instanceof HTMLInputElement) &&
      !(element instanceof HTMLTextAreaElement)
    ) {
      throw new Error(
        `Cannot type in ${describeSelector(selector)}: not an input or a textarea`,
      );
    }
    element.focus();
    element.value = value;
    element.dispatchEvent(
      new Event("input", { bubbles: true, cancelable: true }),
    );
    this.detectChanges();
  }

  /** Runs the template's handler of the element's event or output */
  triggerEventHandler<C, K extends OutputKeys<C>>(
    directive: Type<C>,
    eventName: K,
    eventObj: OutputType<C[K]>,
    options?: QueryOptions,
  ): void;
  triggerEventHandler(
    selector: string | DebugElement,
    eventName: string,
    eventObj?: unknown,
  ): void;
  triggerEventHandler(
    target: Type<unknown> | string | DebugElement,
    eventName: string | number | symbol,
    eventObj?: unknown,
    options?: QueryOptions,
  ): void {
    const found = this.debugElementOf(target, options);
    if (!found) {
      throw new Error(
        `Cannot trigger ${String(eventName)}: ${describeSelector(target)} not found`,
      );
    }
    found.triggerEventHandler(String(eventName), eventObj);
    this.detectChanges();
  }

  private nativeElement(selector: SpectatorElement): Node | Window | null {
    if (typeof selector === "string") {
      return firstIn(this.debugElement.nativeElement as Element, selector);
    }
    if (selector instanceof DebugElement || selector instanceof ElementRef) {
      return selector.nativeElement as Element;
    }
    return selector;
  }

  private htmlElement(selector: SpectatorElement, action: string): HTMLElement {
    const element = this.nativeElement(selector);
    if (!(element instanceof HTMLElement)) {
      throw new Error(
        `Cannot ${action}: ${describeSelector(selector)} is not an HTMLElement`,
      );
    }
    return element;
  }

  private debugElementOf(
    target: Type<unknown> | string | DebugElement,
    options?: QueryOptions,
  ): DebugElement | null {
    if (target instanceof DebugElement) return target;
    if (typeof target === "string") {
      const element = firstIn(
        this.debugElement.nativeElement as Element,
        target,
      );
      // Angular gives every element a DebugElement, rendered by it or not
      return element && (getDebugNode(element) as DebugElement);
    }
    return this.debugRoot(options)?.query(By.directive(target)) ?? null;
  }

  private debugRoot(options?: QueryOptions): DebugElement | null {
    if (options && "within" in options) {
      if (!options.within) return null;
      return getDebugNode(options.within) as DebugElement;
    }
    return options?.root ? this.rootDebugElement() : this.debugElement;
  }

  private rootDebugElement(): DebugElement {
    let element = this.debugElement;
    while (element.parent) element = element.parent;
    return element;
  }
}

/** A component created by itself */
export class Spectator<C> extends DomSpectator<C> {
  get component(): C {
    return this.instance;
  }

  /**
   * Checks the component too, even OnPush and not marked: what its
   * template reads outside signals (a mocked service's answer) shows
   */
  override detectChanges(): void {
    super.detectChanges();
    this.debugElement.injector.get(ChangeDetectorRef).detectChanges();
  }

  /** Sets inputs by name (the class's or the public one) and checks */
  setInput(inputs: InferInputSignals<C>): void;
  setInput<K extends keyof C>(input: K, value: InferInputSignal<C[K]>): void;
  setInput(input: string, value: unknown): void;
  setInput(input: string | number | symbol | object, value?: unknown): void {
    setInputs(
      this.fixture,
      typeof input === "object" ? { ...input } : { [String(input)]: value },
    );
    this.detectChanges();
  }
}

/**
 * The component every host, directive and pipe spec puts its template in,
 * which TestBed compiles (JIT) with each test's template: decorated at run
 * time, since a compiled template would never run
 */
const HostComponent = Component({
  selector: "kit-spec-host",
  template: "",
  // The host's properties change outside any signal (setHostInput)
  // eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection
  changeDetection: ChangeDetectionStrategy.Eager,
})(class HostComponent {});

/** A component inside a template of the spec's, `createHostFactory` */
export class SpectatorHost<
  C,
  H = Record<string, unknown>,
> extends DomSpectator<C> {
  constructor(
    public hostFixture: ComponentFixture<H>,
    debugElement: DebugElement,
    instance: C,
  ) {
    super(
      hostFixture,
      debugElement,
      instance,
      debugElement.nativeElement as HTMLElement,
    );
  }

  get component(): C {
    return this.instance;
  }

  get hostComponent(): H {
    return this.hostFixture.componentInstance;
  }

  get hostElement(): HTMLElement {
    return this.hostFixture.nativeElement as HTMLElement;
  }

  get hostDebugElement(): DebugElement {
    return this.hostFixture.debugElement;
  }

  setHostInput(props: Partial<H>): void {
    setHostProps(this.hostComponent as object, props);
    this.hostFixture.componentRef.changeDetectorRef.markForCheck();
    this.detectChanges();
  }
}

/** A directive inside a template of the spec's, `createDirectiveFactory` */
export class SpectatorDirective<
  D,
  H = Record<string, unknown>,
> extends DomSpectator<D> {
  constructor(
    public hostFixture: ComponentFixture<H>,
    element: HTMLElement,
    instance: D,
  ) {
    super(hostFixture, hostFixture.debugElement, instance, element);
  }

  get directive(): D {
    return this.instance;
  }

  get hostComponent(): H {
    return this.hostFixture.componentInstance;
  }

  setHostInput(props: Partial<H>): void {
    setHostProps(this.hostComponent as object, props);
    this.hostFixture.componentRef.changeDetectorRef.markForCheck();
    this.detectChanges();
  }
}

/** A pipe inside a template of the spec's, `createPipeFactory` */
export class SpectatorPipe<
  P,
  H = Record<string, unknown>,
> extends DomSpectator<P> {
  constructor(public hostFixture: ComponentFixture<H>) {
    super(
      hostFixture,
      hostFixture.debugElement,
      undefined as P,
      hostFixture.nativeElement as HTMLElement,
    );
  }

  get hostComponent(): H {
    return this.hostFixture.componentInstance;
  }

  setHostInput(props: Partial<H>): void {
    setHostProps(this.hostComponent as object, props);
    this.hostFixture.componentRef.changeDetectorRef.markForCheck();
    this.detectChanges();
  }
}

/** The test's injector, for the service and injection-context ones */
class InjectorSpectator {
  inject<T>(token: ProviderToken<T>): SpyObject<T> {
    return TestBed.inject(token) as SpyObject<T>;
  }

  runInInjectionContext<T>(fn: () => T): T {
    return TestBed.runInInjectionContext(fn);
  }

  /** Checks the whole app: an opened dialog renders, root effects run */
  detectChanges(): void {
    TestBed.inject(ApplicationRef).tick();
  }

  /**
   * In the document, where what a service opens (a dialog, a snack bar) is;
   * `{ within: element }` only inside that element, nothing when it's missing
   */
  query<S extends string>(
    selector: S,
    options?: WithinOptions,
  ): ElementOf<S> | null;
  // The caller names the element's type, as querySelector<T> does
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  query<R extends Element>(selector: string, options?: WithinOptions): R | null;
  query(selector: string, options?: WithinOptions): Element | null {
    return this.queryAll(selector, options).at(0) ?? null;
  }

  /** What `query` finds, throwing `Not found: <selector>` when it finds nothing */
  get<S extends string>(selector: S, options?: WithinOptions): ElementOf<S>;
  // The caller names the element's type, as querySelector<T> does
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  get<R extends Element>(selector: string, options?: WithinOptions): R;
  get(selector: string, options?: WithinOptions): Element {
    const found = this.query(selector, options);
    if (!found) throw notFound(selector);
    return found;
  }

  queryAll<S extends string>(
    selector: S,
    options?: WithinOptions,
  ): ElementOf<S>[];
  queryAll<R extends Element>(selector: string, options?: WithinOptions): R[];
  queryAll(selector: string, options?: WithinOptions): Element[] {
    const root = options && "within" in options ? options.within : document;
    return Array.from(root?.querySelectorAll(selector) ?? []);
  }

  /** The newest of what the selector finds: an overlay opened last */
  queryLast<S extends string>(
    selector: S,
    options?: WithinOptions,
  ): ElementOf<S> | null;
  // The caller names the element's type, as querySelector<T> does
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  queryLast<R extends Element>(
    selector: string,
    options?: WithinOptions,
  ): R | null;
  queryLast(selector: string, options?: WithinOptions): Element | null {
    return this.queryAll(selector, options).at(-1) ?? null;
  }

  /** The text of what the selector finds first, as `textOf` reads it */
  text(selector: string, options?: WithinOptions): string {
    return textOf(this.get(selector, options));
  }

  /** Clicks it, then checks the whole app; a missing element throws */
  click(selector: string | Element | null | undefined): void {
    if (selector === null || selector === undefined) {
      throw new Error("Cannot click: no element (a query found nothing)");
    }
    const element =
      typeof selector === "string" ? this.get(selector) : selector;
    if (!(element instanceof HTMLElement)) {
      throw new Error(
        `Cannot click: ${describeSelector(selector)} is not an HTMLElement`,
      );
    }
    element.click();
    this.detectChanges();
  }
}

/** A service, `createServiceFactory` */
export class SpectatorService<S> extends InjectorSpectator {
  constructor(readonly service: S) {
    super();
  }
}

/** The test's injector, `createInjectionContextFactory` */
export class SpectatorInjectionContext extends InjectorSpectator {}

interface ComponentOptions<C> extends ModuleOptions {
  component: Type<C>;
  /** Whether creating it checks it at once (the default); a test can say otherwise */
  detectChanges?: boolean;
}

export const createComponentFactory = <C>(
  typeOrOptions: Type<C> | ComponentOptions<C>,
): ((
  overrides?: CreateOverrides & { props?: InferInputSignals<C> },
) => Spectator<C>) => {
  const options =
    typeof typeOrOptions === "function"
      ? { component: typeOrOptions }
      : typeOrOptions;
  configureBeforeEach(options, options.component);
  return (overrides = {}) => {
    overrideProviders(overrides.providers);
    const fixture = TestBed.createComponent(options.component);
    setInputs(fixture, { ...overrides.props });
    const spectator = new Spectator<C>(
      fixture,
      fixture.debugElement,
      fixture.componentInstance,
      fixture.nativeElement as HTMLElement,
    );
    if (options.detectChanges !== false && overrides.detectChanges !== false) {
      spectator.detectChanges();
    }
    return spectator;
  };
};

/** What a standalone host can import: no module with providers, which TestBed's module takes */
type HostImports = (Type<unknown> | readonly unknown[])[];

const hostImports = (
  options: ModuleOptions,
  subject: Type<unknown>,
): HostImports => [
  ...(options.imports ?? []).filter(
    (imported): imported is Type<unknown> | readonly unknown[] =>
      typeof imported === "function" || Array.isArray(imported),
  ),
  subject,
];

/** Creates the host with this template and these properties */
const createHostFixture = <H>(
  template: string,
  imports: HostImports,
  hostProps: H | undefined,
): ComponentFixture<H> => {
  TestBed.overrideComponent(HostComponent, { set: { template, imports } });
  const fixture = TestBed.createComponent(HostComponent) as ComponentFixture<H>;
  setHostProps(fixture.componentInstance as object, hostProps ?? {});
  return fixture;
};

interface HostOptions<C> extends ComponentOptions<C> {
  /** The template a test creates when it gives none */
  template?: string;
}

interface HostOverrides<H> extends CreateOverrides {
  hostProps?: H;
}

export const createHostFactory = <C>(
  typeOrOptions: Type<C> | HostOptions<C>,
): (<H = Record<string, unknown>>(
  template?: string,
  overrides?: HostOverrides<H>,
) => SpectatorHost<C, H>) => {
  const options =
    typeof typeOrOptions === "function"
      ? { component: typeOrOptions }
      : typeOrOptions;
  const imports = hostImports(options, options.component);
  configureBeforeEach(options);
  return <H>(template?: string, overrides: HostOverrides<H> = {}) => {
    overrideProviders(overrides.providers);
    const fixture = createHostFixture(
      template ?? options.template ?? "",
      imports,
      overrides.hostProps,
    );
    const found = fixture.debugElement.query(By.directive(options.component));
    if (!found)
      throw new Error(`The template has no ${options.component.name}`);
    const spectator = new SpectatorHost<C, H>(
      fixture,
      found,
      found.injector.get(options.component),
    );
    if (options.detectChanges !== false && overrides.detectChanges !== false) {
      spectator.detectChanges();
    }
    return spectator;
  };
};

interface DirectiveOptions<D> extends ModuleOptions {
  directive: Type<D>;
  detectChanges?: boolean;
}

export const createDirectiveFactory = <D>(
  typeOrOptions: Type<D> | DirectiveOptions<D>,
): (<H = Record<string, unknown>>(
  template: string,
  overrides?: HostOverrides<H>,
) => SpectatorDirective<D, H>) => {
  const options =
    typeof typeOrOptions === "function"
      ? { directive: typeOrOptions }
      : typeOrOptions;
  const imports = hostImports(options, options.directive);
  configureBeforeEach(options);
  return <H>(template: string, overrides: HostOverrides<H> = {}) => {
    overrideProviders(overrides.providers);
    const fixture = createHostFixture(template, imports, overrides.hostProps);
    const node = fixture.debugElement
      .queryAllNodes((debugNode) =>
        debugNode.providerTokens.includes(options.directive),
      )
      .at(0);
    if (!node) throw new Error(`The template has no ${options.directive.name}`);
    const found = fixture.debugElement.query(By.directive(options.directive));
    const spectator = new SpectatorDirective<D, H>(
      fixture,
      (found ?? fixture.debugElement).nativeElement as HTMLElement,
      node.injector.get(options.directive),
    );
    if (options.detectChanges !== false && overrides.detectChanges !== false) {
      spectator.detectChanges();
    }
    return spectator;
  };
};

interface PipeOptions<P> extends ModuleOptions {
  pipe: Type<P>;
}

export const createPipeFactory = <P>(
  typeOrOptions: Type<P> | PipeOptions<P>,
): (<H = Record<string, unknown>>(
  template: string,
  overrides?: HostOverrides<H>,
) => SpectatorPipe<P, H>) => {
  const options =
    typeof typeOrOptions === "function"
      ? { pipe: typeOrOptions }
      : typeOrOptions;
  const imports = hostImports(options, options.pipe);
  configureBeforeEach(options);
  return <H>(template: string, overrides: HostOverrides<H> = {}) => {
    overrideProviders(overrides.providers);
    const spectator = new SpectatorPipe<P, H>(
      createHostFixture(template, imports, overrides.hostProps),
    );
    if (overrides.detectChanges !== false) spectator.detectChanges();
    return spectator;
  };
};

interface ServiceOptions<S> extends ModuleOptions {
  service: Type<S>;
}

export const createServiceFactory = <S>(
  typeOrOptions: Type<S> | ServiceOptions<S>,
): ((
  overrides?: Omit<CreateOverrides, "detectChanges">,
) => SpectatorService<S>) => {
  const options =
    typeof typeOrOptions === "function"
      ? { service: typeOrOptions }
      : typeOrOptions;
  configureBeforeEach({
    ...options,
    providers: [...(options.providers ?? []), options.service],
  });
  return (overrides = {}) => {
    overrideProviders(overrides.providers);
    return new SpectatorService(TestBed.inject(options.service));
  };
};

export const createInjectionContextFactory = (
  options: ModuleOptions = {},
): ((
  overrides?: Omit<CreateOverrides, "detectChanges">,
) => SpectatorInjectionContext) => {
  configureBeforeEach(options);
  return (overrides = {}) => {
    overrideProviders(overrides.providers);
    return new SpectatorInjectionContext();
  };
};

import { LiveAnnouncer } from "@angular/cdk/a11y";
import {
  afterEveryRender,
  afterNextRender,
  AfterRenderRef,
  booleanAttribute,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  InputSignal,
  model,
  signal,
  viewChild,
} from "@angular/core";
import {
  takeUntilDestroyed,
  toObservable,
  toSignal,
} from "@angular/core/rxjs-interop";
import { FormControl, ReactiveFormsModule } from "@angular/forms";
import {
  MatFormFieldModule,
  SubscriptSizing,
} from "@angular/material/form-field";
import { MatSelect, MatSelectModule } from "@angular/material/select";
import {
  matchesWords,
  type TextKey,
  type TextParams,
} from "@elvis8899/kit-angular";
import {
  injectCurrentLocale,
  injectKitTexts,
} from "@elvis8899/kit-angular/i18n";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import {
  debounceTime,
  distinctUntilChanged,
  EMPTY,
  map,
  of,
  skip,
  startWith,
  Subject,
  switchMap,
} from "rxjs";

/** A choice in the list, found by its label. Its value is a record's id
 * or code, or the record itself, which the select compares
 * with `compareWith`. */
export interface SelectOption<V = string> {
  value: V;
  label: string;
  // An inactive record: offered only while it's the one picked, marked
  active?: boolean;
  // Listed, not picked (one on hold)
  disabled?: boolean;
  // A word after the label, not searched ("on hold")
  note?: TextKey;
}

/** A choice outside the search, always offered: the empty one ("Any",
 * "None") before the list, "Other" after it. Its label is a text
 * key, or a text of its own (`text`: "Unidade (KG)"). */
export type FixedOption<V = string> = { value: V | null } & (
  { label: TextKey; text?: never } | { text: string; label?: never }
);

/** Two values are the same choice: the same id, code or record. */
export type CompareWith = (a: unknown, b: unknown) => boolean;

const sameValue: CompareWith = (a, b) => a === b;

/** What a control holds, as the values picked: a multiple select's array,
 * or a single value, none when empty. */
const pickedIn = (value: unknown, multiple: boolean): unknown[] => {
  if (multiple) return Array.isArray(value) ? value : [];
  const one = value ?? null;
  return one === null ? [] : [one];
};

// Keys a search sends on to the select: leaving it (Tab, Escape), moving
// through the options and picking one; the rest is text
const selectKeys = new Set(["Tab", "Escape", "ArrowDown", "ArrowUp", "Enter"]);

// How long typing pauses before a screen reader hears how many are left, and
// how long the message stays for one that reads the page
const typingPause = 700;
const messageStays = 10_000;

/**
 * A select whose list filters as you type: a search at the top of its
 * panel keeps the options holding every word typed, ignoring accents, case
 * and spaces (`matchesWords`), in the screen's language's order (`ordered`
 * keeps the order given). The options picked stay listed, and an
 * inactive one is offered only while picked. `app-person-select` is this
 * over a list of people.
 *
 * It holds its own `mat-form-field`. A form binds its control,
 * `[control]="form.controls.areaId"`; a screen's signal binds
 * `[(value)]="areaId"` (`[(values)]` with `multiple`), for ids and codes.
 * A control may hold records, compared by `compareWith`
 * (the same object by default). The host is the field: a screen sizes it
 * with a class.
 *
 * To a screen reader the open panel is a group with the field's name: the
 * search, a combobox that says the option the arrows are on, and the list it
 * filters. Material makes the whole panel the list, which a search can't be
 * part of: `_describe` is where that's put right.
 */
@Component({
  selector: "app-search-select",
  templateUrl: "./searchSelect.component.html",
  styleUrl: "./searchSelect.component.scss",
  imports: [
    MatFormFieldModule,
    MatSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
})
export class SearchSelectComponent {
  private readonly _injector = inject(Injector);
  private readonly _announcer = inject(LiveAnnouncer);
  private readonly _translate = inject(TranslateService);

  protected readonly texts = injectKitTexts().searchSelect;
  private readonly _locale = injectCurrentLocale();
  // Accents and case after the letter they're on
  private readonly _collator = computed(
    () => new Intl.Collator(this._locale()),
  );

  readonly label: InputSignal<TextKey> = input.required<TextKey>();
  readonly options = input<readonly SelectOption<unknown>[]>([]);
  readonly first = input<readonly FixedOption<unknown>[]>([]);
  readonly last = input<readonly FixedOption<unknown>[]>([]);
  // When two values are the same choice: the same id, code or object
  readonly compareWith = input<CompareWith>(sameValue);
  readonly multiple = input(false, { transform: booleanAttribute });
  // The select's name (specs find it by it)
  readonly name = input<string>();
  readonly hint: InputSignal<TextKey | undefined> = input<TextKey>();
  readonly error: InputSignal<TextKey | undefined> = input<TextKey>();
  // The error's parameters ("Pick one of {{units}}")
  readonly errorParams: InputSignal<TextParams | undefined> =
    input<TextParams>();
  // Shown, disabled, when there is nothing to offer
  readonly empty: InputSignal<TextKey | undefined> = input<TextKey>();
  readonly inactiveMark: InputSignal<TextKey> = input<TextKey>(
    this.texts.inactive,
  );
  readonly subscriptSizing = input<SubscriptSizing>("fixed");
  // Keeps the order given (sizes, dimensions) instead of the labels'
  readonly ordered = input(false, { transform: booleanAttribute });
  readonly hideRequiredMarker = input(false, {
    transform: booleanAttribute,
  });

  // A form's control, or else the value bound
  readonly control = input<FormControl<unknown>>();
  readonly value = model<string | null>(null);
  readonly values = model<string[]>([]);

  private readonly _own = new FormControl<unknown>(null);
  readonly formControl = computed(() => this.control() ?? this._own);

  // What the form's control holds, as it changes
  private readonly _controlValue = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) => {
        if (!control) return of(null);
        return control.valueChanges.pipe(startWith(control.value));
      }),
    ),
  );
  readonly picked = computed(() =>
    pickedIn(
      this.control()
        ? this._controlValue()
        : this.multiple()
          ? this.values()
          : this.value(),
      this.multiple(),
    ),
  );

  // Whether a value is one of those picked
  private readonly _isPicked = computed(() => {
    const picked = this.picked();
    const same = this.compareWith();
    return (value: unknown) => picked.some((each) => same(each, value));
  });

  readonly typed = signal("");

  // The list, which a select over records builds from them
  protected readonly choices = computed<readonly SelectOption<unknown>[]>(() =>
    this.options(),
  );

  // Those offered: the active ones and the ones picked, in order
  private readonly _offered = computed(() => {
    const isPicked = this._isPicked();
    const offered = this.choices().filter(
      ({ value, active }) => active !== false || isPicked(value),
    );
    return this.ordered()
      ? offered
      : offered.sort((a, b) => this._collator().compare(a.label, b.label));
  });

  // The ones the search finds
  private readonly _found = computed(() =>
    this._offered().filter(({ label }) => matchesWords(this.typed(), label)),
  );

  /** The options listed: those found, and the ones picked, which stay so
   * the select keeps showing them. */
  readonly shown = computed(() => {
    const isPicked = this._isPicked();
    const found = this._found();
    return this._offered().filter(
      (option) => found.includes(option) || isPicked(option.value),
    );
  });

  /** Whether the search finds nothing. */
  readonly findsNone = computed(
    () => this.typed().trim() !== "" && !this._found().length,
  );

  /** The option the arrows are on, which the search names. */
  readonly activeId = signal<string | null>(null);

  // The list opening and closing, and each change of what's typed
  private readonly _openings = new Subject<boolean>();
  private readonly _typings = new Subject<void>();
  private _whileOpen?: AfterRenderRef;

  // The compiler wraps the queries' arguments in a function that only runs
  // outside tests, so coverage would count it as missed
  /* v8 ignore start */
  private readonly _select = viewChild.required(MatSelect);
  private readonly _field = viewChild.required<
    MatSelect,
    ElementRef<HTMLElement>
  >(MatSelect, { read: ElementRef });
  private readonly _search =
    viewChild.required<ElementRef<HTMLInputElement>>("searchBox");
  /* v8 ignore stop */

  constructor() {
    // Without a control, the value bound goes in and out through its own
    effect(() => {
      this._own.setValue(this.multiple() ? this.values() : this.value(), {
        emitEvent: false,
      });
    });
    this._own.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      // Whether a signal's change is one to save is its screen's to say: a
      // dialog asks before dropping a form that's dirty
      this._own.markAsPristine();
      const picked = pickedIn(value, this.multiple()).filter(
        (each) => typeof each === "string",
      );
      if (this.multiple()) this.values.set(picked);
      else this.value.set(picked[0] ?? null);
    });
    // How many the search leaves, said once typing pauses and only when it
    // changed; closing the list drops what wasn't said yet
    this._openings
      .pipe(
        switchMap((open) =>
          open
            ? this._typings.pipe(
                debounceTime(typingPause),
                startWith(null),
                map(() => this._found().length),
                distinctUntilChanged(),
                skip(1),
              )
            : EMPTY,
        ),
        takeUntilDestroyed(),
      )
      .subscribe((count) => {
        const message: unknown = this._translate.instant(
          count ? this.texts.found : this.texts.none,
          { count },
        );
        void this._announcer.announce(String(message), "polite", messageStays);
      });
  }

  /** The search takes the focus as the list opens, and starts blank the
   * next time. */
  opened(open: boolean) {
    this._openings.next(open);
    if (!open) {
      this._whileOpen?.destroy();
      this.activeId.set(null);
      this.typed.set("");
      return;
    }
    const search = this._search().nativeElement;
    search.focus();
    const panel = search.closest<HTMLElement>(".mat-mdc-select-panel")!;
    // The first time it opens, Material puts the panel inside the field, which
    // takes the same keys: without this an arrow moves two options and Enter
    // picks twice. Escape goes on, to the overlay that closes the list
    panel.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") event.stopPropagation();
    });
    this._whileOpen = afterEveryRender(
      () => {
        this._describe(panel);
      },
      { injector: this._injector },
    );
  }

  /** The field takes the focus back on the click that opens the list: a
   * mouse's leaves it on the search, to type at once. A finger's doesn't, as
   * it would bring the phone's keyboard up. */
  clicked({ pointerType, target }: PointerEvent) {
    if (
      pointerType === "mouse" &&
      this._select().panelOpen &&
      !(target as Element).closest(".mat-mdc-select-panel")
    )
      this._search().nativeElement.focus();
  }

  /** What's typed filters, and the first option found becomes the one
   * Enter picks. */
  search(typed: string) {
    this.typed.set(typed);
    this._typings.next();
    afterNextRender(
      () => {
        const first = this._found()[0];
        if (!first) return;
        const same = this.compareWith();
        const select = this._select();
        const index = select.options
          .toArray()
          .findIndex(({ value }) => same(value, first.value));
        // After Material, which a changed list takes back to the option picked
        // in a microtask of its own. Closed meanwhile (an Escape right after
        // the typing), Material would pick it
        queueMicrotask(() => {
          if (select.panelOpen) select._keyManager.setActiveItem(index);
        });
      },
      { injector: this._injector },
    );
  }

  /** Keys typed in the search are text, not the select's, but those that
   * leave it, move through the options and pick one. */
  keepKeys(event: KeyboardEvent) {
    if (!selectKeys.has(event.key)) event.stopPropagation();
  }

  /** The panel's role goes to the list of options inside it, which the field
   * says it opens, and the search gets the option the arrows are on (none
   * when the search left it out). Material writes the panel's role once,
   * as it opens, and the field's `aria-controls` as it opens and closes, so
   * this holds after each render; the spec checks it still does. */
  private _describe(panel: HTMLElement) {
    const select = this._select();
    // Closing, until `opened` hears of it
    if (!select.panelOpen) return;
    panel.setAttribute("role", "group");
    panel.removeAttribute("aria-multiselectable");
    const field = this._field().nativeElement;
    field.setAttribute("aria-controls", `${select.id}-list`);
    const active = select._keyManager.activeItem;
    const isListed = select.options.some((option) => option === active);
    this.activeId.set(isListed ? active!.id : null);
    // Material goes on naming the option that's gone
    if (!isListed) field.removeAttribute("aria-activedescendant");
  }
}

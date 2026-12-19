import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import {
  ErrorNotifier,
  Logger,
  LogLevel,
  type TextKey,
} from "@elvis8899/kit-angular";
import {
  blockStorage,
  createServiceFactory,
  type SpectatorService,
} from "@elvis8899/kit-angular-testing";
import { provideTranslateService, TranslateService } from "@ngx-translate/core";
import { firstValueFrom, Subject } from "rxjs";
import { I18nService, provideLanguages } from "./i18n.service";

@Component({ template: "" })
class BlankPage {}

const { level } = Logger;

describe("I18nService", () => {
  const ptCore = { app: "Casa", users: "Usuários", notLoaded: "Recarregue" };
  const enCore = { app: "Home", users: "Users" };
  const loads = {
    ptPages: vi.fn(),
    enCore: vi.fn(),
    enPages: vi.fn(),
  };
  const schoolName = signal<string | null>(null);

  const errorMessage = vi.fn();

  let spectator: SpectatorService<I18nService>;
  const createService = createServiceFactory({
    service: I18nService,
    providers: [
      provideTranslateService(),
      { provide: ErrorNotifier, useValue: { errorMessage } },
      provideRouter([
        { path: "", component: BlankPage },
        {
          path: "users",
          data: { title: "users" },
          children: [
            { path: "", component: BlankPage },
            { path: "new", data: { title: "new" }, component: BlankPage },
            { path: "again", data: { title: "users" }, component: BlankPage },
          ],
        },
        { path: "school", data: { title: "@school" }, component: BlankPage },
      ]),
      provideLanguages({
        texts: {
          "pt-BR": { core: () => ptCore, pages: loads.ptPages },
          "en-US": { core: loads.enCore, pages: loads.enPages },
          eo: { core: () => ({ app: "Hejmo" }) },
        },
        fallback: "pt-BR",
        appTitle: "app" as TextKey,
        notLoaded: "notLoaded" as TextKey,
        titles: () => ({ "@school": () => schoolName() }),
      }),
    ],
  });
  const text = (key: string) =>
    spectator.inject(TranslateService).instant(key) as string;
  const saved = () => localStorage.getItem("language");

  beforeEach(() => {
    localStorage.clear();
    Logger.level = LogLevel.Off;
    schoolName.set(null);
    loads.ptPages.mockResolvedValue({ new: "Novo" });
    loads.enCore.mockResolvedValue(enCore);
    loads.enPages.mockResolvedValue({ new: "New" });
  });

  afterEach(() => {
    Logger.level = level;
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  const start = async () => {
    spectator = createService();
    await spectator.service.ready;
    return spectator.service;
  };

  describe("the first language", () => {
    it("Should be the app's own, which isn't a choice to remember", async () => {
      const i18n = await start();
      TestBed.tick();
      expect(i18n.language).toBe("pt-BR");
      expect(i18n.languages).toEqual(["pt-BR", "en-US", "eo"]);
      expect(document.documentElement.lang).toBe("pt-BR");
      expect(text("app")).toBe("Casa");
      expect(saved()).toBeNull();
    });

    it("Should be the one saved, once its texts are loaded", async () => {
      localStorage.setItem("language", "en-US");
      spectator = createService();
      const { lang } = document.documentElement;
      document.title = "The page's own";
      TestBed.tick();
      // Not a key
      expect(document.title).toBe("The page's own");
      expect(spectator.service.language).toBe("pt-BR");
      expect(document.documentElement.lang).toBe(lang);
      await spectator.service.ready;
      expect(spectator.service.language).toBe("en-US");
      expect(text("app")).toBe("Home");
    });

    it("Should be the app's own when the saved one can't load, still saved", async () => {
      localStorage.setItem("language", "en-US");
      loads.enCore.mockRejectedValueOnce(new Error("offline"));
      const i18n = await start();
      expect(i18n.language).toBe("pt-BR");
      expect(saved()).toBe("en-US");
    });
  });

  describe("setLanguage", () => {
    it("Should load the texts, use them and remember the choice", async () => {
      const i18n = await start();
      await i18n.setLanguage("en-US");
      TestBed.tick();
      expect(text("app")).toBe("Home");
      expect(saved()).toBe("en-US");
      expect(document.documentElement.lang).toBe("en-US");
    });

    it.each([
      ["en-GB", "en-US"],
      ["eo-XX", "eo"],
      ["fr-FR", "pt-BR"],
    ])("Should take the nearest to %s: %s", async (asked, used) => {
      const i18n = await start();
      await i18n.setLanguage(asked);
      expect(i18n.language).toBe(used);
      expect(saved()).toBe(used);
    });

    it("Should load a language's texts once", async () => {
      const i18n = await start();
      await i18n.setLanguage("en-US");
      await i18n.setLanguage("pt-BR");
      await i18n.setLanguage("en-US");
      expect(loads.enCore).toHaveBeenCalledOnce();
    });

    it("Should keep the language picked last, whichever loads slower", async () => {
      const i18n = await start();
      const slow = new Subject<object>();
      loads.enCore.mockReturnValueOnce(firstValueFrom(slow));
      const slower = i18n.setLanguage("en-US");
      await i18n.setLanguage("eo");
      slow.next(enCore);
      await slower;
      expect(i18n.language).toBe("eo");
      expect(saved()).toBe("eo");
    });

    it("Should remember one that can't load, and say to reload the page", async () => {
      const i18n = await start();
      loads.enCore.mockRejectedValueOnce(new Error("offline"));
      await i18n.setLanguage("en-US");
      expect(i18n.language).toBe("pt-BR");
      expect(errorMessage).toHaveBeenCalledExactlyOnceWith("Recarregue");
      // For the reloaded page
      expect(saved()).toBe("en-US");
    });

    it("Should say nothing of one that can't load once another was picked", async () => {
      const i18n = await start();
      loads.enCore.mockRejectedValueOnce(new Error("offline"));
      const failing = i18n.setLanguage("en-US");
      await i18n.setLanguage("eo");
      await failing;
      expect(i18n.language).toBe("eo");
      expect(saved()).toBe("eo");
      expect(errorMessage).not.toHaveBeenCalled();
    });

    it("Should win over the first language, still loading", async () => {
      localStorage.setItem("language", "en-US");
      spectator = createService();
      await spectator.service.setLanguage("eo");
      await spectator.service.ready;
      expect(spectator.service.language).toBe("eo");
    });

    it("Should still change the language when storage is blocked", async () => {
      const i18n = await start();
      blockStorage();
      await i18n.setLanguage("en-US");
      expect(i18n.language).toBe("en-US");
    });
  });

  describe("loadPages", () => {
    it("Should load them once, then with each language picked", async () => {
      const i18n = await start();
      expect(loads.ptPages).not.toHaveBeenCalled();
      await i18n.loadPages();
      await i18n.loadPages();
      expect(loads.ptPages).toHaveBeenCalledOnce();
      expect(text("new")).toBe("Novo");
      await i18n.setLanguage("en-US");
      expect(text("new")).toBe("New");
      expect(text("app")).toBe("Home");
      // A language with no pages of its own
      await i18n.setLanguage("eo");
      expect(text("app")).toBe("Hejmo");
    });

    it("Should load the saved language's, asked before it's in use", async () => {
      localStorage.setItem("language", "en-US");
      spectator = createService();
      await spectator.service.loadPages();
      expect(text("new")).toBe("New");
      expect(loads.ptPages).not.toHaveBeenCalled();
    });

    it("Should try again after they fail to load", async () => {
      const i18n = await start();
      const error = new Error("offline");
      loads.ptPages.mockRejectedValueOnce(error);
      await expect(i18n.loadPages()).rejects.toBe(error);
      await i18n.loadPages();
      expect(text("new")).toBe("Novo");
    });
  });

  describe("the tab's title", () => {
    let harness: RouterTestingHarness;
    beforeEach(async () => {
      await start();
      await spectator.service.loadPages();
      harness = await RouterTestingHarness.create();
    });

    const titleAt = async (url: string) => {
      await harness.navigateByUrl(url);
      TestBed.tick();
      return document.title;
    };

    it.each([
      ["the app's name where no route has one", "/", "Casa"],
      ["the route's, once each", "/users/again", "Usuários"],
      [
        "every open route's, the outermost first",
        "/users/new",
        "Usuários | Novo",
      ],
      ["the app's name for a blank one of the app's", "/school", "Casa"],
    ])("Should be %s", async (_, url, title) => {
      expect(await titleAt(url)).toBe(title);
    });

    it("Should follow the language and the app's own titles", async () => {
      await titleAt("/users/new");
      await spectator.service.setLanguage("en-US");
      TestBed.tick();
      expect(document.title).toBe("Users | New");
      await titleAt("/school");
      schoolName.set("Escola");
      TestBed.tick();
      expect(document.title).toBe("Escola");
      expect(spectator.inject(Router).url).toBe("/school");
    });
  });
});

describe("I18nService with the languages alone", () => {
  const createService = createServiceFactory({
    service: I18nService,
    providers: [
      provideTranslateService(),
      provideLanguages({
        texts: { en: { core: () => ({ app: "Home" }) } },
        fallback: "en",
        appTitle: "app" as TextKey,
        notLoaded: "notLoaded" as TextKey,
      }),
    ],
  });

  it("Should need neither pages nor titles of its own", async () => {
    const spectator = createService();
    await spectator.service.loadPages();
    TestBed.tick();
    expect(document.title).toBe("Home");
  });
});

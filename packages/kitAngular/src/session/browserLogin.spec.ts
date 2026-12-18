import { DOCUMENT } from "@angular/common";
import {
  createEnvironmentInjector,
  EnvironmentInjector,
  inject,
  Injectable,
  InjectionToken,
} from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { firstValueFrom, type Observable, of, Subject } from "rxjs";
import { Logger, LogLevel } from "../utils/logger";
import { BrowserLogin, LOAD_APP, loginEndWaitMs } from "./browserLogin";

Logger.level = LogLevel.Off;

interface Login {
  accessToken: string;
  refreshToken: string;
  user: { id: string; mustChangePassword?: boolean };
}

const loginOf = (id: string, version = 1): Login => ({
  accessToken: `${id}-access-${version}`,
  refreshToken: `${id}-refresh-${version}`,
  user: { id },
});

const refreshRequest = vi.fn<(refreshToken: string) => Observable<Login>>();

const OPTIONS = new InjectionToken<{
  logoutPage?: string;
  homePage?: string;
}>("options", {
  providedIn: "root",
  factory: () => ({}),
});

@Injectable()
class SpecLogin extends BrowserLogin<Login> {
  constructor() {
    super({
      ...inject(OPTIONS),
      read: (stored) => ("user" in stored ? (stored as Login) : null),
      accountOf: ({ user }) => user.id,
      refresh: (refreshToken) => {
        // In the login's injection context
        inject(LOAD_APP);
        return refreshRequest(refreshToken);
      },
    });
  }
}

describe("BrowserLogin", () => {
  const stored = () =>
    JSON.parse(localStorage.getItem("credentials") ?? "null") as Login | null;
  const heard = (key: string | null = "credentials") =>
    window.dispatchEvent(new StorageEvent("storage", { key }));

  // A tab of the browser: its own login over the storage they all share. The
  // browser tells the other tabs of a change in its own time (`heard()`)
  const openTab = () => {
    const loaded = vi.fn<(page?: string) => void>();
    const injector = createEnvironmentInjector(
      [{ provide: LOAD_APP, useValue: loaded }, SpecLogin],
      TestBed.inject(EnvironmentInjector),
    );
    const login = injector.get(SpecLogin);
    const screens = () => login.current()?.accessToken ?? null;
    return { login, loaded, screens, close: () => injector.destroy() };
  };

  const answered = async (answer: Observable<Login>) => {
    const answers: Login[] = [];
    answer.subscribe({ next: (login) => answers.push(login), error: () => {} });
    await new Promise((resolve) => setTimeout(resolve));
    return answers;
  };

  beforeEach(() => {
    localStorage.clear();
    refreshRequest
      .mockReset()
      .mockImplementation((refreshToken) =>
        of(loginOf(refreshToken.split("-")[0] ?? "", 2)),
      );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe("in one tab", () => {
    it("Should keep the login for the next time the app loads", async () => {
      const tab = openTab();
      expect(tab.login.current()).toBeNull();
      expect(tab.login.accountId()).toBeNull();

      expect(await firstValueFrom(tab.login.enter(loginOf("ana")))).toEqual(
        loginOf("ana"),
      );
      expect(tab.login.current()).toEqual(loginOf("ana"));
      expect(tab.login.accountId()).toBe("ana");
      tab.close();
      expect(openTab().login.current()).toEqual(loginOf("ana"));
    });

    it.each([
      [
        "another app's login",
        JSON.stringify(loginOf("ana")).replace("user", "x"),
      ],
      ["no tokens", JSON.stringify({ user: { id: "ana" } })],
      ["a token that isn't text", '{"accessToken":"a","refreshToken":1}'],
      ["null", "null"],
      ["what isn't JSON", "{"],
    ])("Should drop %s", (_, saved) => {
      localStorage.setItem("credentials", saved);
      expect(openTab().login.current()).toBeNull();
      expect(localStorage.getItem("credentials")).toBeNull();
    });

    it("Should keep the login to itself in a browser that blocks the storage", async () => {
      const refuse = () => {
        throw new DOMException("Blocked", "SecurityError");
      };
      vi.stubGlobal("localStorage", {
        getItem: refuse,
        setItem: refuse,
        removeItem: refuse,
        clear: () => {},
      });
      const tab = openTab();
      tab.login.enter(loginOf("ana"));
      await firstValueFrom(tab.login.refresh());
      expect(tab.screens()).toBe("ana-access-2");
      expect(tab.login.end()).toBe(true);
      expect(tab.screens()).toBeNull();
    });

    it("Should change what's stored of the account", () => {
      const tab = openTab();
      const change = (login: Login) => ({
        ...login,
        user: { ...login.user, mustChangePassword: true },
      });
      tab.login.update(change);
      expect(stored()).toBeNull();

      tab.login.enter(loginOf("ana"));
      tab.login.update(change);
      expect(stored()?.user.mustChangePassword).toBe(true);
      expect(tab.login.current()?.user.mustChangePassword).toBe(true);
    });
  });

  describe("what ends with a login", () => {
    it("Should end with it, told whose it was, whatever its failures", () => {
      const tab = openTab();
      const forgotten: string[] = [];
      tab.login.onEnd(() => {
        throw new Error("Not subscribed");
      });
      tab.login.onEnd(() => Promise.reject(new Error("Refused")));
      tab.login.onEnd(({ user }) => forgotten.push(user.id));
      // Nobody logged in: nothing to end
      expect(tab.login.end()).toBe(true);
      expect(forgotten).toEqual([]);

      tab.login.enter(loginOf("ana"));
      // The same account's new tokens end nothing
      tab.login.enter(loginOf("ana", 2));
      expect(forgotten).toEqual([]);

      expect(tab.login.end()).toBe(true);
      expect(forgotten).toEqual(["ana"]);
      expect(stored()).toBeNull();
      expect(tab.login.current()).toBeNull();
      expect(tab.loaded).not.toHaveBeenCalled();
    });

    it("Should end before another account's link loads the app at its page, never with the new login on the old screens", async () => {
      const tab = openTab();
      tab.login.enter(loginOf("ana"));
      const pushEnded = new Subject<void>();
      tab.login.onEnd(() => firstValueFrom(pushEnded));

      const answers = answered(tab.login.enter(loginOf("rui"), "/home"));
      expect(stored()).toEqual(loginOf("rui"));
      expect(tab.screens()).toBe("ana-access-1");
      expect(tab.loaded).not.toHaveBeenCalled();

      pushEnded.next();
      // What waited for the login isn't answered: the page is going
      expect(await answers).toEqual([]);
      expect(tab.loaded).toHaveBeenCalledExactlyOnceWith("/home");
    });

    it("Should not hold the next login for long", async () => {
      vi.useFakeTimers();
      const tab = openTab();
      tab.login.enter(loginOf("ana"));
      tab.login.onEnd(() => new Promise(() => {}));
      tab.login.enter(loginOf("rui"));
      await vi.advanceTimersByTimeAsync(loginEndWaitMs - 1);
      expect(tab.loaded).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(tab.loaded).toHaveBeenCalledExactlyOnceWith();
    });

    it("Should load the app at once when nothing has to be waited for", () => {
      const tab = openTab();
      tab.login.enter(loginOf("ana"));
      tab.login.enter(loginOf("rui"), "/home");
      expect(tab.loaded).toHaveBeenCalledExactlyOnceWith("/home");
    });

    it("Should end for a login over another tab's, not heard of yet", async () => {
      const loginPage = openTab();
      const ended = vi.fn(() => Promise.resolve());
      loginPage.login.onEnd(ended);
      openTab().login.enter(loginOf("ana"));

      expect(
        await firstValueFrom(loginPage.login.enter(loginOf("rui"))),
      ).toEqual(loginOf("rui"));
      expect(ended).toHaveBeenCalledExactlyOnceWith(loginOf("ana"));
      // Nobody's screens were here
      expect(loginPage.loaded).not.toHaveBeenCalled();
    });
  });

  describe("in two tabs", () => {
    const twoTabs = (login = loginOf("ana")) => {
      localStorage.setItem("credentials", JSON.stringify(login));
      return [openTab(), openTab()] as const;
    };

    it("Should load the other tab anew when the person logs out in one", () => {
      const [first, second] = twoTabs();
      first.login.end();
      heard();
      expect(second.loaded).toHaveBeenCalledExactlyOnceWith();
      expect(first.loaded).not.toHaveBeenCalled();
    });

    it("Should never give one person's screens the next one's tokens, nor end the next one's login", async () => {
      const [first, second] = twoTabs();
      // Ana leaves and Rui logs in; the other tab, asleep, heard nothing
      first.login.end();
      first.login.enter(loginOf("rui"));

      // Ana's screen asks for something, refused: her sessions ended
      expect(second.login.replaced("ana-access-1")).toBeNull();
      expect(await answered(second.login.refresh("ana-access-1"))).toEqual([]);
      expect(second.screens()).toBe("ana-access-1");
      expect(refreshRequest).not.toHaveBeenCalled();
      expect(second.loaded).toHaveBeenCalledWith();

      // Or it ends its session: Rui's isn't its own to end
      expect(second.login.end()).toBe(false);
      second.login.update(() => loginOf("ana", 3));
      expect(stored()).toEqual(loginOf("rui"));

      second.loaded.mockClear();
      heard();
      expect(second.loaded).toHaveBeenCalledOnce();
      expect(first.loaded).not.toHaveBeenCalled();
    });

    it("Should follow a tab shown again after the browser froze it", () => {
      const [first, second] = twoTabs();
      first.login.enter(loginOf("ana", 2));
      window.dispatchEvent(new Event("pageshow"));
      expect(second.screens()).toBe("ana-access-2");
    });

    it("Should keep the other tab's screens when the same account logs in again", () => {
      const [first, second] = twoTabs();
      first.login.enter(loginOf("ana", 5));
      heard();
      expect(second.screens()).toBe("ana-access-5");
      expect(second.loaded).not.toHaveBeenCalled();
    });

    it("Should take up a login in a tab without one, and one the storage lost", () => {
      const loginPage = openTab();
      const other = openTab();
      other.login.enter(loginOf("ana"));
      heard("theme");
      expect(loginPage.screens()).toBeNull();
      heard();
      expect(loginPage.screens()).toBe("ana-access-1");
      expect(loginPage.loaded).not.toHaveBeenCalled();

      localStorage.clear();
      heard(null);
      expect(loginPage.loaded).toHaveBeenCalledOnce();
    });

    it("Should hear nothing once closed", () => {
      const [first, second] = twoTabs();
      second.close();
      first.login.enter(loginOf("ana", 2));
      heard();
      expect(second.screens()).toBe("ana-access-1");
    });
  });

  describe("a refresh", () => {
    // The browser's lock: one task at a time, in order
    const stubLocks = () => {
      let last: Promise<unknown> = Promise.resolve();
      const request = vi.fn((_name: string, task: () => Promise<unknown>) => {
        const turn = last.then(task);
        last = turn.catch(() => undefined);
        return turn;
      });
      vi.stubGlobal("navigator", { locks: { request } });
      return request;
    };

    it("Should be one request for all who ask at once, and for the tab waiting its turn", async () => {
      const request = stubLocks();
      const first = openTab();
      first.login.enter(loginOf("ana"));
      const second = openTab();

      const answers = await Promise.all(
        [
          first.login.refresh("ana-access-1"),
          first.login.refresh("ana-access-1"),
          second.login.refresh("ana-access-1"),
        ].map((answer) => firstValueFrom(answer)),
      );

      expect(answers).toEqual(Array(3).fill(loginOf("ana", 2)));
      expect(refreshRequest).toHaveBeenCalledExactlyOnceWith("ana-refresh-1");
      expect(request).toHaveBeenCalledWith(
        "auth-refresh",
        expect.any(Function),
      );
      expect(second.screens()).toBe("ana-access-2");
      expect(stored()).toEqual(loginOf("ana", 2));
    });

    it("Should answer with the login that replaced the refused token, and refresh again without one", async () => {
      const tab = openTab();
      tab.login.enter(loginOf("ana", 1));
      // Another tab's refresh, not heard of yet
      localStorage.setItem("credentials", JSON.stringify(loginOf("ana", 7)));

      expect(await firstValueFrom(tab.login.refresh("ana-access-1"))).toEqual(
        loginOf("ana", 7),
      );
      expect(refreshRequest).not.toHaveBeenCalled();
      expect(tab.login.replaced("ana-access-7")).toBeNull();

      // The account's access changed: the stored token is the old one too
      await firstValueFrom(tab.login.refresh());
      expect(refreshRequest).toHaveBeenCalledExactlyOnceWith("ana-refresh-7");
    });

    it("Should fail as its request failed, the login kept, and ask again next time", async () => {
      const tab = openTab();
      tab.login.enter(loginOf("ana"));
      const lost = new Error("Sem conexão");
      const request = new Subject<Login>();
      refreshRequest.mockReturnValueOnce(request);
      const refreshed = firstValueFrom(tab.login.refresh());
      await Promise.resolve();
      request.error(lost);
      await expect(refreshed).rejects.toBe(lost);
      expect(tab.login.current()).toEqual(loginOf("ana"));

      expect(await firstValueFrom(tab.login.refresh())).toEqual(
        loginOf("ana", 2),
      );
    });

    it("Should fail without a login", async () => {
      await expect(
        firstValueFrom(openTab().login.refresh("old")),
      ).rejects.toThrow("Logged out");
    });

    it("Should not bring back a login ended while it was on its way", async () => {
      const tab = openTab();
      tab.login.enter(loginOf("ana"));
      const request = new Subject<Login>();
      refreshRequest.mockReturnValue(request);
      const refreshed = firstValueFrom(tab.login.refresh());
      await Promise.resolve();
      tab.login.end();
      request.next(loginOf("ana", 2));
      await expect(refreshed).rejects.toThrow("Logged out");
      expect(stored()).toBeNull();
      expect(tab.loaded).not.toHaveBeenCalled();
    });

    it("Should take the login the person gave in another tab, its own refused meanwhile", async () => {
      const tab = openTab();
      tab.login.enter(loginOf("ana"));
      const request = new Subject<Login>();
      refreshRequest.mockReturnValue(request);
      const refreshed = firstValueFrom(tab.login.refresh());
      await Promise.resolve();
      localStorage.setItem("credentials", JSON.stringify(loginOf("ana", 9)));
      request.error(new Error("Sessão expirada"));
      expect(await refreshed).toEqual(loginOf("ana", 9));
      expect(tab.screens()).toBe("ana-access-9");
    });

    it("Should load the app anew, answering nothing, when the next person logged in while it waited", async () => {
      stubLocks();
      const tab = openTab();
      tab.login.enter(loginOf("ana"));
      const answer = answered(tab.login.refresh());
      localStorage.setItem("credentials", JSON.stringify(loginOf("rui")));
      expect(await answer).toEqual([]);
      expect(tab.loaded).toHaveBeenCalledExactlyOnceWith();
      expect(stored()).toEqual(loginOf("rui"));
      expect(refreshRequest).not.toHaveBeenCalled();
    });
  });

  describe("at the page that logs out", () => {
    const start = location.pathname;
    afterEach(() => {
      history.replaceState(null, "", start);
    });
    // Ana's tab, logging out as Rui logs in, in another tab
    const anaLeaves = (address: string) => {
      history.replaceState(null, "", address);
      const tab = openTab();
      tab.login.enter(loginOf("ana"));
      localStorage.setItem("credentials", JSON.stringify(loginOf("rui")));
      return tab;
    };

    it.each([
      ["/logout", "/"],
      ["/logout/?from=menu", "/"],
      ["/app/logout", "/app/"],
    ])("Should load the first page from %s, %s", (address, page) => {
      const tab = anaLeaves(address);
      expect(tab.login.end()).toBe(false);
      expect(tab.loaded).toHaveBeenCalledExactlyOnceWith(page);
      expect(stored()).toEqual(loginOf("rui"));
    });

    it("Should load it when the other tab's login is heard of, too", () => {
      const tab = anaLeaves("/logout");
      heard();
      expect(tab.loaded).toHaveBeenCalledExactlyOnceWith("/");
    });

    it("Should open the page asked for", () => {
      const tab = anaLeaves("/logout");
      tab.login.enter(loginOf("bia"), "/books");
      expect(tab.loaded).toHaveBeenCalledExactlyOnceWith("/books");
    });

    it("Should stay where the tab is anywhere else", () => {
      const tab = anaLeaves("/books");
      tab.login.end();
      expect(tab.loaded).toHaveBeenCalledExactlyOnceWith();
    });

    it.each([
      ["/logout", "/home"],
      ["/app/logout", "/app/home"],
    ])("Should load the app's own first page from %s, %s", (address, page) => {
      TestBed.overrideProvider(OPTIONS, { useValue: { homePage: "/home" } });
      const tab = anaLeaves(address);
      tab.login.end();
      expect(tab.loaded).toHaveBeenCalledExactlyOnceWith(page);
    });

    it("Should go by the app's own address for it", () => {
      TestBed.overrideProvider(OPTIONS, {
        useValue: { logoutPage: "/sair" },
      });
      const tab = anaLeaves("/sair");
      tab.login.end();
      expect(tab.loaded).toHaveBeenCalledExactlyOnceWith("/");
    });
  });

  describe("LOAD_APP", () => {
    it("Should load the page given, or the one the tab is on", () => {
      const location = { reload: vi.fn(), replace: vi.fn() };
      TestBed.configureTestingModule({
        providers: [
          {
            provide: DOCUMENT,
            useValue: { location, querySelectorAll: () => [] },
          },
        ],
      });
      const load = TestBed.inject(LOAD_APP);
      load();
      expect(location.reload).toHaveBeenCalledOnce();
      load("/home");
      expect(location.replace).toHaveBeenCalledExactlyOnceWith("/home");
    });
  });
});

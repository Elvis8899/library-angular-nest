import { EMPTY, type Observable } from "rxjs";
import { expectStaysWhenRefused, type RefusedEdit } from "./editGuard";

interface Request {
  query?: { editFingerprint: string };
}

describe("expectStaysWhenRefused", () => {
  // A form's save over its mocks, which an edit that goes wrong replaces
  const form = (
    sent: Request = { query: { editFingerprint: "as-read" } },
    closes = false,
  ): RefusedEdit & { close: ReturnType<typeof vi.fn> } => {
    const put = vi.fn<(request: Request) => Observable<unknown>>(() => EMPTY);
    const close = vi.fn();
    const notify = { errorMessage: vi.fn() };
    return {
      put,
      close,
      notify,
      save: () => {
        put(sent).subscribe({
          error: ({ message }: { message: string }) => {
            notify.errorMessage(message);
            if (closes) close();
          },
        });
      },
      editFingerprint: "as-read",
      code: "reason.changed",
    };
  };

  it("Should pass for a form that stays open and says why", () => {
    expectStaysWhenRefused(form());
    const { close: _, ...page } = form();
    expectStaysWhenRefused(page);
  });

  it("Should fail for one that sends no fingerprint, closes or says nothing", () => {
    expect(() => {
      expectStaysWhenRefused(form({}));
    }).toThrow();
    expect(() => {
      expectStaysWhenRefused(form(undefined, true));
    }).toThrow();
    expect(() => {
      expectStaysWhenRefused({
        ...form(),
        notify: { errorMessage: vi.fn() },
      });
    }).toThrow();
  });
});

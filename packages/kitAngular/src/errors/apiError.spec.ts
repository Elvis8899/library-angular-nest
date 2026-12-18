/// <reference path="../testing/specRoutes.ts" />
import type { ErrorCode } from "@elvis8899/kit-routes";
import { EMPTY } from "rxjs";
import type { ApiCall } from "../api/apiRoutes";
import {
  detailsOf,
  inLanguage,
  isApiRefusal,
  isChangedMeanwhile,
} from "./apiError";

describe("isApiRefusal", () => {
  it("Should tell the API's refusals, by their code", () => {
    expect(
      isApiRefusal({ code: "auth.sessionExpired", message: "Sessão expirada" }),
    ).toBe(true);
  });

  it("Should leave out the API's own failure, coded too (its database's error)", () => {
    expect(
      isApiRefusal({
        code: "unknown",
        message: "Algo deu errado",
        statusCode: 500,
      }),
    ).toBe(false);
    expect(
      isApiRefusal({
        code: "auth.sessionExpired",
        message: "",
        statusCode: 401,
      }),
    ).toBe(true);
  });

  it("Should leave out what didn't come from the API", () => {
    expect(
      [
        { message: "Http failure response: 0 Unknown Error" },
        { code: 1 },
        new Error("offline"),
        "falhou",
        null,
        undefined,
      ].map(isApiRefusal),
    ).toEqual([false, false, false, false, false, false]);
  });
});

describe("isChangedMeanwhile", () => {
  it("Should tell the refusals the API marks changed meanwhile", () => {
    expect(
      isChangedMeanwhile({ code: "item.changed", changedMeanwhile: true }),
    ).toBe(true);
  });

  it("Should leave other errors out, whatever their code's name", () => {
    expect(isChangedMeanwhile({ code: "item.changed" })).toBe(false);
    expect(isChangedMeanwhile({ message: "falhou" })).toBe(false);
    expect(isChangedMeanwhile(null)).toBe(false);
  });
});

// A call that may fail with the codes, as ApiService types its answers
const refusing = <Code extends ErrorCode, T = unknown>() =>
  EMPTY as unknown as ApiCall<T, Code>;

describe("detailsOf", () => {
  const add = refusing<"item.nameTaken" | "item.notFound">();

  it("Should give the details of an error with one of the codes", () => {
    const error = { code: "item.nameTaken", details: { itemId: "i1" } };
    const details: { itemId: string } | null = detailsOf(
      error,
      add,
      "item.nameTaken",
    );
    expect(details).toEqual({ itemId: "i1" });
    expect(detailsOf({ code: "item.notFound" }, add, "item.notFound")).toBe(
      null,
    );
  });

  it("Should give nothing for another code, or an error without one", () => {
    expect(
      detailsOf(
        { code: "user.emailTaken", details: {} },
        add,
        "item.nameTaken",
      ),
    ).toBeNull();
    expect(detailsOf({ message: "falhou" }, add, "item.nameTaken")).toBeNull();
    expect(detailsOf(null, add, "item.nameTaken")).toBeNull();
  });

  it("Should take only codes the call may fail with", () => {
    // @ts-expect-error: the call doesn't answer it
    detailsOf(null, add, "user.emailTaken");
    // A save that edits or creates: either route's (answering something
    // else each, as an edit and a create do)
    const save =
      Math.random() < 2 ? refusing<"user.notFound", { id: string }>() : add;
    expect(detailsOf(null, save, "item.nameTaken")).toBeNull();
    // @ts-expect-error: neither answers it
    detailsOf(null, save, "user.emailTaken");
  });
});

describe("inLanguage", () => {
  const body = {
    message: "Nome em uso",
    code: "item.nameTaken",
    messages: { "pt-BR": "Nome em uso", "en-US": "Name taken" },
  };

  it("Should give the error its text in the first language it has", () => {
    expect(inLanguage(body, ["en-US", "pt-BR"]).message).toBe("Name taken");
    expect(inLanguage(body, [null, "fr-FR", "pt-BR"]).message).toBe(
      "Nome em uso",
    );
  });

  it("Should keep the error as it came without one of the languages", () => {
    expect(inLanguage(body, [undefined, "fr-FR"])).toBe(body);
    const plain = { message: "Falhou" };
    expect(inLanguage(plain, ["pt-BR"])).toBe(plain);
    const odd = { message: "Falhou", messages: null };
    expect(inLanguage(odd, ["pt-BR"])).toBe(odd);
  });
});

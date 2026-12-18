/// <reference path="./testing/specRoutes.ts" />
import { TestBed } from "@angular/core/testing";
import { ApiService } from "@elvis8899/kit-angular";
import { firstValueFrom, of, Subject } from "rxjs";
import { apiCall } from "./apiCall";
import { apiError, apiTesting } from "./apiTesting";

describe("apiTesting", () => {
  const api = apiTesting();
  const service = api.service;

  beforeEach(() => {
    api.reset();
  });

  it("Should answer each route what the spec gives, and keep what each call sent", async () => {
    api
      .answer("GET reasons", [{ id: "r1", name: "Falta de peça" }])
      .answer("PUT reasons/:id", ({ params, body }) => ({
        id: params.id,
        ...body,
      }))
      .answer("POST reasons/:id/close");

    expect(await firstValueFrom(service.get("reasons"))).toEqual([
      { id: "r1", name: "Falta de peça" },
    ]);
    expect(
      await firstValueFrom(
        service.put("reasons/:id", {
          params: { id: "r1" },
          body: { name: "Chuva" },
        }),
      ),
    ).toEqual({ id: "r1", name: "Chuva" });
    // A route that answers nothing completes
    await firstValueFrom(
      service.post("reasons/:id/close", {
        params: { id: "r1" },
        body: { note: null },
      }),
    );

    expect(api.sent("PUT reasons/:id")).toEqual([
      { params: { id: "r1" }, body: { name: "Chuva" } },
    ]);
    expect(api.lastSent("POST reasons/:id/close")).toEqual({
      params: { id: "r1" },
      body: { note: null },
    });
    expect(api.lastSent("GET files/:id")).toBeUndefined();
    expect(api.lastOptions("POST reasons/:id/close")).toBeUndefined();
    expect(api.routes()).toEqual([
      "GET reasons",
      "PUT reasons/:id",
      "POST reasons/:id/close",
    ]);

    api.clearCalls();
    expect(api.routes()).toEqual([]);
  });

  it("Should answer later when given an Observable, and a file's bytes on a download", async () => {
    const later = new Subject<[]>();
    const file = new Blob(["pdf"]);
    api.answer("GET reasons", () => later).answer("GET files/:id", file);

    const answered = firstValueFrom(service.get("reasons"));
    later.next([]);
    expect(await answered).toEqual([]);
    expect(
      await firstValueFrom(
        service.download(
          "files/:id",
          { params: { id: "f1" } },
          { headers: { noauth: "true" } },
        ),
      ),
    ).toBe(file);
    expect(api.lastOptions("GET files/:id")).toEqual({
      headers: { noauth: "true" },
    });
  });

  it("Should answer a POST download with the bytes made from what it sent", async () => {
    api.answer("POST previews", ({ body }) => new Blob([body.name]));

    const preview = await firstValueFrom(
      service.downloadPost("previews", { body: { name: "Chuva" } }),
    );
    expect(await preview.text()).toBe("Chuva");
    expect(api.lastSent("POST previews")).toEqual({ body: { name: "Chuva" } });
  });

  it("Should fail a route with the error given, a 500 otherwise", async () => {
    api
      .fail("GET reasons")
      .fail("DELETE reasons/:id/tags/:tag", apiError(409, "taken"));

    await expect(firstValueFrom(service.get("reasons"))).rejects.toMatchObject({
      status: 500,
    });
    await expect(
      firstValueFrom(
        service.delete("reasons/:id/tags/:tag", {
          params: { id: "r1", tag: "t1" },
        }),
      ),
    ).rejects.toMatchObject({ status: 409, error: "taken" });
  });

  it("Should answer a route with a spec's mock, kept after a reset", async () => {
    const list = api.fn("GET reasons");
    list.mockReturnValue(of([]));
    api.reset();

    expect(await firstValueFrom(service.get("reasons"))).toEqual([]);
    expect(list).toHaveBeenCalledWith({});

    list.mockReset();
    expect(await firstValueFrom(service.get("reasons"))).toBeUndefined();
  });

  it("Should answer with its mock's own answer until the spec changes it", async () => {
    const update = api.fn("PUT reasons/:id", ({ params, body }) =>
      of({ id: params.id, ...body }),
    );

    expect(
      await firstValueFrom(
        service.put("reasons/:id", {
          params: { id: "r2" },
          body: { name: "Sol" },
        }),
      ),
    ).toEqual({ id: "r2", name: "Sol" });
    expect(update).toHaveBeenCalledOnce();
  });

  it("Should send nothing until subscribed, and once for each subscription, as HttpClient", async () => {
    const remove = api.fn("DELETE reasons/:id/tags/:tag");
    const params = { id: "r1", tag: "t1" };
    const call = service.delete("reasons/:id/tags/:tag", { params });
    expect(remove).not.toHaveBeenCalled();
    expect(api.routes()).toEqual([]);

    await firstValueFrom(call);
    await firstValueFrom(call);
    expect(remove).toHaveBeenCalledTimes(2);
    expect(api.sent("DELETE reasons/:id/tags/:tag")).toEqual([
      { params },
      { params },
    ]);
  });

  it("Should answer with what the route answers when subscribed", async () => {
    api.answer("GET reasons", []);
    const list = service.get("reasons");
    api.answer("GET reasons", [{ id: "r1", name: "Chuva" }]);
    expect(await firstValueFrom(list)).toEqual([{ id: "r1", name: "Chuva" }]);
  });

  it("Should throw on a call to a route without an answer, naming it", () => {
    expect(() =>
      service.download("files/:id", { params: { id: "f1" } }),
    ).toThrow("apiTesting: no answer for GET files/:id");
    expect(api.routes()).toEqual([]);
  });

  it("Should stand in for ApiService where it's provided", () => {
    TestBed.configureTestingModule({ providers: [api.provider] });
    expect(TestBed.inject(ApiService)).toBe(service);
  });

  describe("apiCall", () => {
    it("Should give the answer as an ApiCall, the same Observable", async () => {
      const answer = of(1);
      const call = apiCall(answer);
      expect(call).toBe(answer);
      expect(await firstValueFrom(call)).toBe(1);
    });
  });
});

import { describe, expect, it } from "vitest";
import { hideSecrets } from "./secrets.js";

describe("hideSecrets", () => {
  const request = { url: "/v1/books", query: {}, headers: {} };
  const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl";

  it("Should hide the headers that carry a credential, and keep the others", () => {
    expect(
      hideSecrets({
        ...request,
        headers: {
          authorization: "Bearer abc",
          cookie: "session=abc",
          "x-api-key": "abc",
          "x-auth-token": ["abc"],
          "x-amz-credential": "abc",
          "x-forwarded-auth": "Basic abc",
          "x-session": `v1 ${jwt}`,
          "user-agent": "a-browser",
          "idempotency-key": "k1",
          accept: undefined,
        },
      }).headers,
    ).toEqual({
      authorization: "[Redacted]",
      cookie: "[Redacted]",
      "x-api-key": "[Redacted]",
      "x-auth-token": "[Redacted]",
      "x-amz-credential": "[Redacted]",
      "x-forwarded-auth": "[Redacted]",
      "x-session": "[Redacted]",
      "user-agent": "a-browser",
      "idempotency-key": "k1",
      accept: undefined,
    });
  });

  it("Should hide a token in a route's path, by its parameter's name", () => {
    const hidden = (url: string, routeUrl: string) =>
      hideSecrets({ ...request, url, routeUrl }).url;

    expect([
      hidden("/v1/invites/abc", "/v1/invites/:token"),
      hidden("/v1/pay/r1/abc/pix?x=1", "/v1/pay/:id/:payToken/pix"),
      hidden("/v1/files/r1.abc", "/v1/files/:id.:token"),
      hidden("/v1/units/kg", "/v1/units/:code"),
      hidden(`/v1/units/${jwt}`, "/v1/units/:code"),
      // Deeper than its route says, which only a wildcard's is
      hidden("/swagger/static/a.css", "/swagger/*"),
    ]).toEqual([
      "/v1/invites/[Redacted]",
      "/v1/pay/r1/[Redacted]/pix?x=1",
      "/v1/files/[Redacted]",
      "/v1/units/kg",
      "/v1/units/[Redacted]",
      "/swagger/static/a.css",
    ]);
  });

  it("Should hide a token in the query string, in the address and parsed", () => {
    expect(
      hideSecrets({
        url: `/v1/files?access%5Ftoken=a=b&page=2&flag&next=${jwt}&bad%E0=1&reset-token=c#d`,
        routeUrl: "/v1/files",
        query: { access_token: "a=b", page: "2", list: ["1", jwt] },
        headers: {},
      }),
    ).toEqual({
      url: "/v1/files?access%5Ftoken=[Redacted]&page=2&flag&next=[Redacted]&bad%E0=1&reset-token=[Redacted]#[Redacted]",
      query: { access_token: "[Redacted]", page: "2", list: "[Redacted]" },
      headers: {},
    });
    expect(hideSecrets({ ...request, query: undefined }).query).toBeUndefined();
  });

  it("Should hide the opaque parts of a path nothing names", () => {
    const opaque = "Zm9vYmFyYmF6cXV4MTIz";
    expect(
      hideSecrets({
        url: `/v1/invites/${opaque}/`,
        query: {},
        headers: {
          referer: `https://app.example/convite/${opaque}?token=abc&tab=2`,
          "x-original-url": "/v1/public/password-resets/new",
        },
      }),
    ).toEqual({
      url: "/v1/invites/[Redacted]/",
      query: {},
      headers: {
        referer:
          "https://app.example/convite/[Redacted]?token=[Redacted]&tab=2",
        "x-original-url": "/v1/public/password-resets/new",
      },
    });
  });

  it("Should hide every parameter of the app's pages, however short", () => {
    const shown = (address: string) =>
      hideSecrets(
        { ...request, headers: { referer: address } },
        [],
        ["/convite/:token", "/verificar/:code/:step"],
      ).headers["referer"];

    expect([
      shown("https://app.example/convite/abc123?tab=2"),
      shown("https://app.example/convite/abc123/"),
      shown("/verificar/K7/2"),
      shown("https://app.example/convite"),
      shown("https://app.example/livros/abc123"),
      shown("https://app.example"),
    ]).toEqual([
      "https://app.example/convite/[Redacted]?tab=2",
      "https://app.example/convite/[Redacted]/",
      "/verificar/[Redacted]/[Redacted]",
      "https://app.example/convite",
      "https://app.example/livros/abc123",
      "https://app.example",
    ]);
  });

  it("Should hide the app's own names too, however they're spelled", () => {
    expect(
      hideSecrets(
        {
          url: "/v1/doors/1234?schoolPin=9",
          routeUrl: "/v1/doors/:pin",
          query: { schoolPin: "9" },
          headers: { "x-school-pin": "9", authorization: "x" },
        },
        ["pin", "school_pin", "X-School-Pin"],
      ),
    ).toEqual({
      url: "/v1/doors/[Redacted]?schoolPin=[Redacted]",
      query: { schoolPin: "[Redacted]" },
      headers: { "x-school-pin": "[Redacted]", authorization: "[Redacted]" },
    });
  });
});

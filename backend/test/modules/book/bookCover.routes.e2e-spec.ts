import { coverPath, maxCoverBytes } from "@library/contracts";
import { UserRoleEnum } from "@modules/user/domain/user.entity";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
import { createBook } from "@test/modules/book/createBook";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

const authCheck = new MockAuthCheckBuilder();
const e2e = useE2eApp({ authCheck, resetEachTest: true });

const png = Buffer.from("\x89PNG\r\n\x1a\n cover", "latin1");
const book = new BookInfoBuilder();
const params = { id: book.build().id };
const coverRoute = `/v1/bookInfos/${params.id}/cover`;

const changeCover = (bytes = png, name = "capa.png") => ({
  params,
  upload: { file: { name, bytes } },
});
const readBook = () => e2e.api.get("bookInfos/:id", { params });

beforeEach(async () => {
  await createBook(e2e.prisma, book);
});

describe("[e2e] PUT, GET and DELETE /v1/bookInfos/{id}/cover", () => {
  it("Should store an uploaded cover, serve it at its version for a while, and take it off", async () => {
    await e2e.api.put("bookInfos/:id/cover", changeCover());
    const path = coverPath(await readBook());

    // Anyone who sees the books reads it, at the versioned path the
    // frontend builds (its cache's headers)
    authCheck.withRole(UserRoleEnum.Client);
    const [served, downloaded] = await Promise.all([
      e2e
        .http()
        .get(path ?? "")
        .buffer(true),
      e2e.api.download("bookInfos/:id/cover", { params }),
    ]);
    authCheck.reset();
    await e2e.api.delete("bookInfos/:id/cover", { params });

    expect(served.status).toBe(HttpStatus.OK);
    expect(served.headers).toMatchObject({
      "cache-control": "private, max-age=31536000, immutable",
    });
    expect(downloaded).toEqual({ type: "image/png", bytes: png });
    const [stored, refusal] = await Promise.all([
      readBook(),
      e2e.refusal.get("bookInfos/:id/cover", { params }),
    ]);
    expect(stored.cover).toBeNull();
    expect(refusal).toEqual({
      status: HttpStatus.NOT_FOUND,
      code: "book.coverNotFound",
    });
  });

  it.each([
    [
      "a file that isn't an image",
      changeCover(Buffer.from("%PDF-1.7"), "capa.png"),
      "book.coverType",
    ],
    [
      "one past the limit",
      changeCover(Buffer.alloc(maxCoverBytes + 1, png)),
      "book.coverTooLarge",
    ],
  ] as const)("Should refuse %s with 422", async (_, request, code) => {
    expect(await e2e.refusal.put("bookInfos/:id/cover", request)).toEqual({
      status: HttpStatus.UNPROCESSABLE_ENTITY,
      code,
    });
    expect((await readBook()).cover).toBeNull();
  });

  it("Should refuse a request without a file with 422", async () => {
    // A form its contract refuses, past the typed calls
    const response = await e2e.http().put(coverRoute).send({});

    expect(response.status).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
  });

  it("Should let only the admins change or remove a cover", async () => {
    authCheck.withRole(UserRoleEnum.Client);

    const refusals = [
      await e2e.refusal.put("bookInfos/:id/cover", changeCover()),
      await e2e.refusal.delete("bookInfos/:id/cover", { params }),
    ];

    expect(refusals).toEqual([
      { status: HttpStatus.FORBIDDEN },
      { status: HttpStatus.FORBIDDEN },
    ]);
  });
});

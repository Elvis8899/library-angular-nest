import { executeTask, executeTasks } from "@elvis8899/kit-server";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { MockAuthCheckBuilder } from "@test/dataBuilders/mockAuthCheckBuilder";
import { BookInfoBuilder } from "@test/modules/book/bookInfoBuilder";
import { useE2eApp } from "@test/util/e2eApp";
import { HttpStatus } from "@test/util/httpStatus";

let bookInfoRepository: BookInfoRepository;
const e2e = useE2eApp({
  authCheck: new MockAuthCheckBuilder(),
  resetEachTest: true,
});

beforeAll(() => {
  bookInfoRepository = e2e.get(BookInfoRepository);
});

describe("[e2e] GET /v1/bookInfos", () => {
  const v1Route = "/v1/bookInfos";

  it("Should respond 200 with bookInfo List", async () => {
    const bookInfo = new BookInfoBuilder().withName("Test").build();
    await executeTask(bookInfoRepository.save(bookInfo));

    const page = await e2e.api.get("bookInfos", {
      query: { limit: 10, page: 0 },
    });
    expect(page.count).toBe(1);
    expect(page.data).toHaveLength(1);
  });

  it("Should respond 200 with the books whose name contains the search", async () => {
    const domCasmurro = new BookInfoBuilder(1).withName("Dom Casmurro").build();
    const cortico = new BookInfoBuilder(2).withName("O Cortiço").build();
    await executeTasks(
      bookInfoRepository.save(domCasmurro),
      bookInfoRepository.save(cortico),
    );

    const page = await e2e.api.get("bookInfos", {
      query: { limit: 10, page: 0, name: "casm" },
    });
    expect(page.count).toBe(1);
    expect(page.data[0]?.id).toBe(domCasmurro.id);
  });

  it("Should respond 200 with the books created in the range, sorted", async () => {
    const book = (index: number, name: string, createdAt: string) =>
      new BookInfoBuilder(index)
        .withName(name)
        .withCreatedAt(new Date(createdAt))
        .build();
    const iracema = book(1, "Iracema", "2026-10-13T12:00:00.000Z");
    const cortico = book(2, "O Cortiço", "2026-10-13T15:00:00.000Z");
    const nextDay = book(3, "Dom Casmurro", "2026-10-14T12:00:00.000Z");
    for (const b of [iracema, cortico, nextDay]) {
      await executeTask(bookInfoRepository.save(b));
    }

    const page = await e2e.api.get("bookInfos", {
      query: {
        createdFrom: new Date("2026-10-13T03:00:00.000Z"),
        createdBefore: new Date("2026-10-14T03:00:00.000Z"),
        sortBy: "name",
        order: "desc",
      },
    });
    expect(page.count).toBe(2);
    expect(page.data.map((b) => b.id)).toEqual([cortico.id, iracema.id]);
  });

  it("Should respond 422 to an unknown sort field", async () => {
    // A field its contract refuses, past the typed calls
    const response = await e2e.http().get(v1Route).query({ sortBy: "price" });
    expect(response.status).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
  });

  it("Should respond 200 with empty list", async () => {
    const page = await e2e.api.get("bookInfos", {
      query: { limit: 100, page: 1 },
    });
    expect(page.count).toBe(0);
  });
});

import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { FakeBookInfoRepository } from "@modules/book/database/fakeBookInfo.repository";
import { RealBookInfoRepository } from "@modules/book/database/realBookInfo.repository";
import { portBinding } from "@shared/utils/database/portBinding";

/** BookInfoRepository's adapters (`portBinding.ts`). */
export const bookInfoPorts = portBinding({
  port: BookInfoRepository,
  real: RealBookInfoRepository,
  fake: FakeBookInfoRepository,
});

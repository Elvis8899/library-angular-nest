import {
  Class,
  Clock,
  Container,
  DomainEventPublisher,
  factory,
  FPF,
  Provider,
  subscribeAll,
  Subscription,
  UseCaseObserver,
} from "@elvis8899/kit-server";
import { jwtOptions } from "@modules/auth/auth.config";
import { FakeRefreshSessionRepository } from "@modules/auth/database/fakeRefreshSession.repository";
import { FakeTokenRevocationRepository } from "@modules/auth/database/fakeTokenRevocation.repository";
import { RefreshSessionRepository } from "@modules/auth/database/refreshSession.repository.port";
import { TokenRevocationRepository } from "@modules/auth/database/tokenRevocation.repository.port";
import { JwtService } from "@modules/auth/utils/jwtService";
import { BookInfoRepository } from "@modules/book/database/bookInfo.repository.port";
import { FakeBookInfoRepository } from "@modules/book/database/fakeBookInfo.repository";
import { BookRentalRepository } from "@modules/rental/database/bookRental.repository.port";
import { FakeBookRentalRepository } from "@modules/rental/database/fakeBookRental.repository";
import { FakeUserRepository } from "@modules/user/database/fakeUser.repository";
import { UserRepository } from "@modules/user/database/user.repository.port";
import { PasswordHasher } from "@modules/user/domain/passwordHasher.port";
import { BcryptPasswordHasher } from "@modules/user/utils/bcryptPasswordHasher";
import { AuditLog } from "@shared/audit/auditLog";
import { FakeAuditLog } from "@shared/audit/fakeAuditLog";
import { FakeFileStorage } from "@shared/storage/fakeFileStorage";
import { FileStorage } from "@shared/storage/fileStorage";
import {
  useCasePreparations,
  useCaseRunProviders,
} from "@shared/useCaseRuns.providers";
import { FakeClock } from "@test/util/fakeClock";
import { typedGet, TypedGet } from "@test/util/typedGet";
import { UseCaseChecks } from "@test/util/useCaseChecks";

// A port bound to its fake, which get(FakeUserRepository) also returns,
// typed, for specs that inspect it
const fakeRepository = <Port>(
  port: abstract new (...args: never) => Port,
  fake: Class<Port>,
): Provider[] => [fake, { provide: port, useExisting: fake }];

// The providers every handler module has: the app's use case runs (its
// logger, silent at the specs' level, LOG_LEVEL; the metrics, the UUIDs,
// the events and the runs' hooks), then the fakes
const defaultProviders: readonly Provider[] = [
  ...useCaseRunProviders,
  // Specs read what was audited with get(FakeAuditLog)
  ...fakeRepository(AuditLog, FakeAuditLog),
  ...fakeRepository(Clock, FakeClock),
  { provide: PasswordHasher, useClass: BcryptPasswordHasher },
  // The app's, signing and verifying with the specs' secrets
  factory(JwtService, [], () => new JwtService(jwtOptions())),
  ...fakeRepository(UserRepository, FakeUserRepository),
  ...fakeRepository(RefreshSessionRepository, FakeRefreshSessionRepository),
  ...fakeRepository(TokenRevocationRepository, FakeTokenRevocationRepository),
  ...fakeRepository(FileStorage, FakeFileStorage),
  // Lending example
  ...fakeRepository(BookInfoRepository, FakeBookInfoRepository),
  ...fakeRepository(BookRentalRepository, FakeBookRentalRepository),
];

/**
 * A container for command and query handlers: every repository bound to
 * its in-memory fake, the app's logger (silent in the specs), real UUIDs
 * and the domain event publisher, bcrypt for passwords, files kept in
 * memory (FakeFileStorage), the audit in memory (FakeAuditLog) and a
 * FakeClock (2026-10-21, 12:00 UTC). Pass the handlers under test; a
 * provider given here replaces the default for its token, as the last
 * binding wins. Get providers with the typed `get(UserRepository)`.
 */
export const createHandlerModule = (
  providers: readonly Provider[],
): { module: Container; get: TypedGet } => {
  const module = new Container(defaultProviders, {
    prepare: useCasePreparations,
  })
    .provide(...providers)
    // The specs' checks of every run
    .override(UseCaseObserver, new UseCaseChecks());
  return { module, get: typedGet(module) };
};

export interface HandlerModuleOptions {
  providers: Provider[];
  /** Runs module.init(), the providers' lifecycle. */
  init?: boolean;
  /** Subscribers to the domain events and the commands' announcements, as
   * the app's modules' (`defineModule`'s `subscriptions`). */
  subscriptions?: readonly Subscription[];
}

/**
 * Rebuilds the handler module before each test and returns the providers
 * the spec uses, typed from `select`, so each is named once:
 *
 *   const ctx = useHandlerModule({ providers: [DeleteUser] }, (get) => ({
 *     handler: get(DeleteUser),
 *   }));
 *
 * Call it in the describe, before hooks that read ctx.
 */
export const useHandlerModule = <Context extends object>(
  options: HandlerModuleOptions,
  select: (get: TypedGet) => Context,
): Context => {
  // Filled in by beforeEach, before any test or later hook reads it
  const context: Context = FPF.unsafeCoerce({});
  beforeEach(async () => {
    const { module, get } = createHandlerModule(options.providers);
    if (options.init) await module.init();
    subscribeAll(get(DomainEventPublisher), get, options.subscriptions ?? []);
    Object.assign(context, select(get));
  });
  return context;
};

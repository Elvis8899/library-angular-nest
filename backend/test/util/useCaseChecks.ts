import { UseCaseObserver, UseCaseRun } from "@elvis8899/kit-server";
import { routeErrorCheck } from "@test/util/routeErrors";
import { screenChangeCheck } from "@test/util/screenChanges";

/** The specs' UseCaseObserver: each run's checks, which fail the test
 * after it ends (their setup files). */
export class UseCaseChecks extends UseCaseObserver {
  ran(run: UseCaseRun): void {
    screenChangeCheck(run);
    routeErrorCheck(run);
  }
}

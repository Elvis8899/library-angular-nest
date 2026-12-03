// fp-ts's CommonJS build, by its files: fp-ts 2 has no exports map, so an
// ES module (Node's, not a bundler's) can't import "fp-ts/Option"
import * as Apply from "fp-ts/lib/Apply.js";
import * as Eq from "fp-ts/lib/Eq.js";
import * as FPF from "fp-ts/lib/function.js";
import * as M from "fp-ts/lib/Monoid.js";
import * as Ord from "fp-ts/lib/Ord.js";
import * as Predicate from "fp-ts/lib/Predicate.js";
import * as Refinement from "fp-ts/lib/Refinement.js";

//
import * as A from "fp-ts/lib/Array.js";
import * as B from "fp-ts/lib/boolean.js";
import * as D from "fp-ts/lib/Date.js";
import * as E from "fp-ts/lib/Either.js";
import * as ID from "fp-ts/lib/Identity.js";
import * as IO from "fp-ts/lib/IO.js";
import * as IOE from "fp-ts/lib/IOEither.js";
import * as NEA from "fp-ts/lib/NonEmptyArray.js";
import * as O from "fp-ts/lib/Option.js";
import * as R from "fp-ts/lib/Reader.js";
import * as RE from "fp-ts/lib/ReaderEither.js";
import * as RTE from "fp-ts/lib/ReaderTaskEither.js";
import * as Rec from "fp-ts/lib/Record.js";
import * as S from "fp-ts/lib/string.js";
import * as T from "fp-ts/lib/Task.js";
import * as TE from "fp-ts/lib/TaskEither.js";

export {
  A,
  Apply,
  B,
  D,
  E,
  Eq,
  FPF,
  ID,
  IO,
  IOE,
  M,
  NEA,
  O,
  Ord,
  Predicate,
  R,
  RE,
  RTE,
  Rec,
  Refinement,
  S,
  T,
  TE,
};

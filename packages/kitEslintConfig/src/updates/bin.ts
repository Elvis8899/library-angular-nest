#!/usr/bin/env bun
import { remind } from "./reminder.js";
import { printUpdates } from "./updates.js";

const surroundings = {
  root: process.cwd(),
  fetch,
  print: (line: string) => {
    console.log(line);
  },
};

const [option, ...rest] = process.argv.slice(2);

if (option === undefined) {
  process.exit(await printUpdates(surroundings));
} else if (option === "--reminder" && rest.length === 0) {
  await remind({ ...surroundings, now: () => new Date(), timeout: 8000 });
  // Without waiting for a request that outlived the timeout
  process.exit(0);
} else {
  console.log(
    "usage: kit-updates [--reminder]   (README of @elvis8899/kit-eslint-config, Updates)",
  );
  process.exit(option === "--help" ? 0 : 1);
}

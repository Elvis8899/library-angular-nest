/** eslint-disable no-console: a comment about it, not a directive */
export const noReason = (value: string): void => {
  // eslint-disable-next-line no-console
  console.log(value);
  console.log(value); // eslint-disable-line no-console
  // eslint-disable-next-line no-console -- it shows what was read
  console.log(value);
};

/* eslint-disable no-console */
console.log("a");
/* eslint-enable no-console */

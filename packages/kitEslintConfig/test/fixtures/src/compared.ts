// An answer of an older API may lack it, in spite of its type
export const undone = (done: boolean): boolean => done === false;

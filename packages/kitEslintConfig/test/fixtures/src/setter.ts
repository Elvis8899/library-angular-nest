export class Box {
  #size = 0;

  get size(): number {
    return this.#size;
  }

  set size(value: number) {
    this.#size = value;
  }
}

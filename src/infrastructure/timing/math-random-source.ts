import type { RandomSource } from '../../application/interfaces/random-source.interface.js';

export class MathRandomSource implements RandomSource {
  next(): number {
    return Math.random();
  }
}

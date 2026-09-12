import { describe, expect, it } from 'vitest';
import { Pigeons } from './pigeons';

const DT = 1 / 30;

function run(pigeons: Pigeons, seconds: number, x: number, z: number) {
  for (let t = 0; t < seconds; t += DT) pigeons.update(DT, x, z);
}

describe('palomas', () => {
  it('con el jugador lejos se quedan picoteando', () => {
    const pigeons = new Pigeons([{ x: 0, z: 0, radius: 2, count: 6 }]);
    run(pigeons, 10, 40, 40);
    expect(pigeons.birds.every((b) => b.state === 'suelo' && b.y === 0)).toBe(true);
  });

  it('si el jugador se acerca sale volando toda la bandada, lejos de él', () => {
    const pigeons = new Pigeons([{ x: 0, z: 0, radius: 2, count: 6 }]);
    run(pigeons, 0.5, 4.5, 0);
    for (const bird of pigeons.birds) {
      expect(bird.state).toBe('huyendo');
      expect(bird.dirX).toBeLessThan(0);
      expect(bird.y).toBeGreaterThan(0);
    }
    run(pigeons, 5, 4.5, 0);
    expect(pigeons.birds.every((b) => b.state === 'lejos')).toBe(true);
  });

  it('cuando el jugador se va vuelven a su lugar', () => {
    const pigeons = new Pigeons([{ x: 0, z: 0, radius: 2, count: 6 }]);
    run(pigeons, 4, 1, 1);
    run(pigeons, 15, 40, 0);
    for (const bird of pigeons.birds) {
      expect(bird.state).toBe('suelo');
      expect(bird.x).toBeCloseTo(bird.homeX);
      expect(bird.z).toBeCloseTo(bird.homeZ);
      expect(bird.y).toBe(0);
    }
  });

  it('una bandada no se asusta por lo que pasa con otra', () => {
    const pigeons = new Pigeons([
      { x: 0, z: 0, radius: 2, count: 3 },
      { x: 50, z: 0, radius: 2, count: 3 },
    ]);
    run(pigeons, 1, 0, 1);
    expect(pigeons.birds.filter((b) => b.flock === 1).every((b) => b.state === 'suelo')).toBe(true);
  });
});

import { expect, it } from 'vitest';
import { along, partly } from '../public/js/nova/stage.js';

const p = (time, price) => ({ time, price });
it('follows a line of points', () => {
  expect(along([p(0, 0), p(10, 10), p(20, 0)], 0.75)).toEqual([p(0, 0), p(10, 10), p(15, 5)]);
  expect(along([p(0, 0), p(10, 10)], 1)).toEqual([p(0, 0), p(10, 10)]);
});
it('draws each kind of mark up to the pointer, and leaves the saved drawing alone', () => {
  const ray = Object.freeze({ id: 'a', type: 'hray', p1: p(0, 5), p2: p(10, 5), label: 'Support' }), half = partly(ray, 0.5);
  expect(half.tip).toEqual(p(5, 5)); expect(half.show).toMatchObject({ type: 'trend', p2: p(5, 5), label: '' });
  const plan = partly({ id: 'b', type: 'long', p1: p(0, 100), p2: p(10, 120), p3: p(0, 90) }, 0.5).show;
  expect([plan.p2.price, plan.p3.price]).toEqual([110, 95]);
  const range = { id: 'c', type: 'polyline', color: '#888', p1: p(0, 1), p2: p(1, 2), p10: p(3, 0), p3: p(2, 2) };
  expect(partly(range, 1).tip).toEqual(p(0, 1)); expect(partly(range, 1).show.pts).toEqual([[0, 1], [1, 2], [2, 2], [3, 0], [0, 1]]);
  expect(partly({ id: 'd', type: 'arrowUp', p1: p(4, 4), p2: p(4, 5) }, 0.9)).toEqual({ show: null, tip: p(4, 4) });
});

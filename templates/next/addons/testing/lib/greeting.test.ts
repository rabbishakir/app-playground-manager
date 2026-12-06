import { expect, test } from 'vitest';
import { greeting } from './greeting';

test('greeting', () => {
  expect(greeting('world')).toBe('Hello, world!');
});

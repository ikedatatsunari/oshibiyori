import { test } from 'node:test';
import assert from 'node:assert/strict';

import { nameInitial, noPhotoSrc } from '../src/lib/oshi-photo.ts';

test('noPhotoSrc: only an oshi without a photo (not 龍青) gets the color stand-in', () => {
  assert.equal(noPhotoSrc({ id: 'a', colors: ['#FF6FA5'] }), 'oshi-color:#FF6FA5');
  assert.equal(noPhotoSrc({ id: 'a', colors: ['#FF6FA5'], photoUri: 'file:///p.jpg' }), undefined);
  assert.equal(noPhotoSrc({ id: 'ryusei', colors: ['#1E9BFF'] }), undefined);
  assert.equal(noPhotoSrc(undefined), undefined);
});

test('nameInitial: first character, emoji counted as one, ♡ for an empty name', () => {
  assert.equal(nameInitial('星宮ひかり'), '星');
  assert.equal(nameInitial(' Alice'), 'A');
  assert.equal(nameInitial('🌟みんな'), '🌟');
  assert.equal(nameInitial('  '), '♡');
});

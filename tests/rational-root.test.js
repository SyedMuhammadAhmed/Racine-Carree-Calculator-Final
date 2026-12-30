import test from 'node:test';
import assert from 'node:assert/strict';
import { exactRationalRoot, formatRationalRoot } from '../src/lib/rootMath.js';

test('classifies exact rational roots from original input', () => {
    for (const [input, expected] of [['9/16', '0.75'], ['2.25', '1.5'], ['2,25', '1.5'], ['144', '12'], ['0', '0'], ['1/9', '1/3'], ['4e-2', '0.2']]) {
        const root = exactRationalRoot(input, 2);
        assert.ok(root, input);
        assert.equal(formatRationalRoot(root), expected, input);
    }
    assert.equal(formatRationalRoot(exactRationalRoot('2,25', 2), 'fr'), '1,5');
    assert.equal(exactRationalRoot('2/3', 2), null);
    assert.equal(exactRationalRoot('1.0000000000000001', 2), null);
    assert.equal(exactRationalRoot('1/0', 2), null);
    assert.equal(formatRationalRoot(exactRationalRoot('-16', 2, true)), '4');
    assert.equal(formatRationalRoot(exactRationalRoot('-27/8', 3)), '−1.5');
});

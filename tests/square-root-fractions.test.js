import test from 'node:test';
import assert from 'node:assert/strict';
import { squareRootFraction } from '../src/lib/rootMath.js';

test('simplifies all required square-root fractions exactly', () => {
    const cases = [
        ['2/3', '√6/3'], ['1/2', '√2/2'], ['8/9', '2√2/3'],
        ['3/8', '√6/4'], ['12/5', '2√15/5'], ['18/4', '3√2/2'],
        ['9/16', '3/4'], ['50/2', '5'], ['0/5', '0'],
        ['-4/9', '2i/3'], ['-2/3', 'i√6/3'],
        ['4/-9', '2i/3'], ['-4/-9', '2/3'],
    ];
    for (const [input, expected] of cases) {
        const result = squareRootFraction(input);
        assert.equal(result.exact, expected, input);
        // Squaring the magnitude must reproduce the reduced fraction.
        assert.equal(result.k ** 2n * result.m * result.b,
            result.a * result.denominator ** 2n, input);
    }
    assert.throws(() => squareRootFraction('1/0'), /zeroDenominator/);
    assert.equal(squareRootFraction('2.25'), null);
    assert.equal(squareRootFraction('2.5/3'), null);
});

test('reduces before applying the factoring limit and never guesses a radical', () => {
    assert.equal(squareRootFraction('2000000000000/1000000000000').exact, '√2');
    const large = squareRootFraction('1000000000001/2');
    assert.equal(large.exact, null);
    assert.ok(Number.isFinite(large.decimal));
    assert.ok(squareRootFraction('1/' + '1' + '0'.repeat(400)).decimal > 0);
});

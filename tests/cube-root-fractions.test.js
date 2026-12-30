import test from 'node:test';
import assert from 'node:assert/strict';
import { cubeRootFraction } from '../src/lib/rootMath.js';

test('simplifies the required cube-root fractions exactly', () => {
    const cases = [
        ['2/3', '∛18/3'],
        ['1/2', '∛4/2'],
        ['1/4', '∛2/2'],
        ['3/8', '∛3/2'],
        ['2/9', '∛6/3'],
        ['16/27', '2∛2/3'],
        ['8/27', '2/3'],
        ['-2/3', '−∛18/3'],
        ['0/5', '0'],
    ];
    for (const [input, exact] of cases) {
        const result = cubeRootFraction(input);
        assert.equal(result.exact, exact, input);
        if (result.numerator !== 0n) {
            assert.equal(result.outside ** 3n * result.inside, result.numerator * result.denominator ** 2n, input);
            assert.equal(result.coefficient ** 3n * result.inside * result.denominator,
                result.numerator * result.reducedDenominator ** 3n, input);
        }
    }
    assert.throws(() => cubeRootFraction('1/0'), /zeroDenominator/);
    assert.equal(cubeRootFraction('2.25'), null);
});

test('falls back to a decimal when the reduced fraction radicand exceeds the exact factoring limit', () => {
    const result = cubeRootFraction('1/1000001');
    assert.equal(result.exact, null);
    assert.ok(Math.abs(result.decimal - Math.cbrt(1 / 1000001)) < 1e-15);
});

test('reduces the fraction before building the cube radicand and handles denominator signs', () => {
    assert.equal(cubeRootFraction('4/6').exact, '∛18/3');
    assert.equal(cubeRootFraction('2/-3').exact, '−∛18/3');
    assert.equal(cubeRootFraction('-4/-6').exact, '∛18/3');
});

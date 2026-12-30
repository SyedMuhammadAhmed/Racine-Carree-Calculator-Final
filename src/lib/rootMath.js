// Numeric input is deliberately bounded: integer claims must be reproducible.
export const MAX_INPUT = Number.MAX_SAFE_INTEGER;
export const FACTOR_LIMIT = 1e12;

// Integer fractions are reduced before applying the factoring limit.
// All symbolic arithmetic uses integers, including the sign and cancellation.
export function squareRootFraction(raw) {
    const match = String(raw).trim().replaceAll('−', '-').match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);
    if (!match) return null;
    if (match[1].length > 513 || match[2].length > 513) throw new Error('range');
    let a = BigInt(match[1]), b = BigInt(match[2]);
    if (b === 0n) throw new Error('zeroDenominator');
    const imaginary = (a < 0n) !== (b < 0n) && a !== 0n;
    a = a < 0n ? -a : a;
    b = b < 0n ? -b : b;
    const gcd = (x, y) => y === 0n ? x : gcd(y, x % y);
    const common = gcd(a, b);
    a /= common; b /= common;
    // Compute the decimal root without overflowing on large integer tokens.
    const magnitude = n => {
        const digits = String(n);
        return [Number(digits.slice(0, 16)) / 10 ** (Math.min(digits.length, 16) - 1), digits.length - 1];
    };
    let decimal = 0;
    if (a !== 0n) {
        const [am, ae] = magnitude(a), [bm, be] = magnitude(b);
        const exponent = ae - be;
        decimal = Math.sqrt(am / bm * (exponent % 2 ? 10 ** (exponent % 2) : 1))
            * 10 ** Math.trunc(exponent / 2);
        if (!Number.isFinite(decimal) || decimal === 0) throw new Error('range');
    }
    const base = { a, b, imaginary, decimal };
    if (a * b > BigInt(FACTOR_LIMIT)) return { ...base, exact: null };
    if (a === 0n) return { ...base, exact: '0', k: 0n, m: 1n, denominator: 1n, outside: 0n };
    const factors = factorInteger(Number(a * b));
    let k = 1n, m = 1n;
    for (let i = 0; i < factors.length;) {
        const p = factors[i];
        let count = 0;
        while (factors[i] === p) { count++; i++; }
        k *= BigInt(p) ** BigInt(Math.floor(count / 2));
        if (count % 2) m *= BigInt(p);
    }
    const outside = k;
    const cancel = gcd(k, b);
    k /= cancel;
    const denominator = b / cancel;
    const coefficient = k === 1n && (imaginary || m !== 1n) ? '' : String(k);
    const exact = coefficient + (imaginary ? 'i' : '') + (m === 1n ? '' : `√${m}`)
        + (denominator === 1n ? '' : `/${denominator}`);
    return { ...base, exact, k, m, denominator, outside };
}

// For a reduced fraction a/b, rewrite the cube root as ∛(a × b²) / b.
// Keep the sign outside the radical and only factor bounded integer products.
export function cubeRootFraction(raw) {
    const match = String(raw).trim().replaceAll('−', '-').match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);
    if (!match) return null;
    if (match[1].length > 513 || match[2].length > 513) throw new Error('range');
    let numerator = BigInt(match[1]), denominator = BigInt(match[2]);
    if (denominator === 0n) throw new Error('zeroDenominator');
    const negative = (numerator < 0n) !== (denominator < 0n) && numerator !== 0n;
    numerator = numerator < 0n ? -numerator : numerator;
    denominator = denominator < 0n ? -denominator : denominator;
    const unreducedNumerator = numerator, unreducedDenominator = denominator;
    const gcd = (a, b) => b === 0n ? a : gcd(b, a % b);
    const common = gcd(numerator, denominator);
    numerator /= common;
    denominator /= common;
    const wasReduced = numerator !== unreducedNumerator || denominator !== unreducedDenominator;

    const magnitude = n => {
        const digits = String(n);
        return [Number(digits.slice(0, 16)) / 10 ** (Math.min(digits.length, 16) - 1), digits.length - 1];
    };
    let decimal = 0;
    if (numerator !== 0n) {
        const [nm, ne] = magnitude(numerator), [dm, de] = magnitude(denominator);
        decimal = Math.cbrt(nm / dm) * 10 ** ((ne - de) / 3);
        if (!Number.isFinite(decimal) || decimal === 0) throw new Error('range');
    }
    if (negative) decimal = -decimal;
    const base = { numerator, denominator, negative, decimal, wasReduced };
    if (numerator === 0n) {
        return { ...base, exact: '0', radicand: 0n, outside: 0n, inside: 1n, coefficient: 0n, reducedDenominator: 1n };
    }

    const radicand = numerator * denominator * denominator;
    if (radicand > BigInt(FACTOR_LIMIT)) return { ...base, exact: null, radicand, outside: null, inside: null, coefficient: null, reducedDenominator: null };
    const factors = factorInteger(Number(radicand));
    let outside = 1n, inside = 1n;
    for (let i = 0; i < factors.length;) {
        const prime = factors[i];
        let count = 0;
        while (factors[i] === prime) { count++; i++; }
        outside *= BigInt(prime) ** BigInt(Math.floor(count / 3));
        inside *= BigInt(prime) ** BigInt(count % 3);
    }
    const cancel = gcd(outside, denominator);
    const coefficient = outside / cancel;
    const reducedDenominator = denominator / cancel;
    const sign = negative ? '−' : '';
    const radical = inside === 1n ? '' : `∛${inside}`;
    const exactNumerator = `${sign}${coefficient === 1n && radical ? '' : coefficient}${radical}`;
    const exact = exactNumerator + (reducedDenominator === 1n ? '' : `/${reducedDenominator}`);
    return { ...base, exact, radicand, outside, inside, coefficient, reducedDenominator };
}

export function parseNumericInput(raw) {
    const text = String(raw).trim().replaceAll('−', '-');
    const parts = text.split('/');
    if (!text || parts.length > 2) throw new Error('input');
    const decimal = /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i;
    const numbers = parts.map(part => {
        const token = part.trim();
        if (!decimal.test(token)) throw new Error('input');
        const normalized = token.replace(',', '.');
        const value = Number(normalized);
        if (!Number.isFinite(value) || Math.abs(value) > MAX_INPUT) throw new Error('range');
        if (value === 0 && /[1-9]/.test(normalized.split(/e/i)[0])) throw new Error('range');
        return value;
    });
    if (numbers.length === 2 && numbers[1] === 0) throw new Error('zeroDenominator');
    const value = numbers.length === 2 ? numbers[0] / numbers[1] : numbers[0];
    if (!Number.isFinite(value) || Math.abs(value) > MAX_INPUT || (value === 0 && numbers[0] !== 0)) throw new Error('range');
    return Object.is(value, -0) ? 0 : value;
}

export function exactIntegerRoot(value, degree) {
    if (!Number.isSafeInteger(value) || !Number.isInteger(degree) || degree < 1 || degree > 10000) return null;
    if (value < 0 && degree % 2 === 0) return null;
    if (degree === 1 || Math.abs(value) <= 1) return value;
    // 2^53 exceeds the accepted integer domain, so no larger degree can fit.
    if (degree > 52) return null;
    const magnitude = Math.abs(value);
    const estimate = Math.round(magnitude ** (1 / degree));
    for (const candidate of [estimate - 1, estimate, estimate + 1]) {
        if (candidate >= 0 && BigInt(candidate) ** BigInt(degree) === BigInt(magnitude)) {
            return value < 0 ? -candidate : candidate;
        }
    }
    return null;
}

// Work from the original decimal strings so floating-point rounding cannot
// turn an irrational root into an apparently exact one.
export function exactRationalRoot(raw, degree, absolute = false) {
    if (!Number.isInteger(degree) || degree < 1 || degree > 10000) return null;
    const gcd = (a, b) => b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b);
    const parse = token => {
        const match = token.trim().replaceAll('−', '-').replace(',', '.')
            .match(/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:e([+-]?\d+))?$/i);
        if (!match) return null;
        const fraction = match[3] || match[4] || '';
        const digits = (match[2] || '0') + fraction;
        const exponent = Number(match[5] || 0) - fraction.length;
        if (digits.length > 512 || !Number.isInteger(exponent) || Math.abs(exponent) > 512) return null;
        let numerator = BigInt(digits) * (match[1] === '-' ? -1n : 1n);
        let denominator = 1n;
        if (exponent >= 0) numerator *= 10n ** BigInt(exponent);
        else denominator = 10n ** BigInt(-exponent);
        return [numerator, denominator];
    };
    const parts = String(raw).split('/');
    if (parts.length > 2) return null;
    const a = parse(parts[0]), b = parts.length === 2 ? parse(parts[1]) : [1n, 1n];
    if (!a || !b || b[0] === 0n) return null;
    let numerator = a[0] * b[1], denominator = a[1] * b[0];
    if (denominator < 0n) { numerator = -numerator; denominator = -denominator; }
    if (absolute && numerator < 0n) numerator = -numerator;
    if (numerator < 0n && degree % 2 === 0) return null;
    const common = gcd(numerator, denominator);
    numerator /= common; denominator /= common;
    const integerRoot = n => {
        if (n < 0n) { const r = integerRoot(-n); return r === null ? null : -r; }
        if (n <= 1n || degree === 1) return n;
        const bits = n.toString(2).length;
        if (degree >= bits) return null;
        let low = 1n, high = 1n << BigInt(Math.ceil(bits / degree));
        while (low <= high) {
            const mid = (low + high) >> 1n;
            const power = mid ** BigInt(degree);
            if (power === n) return mid;
            if (power < n) low = mid + 1n;
            else high = mid - 1n;
        }
        return null;
    };
    const n = integerRoot(numerator), d = integerRoot(denominator);
    return n === null || d === null ? null : { numerator: n, denominator: d };
}

export function formatRationalRoot({ numerator, denominator }, locale = 'en') {
    if (denominator === 1n) return String(numerator);
    let rest = denominator, twos = 0, fives = 0;
    while (rest % 2n === 0n) { rest /= 2n; twos++; }
    while (rest % 5n === 0n) { rest /= 5n; fives++; }
    const places = Math.max(twos, fives);
    if (rest !== 1n || places > 24) return `${numerator}/${denominator}`;
    const negative = numerator < 0n;
    const scaled = (negative ? -numerator : numerator) * (10n ** BigInt(places)) / denominator;
    const digits = String(scaled).padStart(places + 1, '0');
    const separator = new Intl.NumberFormat(locale).formatToParts(1.1).find(p => p.type === 'decimal')?.value || '.';
    return `${negative ? '−' : ''}${digits.slice(0, -places)}${separator}${digits.slice(-places)}`;
}

export function realRoot(value, degree) {
    if (!Number.isFinite(value) || !Number.isInteger(degree) || degree < 1 || degree > 10000) throw new Error('degree');
    if (value < 0 && degree % 2 === 0) throw new Error('realDomain');
    const exact = exactIntegerRoot(value, degree);
    if (exact !== null) return exact;
    if (degree === 1) return value;
    if (degree === 2) return Math.sqrt(value);
    if (degree === 3) return Math.cbrt(value);
    return Math.sign(value) * Math.abs(value) ** (1 / degree);
}

export function factorInteger(value) {
    if (!Number.isSafeInteger(value) || Math.abs(value) > FACTOR_LIMIT) return null;
    let n = Math.abs(value);
    const factors = [];
    for (let divisor = 2; divisor * divisor <= n; divisor += divisor === 2 ? 1 : 2) {
        while (n % divisor === 0) { factors.push(divisor); n /= divisor; }
    }
    if (n > 1) factors.push(n);
    return factors;
}

export function simplifyRoot(value, degree, symbol) {
    if (!Number.isInteger(degree) || degree < 1 || degree > 10000 || (value < 0 && degree % 2 === 0)) return null;
    const factors = factorInteger(value);
    if (!factors || !factors.length) return null;
    const counts = new Map();
    for (const factor of factors) counts.set(factor, (counts.get(factor) || 0) + 1);
    let outside = 1, inside = 1;
    for (const [factor, count] of counts) {
        outside *= factor ** Math.floor(count / degree);
        inside *= factor ** (count % degree);
    }
    if (outside === 1 || inside === 1) return null;
    return `${value < 0 ? '−' : ''}${outside}${symbol}${inside}`;
}

const superscriptDigits = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];

export function formatRootSymbol(degree) {
    if (!Number.isInteger(degree) || degree < 1 || degree > 10000) return null;
    if (degree === 2) return '√';
    if (degree === 3) return '∛';
    return `${String(degree).split('').map(digit => superscriptDigits[Number(digit)]).join('')}√`;
}

// Return the nth-root simplification as separate semantic pieces so the UI can
// keep the coefficient, raised index, and radicand distinct. The sign remains
// outside the radical for odd roots of negative integers.
export function simplifyNthRoot(value, degree) {
    if (!Number.isSafeInteger(value) || !Number.isInteger(degree) || degree < 1 || degree > 10000) return null;
    if (value < 0 && degree % 2 === 0) return null;
    const factors = factorInteger(Math.abs(value));
    if (!factors?.length) return null;
    const counts = new Map();
    for (const factor of factors) counts.set(factor, (counts.get(factor) || 0) + 1);
    let coefficient = 1, radicand = 1;
    for (const [factor, count] of counts) {
        coefficient *= factor ** Math.floor(count / degree);
        radicand *= factor ** (count % degree);
    }
    if (radicand === 1) return null;
    const sign = value < 0 ? '-' : '';
    const rootSymbol = formatRootSymbol(degree);
    const text = `${sign}${coefficient > 1 ? `${coefficient}·` : ''}${rootSymbol}${radicand}`;
    return { sign, coefficient, degree, radicand, text };
}

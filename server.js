const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();

// Middleware (must be before routes)
app.use(cors());
app.use(express.json());

// Serve the website (index.html, script.js, style.css)
app.use(express.static(path.join(__dirname)));
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/test", (req, res) => {
    res.send("Backend working");
});

function cloneMatrix(A) {
    return A.map(row => row.slice());
}

function bigintAbs(a) {
    return a < 0n ? -a : a;
}

function bigintGcd(a, b) {
    a = bigintAbs(a);
    b = bigintAbs(b);
    while (b !== 0n) {
        const t = a % b;
        a = b;
        b = t;
    }
    return a;
}

class Fraction {
    /** @param {bigint} n @param {bigint} d */
    constructor(n, d) {
        if (d === 0n) throw new Error("Division by zero");
        if (d < 0n) {
            n = -n;
            d = -d;
        }
        if (n === 0n) {
            this.n = 0n;
            this.d = 1n;
            return;
        }
        const g = bigintGcd(n, d);
        this.n = n / g;
        this.d = d / g;
    }

    static zero() {
        return new Fraction(0n, 1n);
    }

    isZero() {
        return this.n === 0n;
    }

    add(other) {
        return new Fraction(this.n * other.d + other.n * this.d, this.d * other.d);
    }

    sub(other) {
        return new Fraction(this.n * other.d - other.n * this.d, this.d * other.d);
    }

    mul(other) {
        return new Fraction(this.n * other.n, this.d * other.d);
    }

    div(other) {
        if (other.n === 0n) throw new Error("Division by zero");
        return new Fraction(this.n * other.d, this.d * other.n);
    }

    toString() {
        if (this.d === 1n) return this.n.toString();
        return `${this.n.toString()}/${this.d.toString()}`;
    }
}

function parseToFraction(value) {
    if (value === null || value === undefined) return Fraction.zero();
    const s = String(value).trim();
    if (s === "") return Fraction.zero();

    // fraction like "-3/4"
    const fracMatch = s.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);
    if (fracMatch) {
        return new Fraction(BigInt(fracMatch[1]), BigInt(fracMatch[2]));
    }

    // integer or decimal like "-12.34"
    const decMatch = s.match(/^([+-]?\d+)(?:\.(\d+))?$/);
    if (!decMatch) throw new Error("Invalid number");

    const intStr = decMatch[1];
    const digits = decMatch[2] || "";
    if (digits.length === 0) return new Fraction(BigInt(intStr), 1n);

    const sign = intStr.startsWith("-") ? -1n : 1n;
    const absInt = bigintAbs(BigInt(intStr));
    const pow10 = 10n ** BigInt(digits.length);
    const num = sign * (absInt * pow10 + BigInt(digits));
    return new Fraction(num, pow10);
}

function cloneFracMatrixToStrings(A) {
    return A.map(row => row.map(x => x.toString()));
}

function formatFactorForOp(k) {
    // For "R2 → R2 - kR1": if k is negative, show + (|k|)R1
    if (k.isZero()) return { opSign: "-", mag: k, isAdd: false };
    if (k.n < 0n) return { opSign: "+", mag: new Fraction(-k.n, k.d), isAdd: true };
    return { opSign: "-", mag: k, isAdd: false };
}

function rankGaussianREFExactWithSteps(inputMatrix) {
    const m = inputMatrix.length;
    const n = m > 0 ? inputMatrix[0].length : 0;

    /** @type {Fraction[][]} */
    const A = inputMatrix.map(row => row.map(parseToFraction));

    /** @type {{ operation: string, matrix: string[][] }[]} */
    const steps = [];
    steps.push({ operation: "Initial matrix", matrix: cloneFracMatrixToStrings(A) });

    let pivotRow = 0;
    for (let col = 0; col < n && pivotRow < m; col++) {
        // Find a non-zero pivot in this column
        let pr = -1;
        for (let r = pivotRow; r < m; r++) {
            if (!A[r][col].isZero()) {
                pr = r;
                break;
            }
        }
        if (pr === -1) continue;

        // Swap rows only if pivot is 0 at current pivotRow
        if (pr !== pivotRow) {
            const tmp = A[pivotRow];
            A[pivotRow] = A[pr];
            A[pr] = tmp;
            steps.push({
                operation: `R${pivotRow + 1} ↔ R${pr + 1}`,
                matrix: cloneFracMatrixToStrings(A),
            });
        }

        const pv = A[pivotRow][col];

        // Eliminate below pivot
        for (let r = pivotRow + 1; r < m; r++) {
            if (A[r][col].isZero()) continue;
            const k = A[r][col].div(pv); // exact multiple

            // Rr = Rr - k*Rpivot
            for (let c = col; c < n; c++) {
                A[r][c] = A[r][c].sub(k.mul(A[pivotRow][c]));
            }

            const { opSign, mag } = formatFactorForOp(k);
            const magStr = mag.toString();
            const op = `R${r + 1} → R${r + 1} ${opSign} ${magStr}R${pivotRow + 1}`;
            steps.push({ operation: op, matrix: cloneFracMatrixToStrings(A) });
        }

        pivotRow++;
    }

    // Rank = number of non-zero rows in REF
    let rank = 0;
    for (let r = 0; r < m; r++) {
        let nonZero = false;
        for (let c = 0; c < n; c++) {
            if (!A[r][c].isZero()) {
                nonZero = true;
                break;
            }
        }
        if (nonZero) rank++;
    }

    const finalREF = cloneFracMatrixToStrings(A);
    steps.push({ operation: "Final Row Echelon Form (REF)", matrix: finalREF });
    steps.push({ operation: `Count non-zero rows = ${rank}. Therefore, rank(A) = ${rank}.`, matrix: finalREF });

    return { steps, finalREF, rank };
}

// Main API route
app.post("/api/calculate-rank", (req, res) => {
    console.log("Request body:", req.body);

    const matrix = req.body.matrix;

    if (!matrix) {
        return res.status(400).json({ error: "No matrix provided" });
    }

    try {
        const result = rankGaussianREFExactWithSteps(matrix);
        res.json(result);
    } catch (e) {
        res.status(400).json({ error: "Invalid matrix input" });
    }
});

// Start server (use PORT for deployment platforms)
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const server = app.listen(PORT, () => {
    const host = PORT === 3000 ? "http://localhost:3000" : `http://localhost:${PORT}`;
    console.log(`Server running on ${host}`);
});

server.on("error", (err) => {
    console.error("Server error:", err);
});

// Keep the process alive in environments that auto-exit.
process.stdin.resume();
const matrixContainer = document.getElementById("matrixContainer");
const resultSection = document.getElementById("resultSection");
const finalRankValue = document.getElementById("finalRankValue");
const stepsContainer = document.getElementById("stepsContainer");

const rowCountEl = document.getElementById("rowCount");
const colCountEl = document.getElementById("colCount");

const addRowBtn = document.getElementById("addRowBtn");
const removeRowBtn = document.getElementById("removeRowBtn");
const addColBtn = document.getElementById("addColBtn");
const removeColBtn = document.getElementById("removeColBtn");
const randomMatrixBtn = document.getElementById("randomMatrixBtn");
const clearMatrixBtn = document.getElementById("clearMatrixBtn");
const findRankBtn = document.getElementById("findRankBtn");
const toggleStepsBtn = document.getElementById("toggleStepsBtn");

const themeToggle = document.getElementById("themeToggle");
const moonIcon = document.getElementById("moonIcon");
const sunIcon = document.getElementById("sunIcon");

let rows = 3;
let cols = 3;
let stepsExpanded = true;

function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
}

function getCellInput(r, c) {
    return matrixContainer.querySelector(`.matrix-input[data-r="${r}"][data-c="${c}"]`);
}

function moveFocusFrom(r, c, dr, dc) {
    let nr = r + dr;
    let nc = c + dc;

    // Wrap horizontally across rows
    if (dr === 0 && dc === 1 && nc >= cols) {
        nc = 0;
        nr = r + 1;
    }
    if (dr === 0 && dc === -1 && nc < 0) {
        nc = cols - 1;
        nr = r - 1;
    }

    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) return;
    const next = getCellInput(nr, nc);
    if (!next) return;
    next.focus();
    next.select?.();
}

function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const isDark = theme === "dark";
    moonIcon.style.display = isDark ? "block" : "none";
    sunIcon.style.display = isDark ? "none" : "block";
    localStorage.setItem("theme", theme);
}

function initTheme() {
    const saved = localStorage.getItem("theme");
    if (saved === "dark" || saved === "light") {
        setTheme(saved);
    } else {
        setTheme("light");
    }
}

function formatNumber(x) {
    // Backend now returns exact strings (integers/fractions). Just display them.
    if (typeof x === "string") return x;
    if (typeof x === "number" && Number.isFinite(x)) {
        const nearInt = Math.round(x);
        if (Math.abs(x - nearInt) < 1e-10) return String(nearInt);
        return String(x);
    }
    return "0";
}

function buildMatrixGrid() {
    rowCountEl.textContent = String(rows);
    colCountEl.textContent = String(cols);

    matrixContainer.innerHTML = "";
    matrixContainer.style.gridTemplateColumns = `repeat(${cols}, 60px)`;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const input = document.createElement("input");
            input.className = "matrix-input";
            input.type = "number";
            input.step = "any";
            input.inputMode = "decimal";
            input.value = "";
            input.placeholder = "";
            input.setAttribute("data-r", String(r));
            input.setAttribute("data-c", String(c));
            matrixContainer.appendChild(input);
        }
    }
}

function readMatrixFromInputs() {
    // Send strings so the backend can do exact fraction arithmetic.
    const A = Array.from({ length: rows }, () => Array.from({ length: cols }, () => "0"));
    const inputs = matrixContainer.querySelectorAll(".matrix-input");
    inputs.forEach((el) => {
        const r = Number(el.getAttribute("data-r"));
        const c = Number(el.getAttribute("data-c"));
        const raw = (el.value ?? "").trim();
        if (raw === "") {
            A[r][c] = "0";
            return;
        }
        A[r][c] = raw;
    });
    return A;
}

function fillRandom() {
    const inputs = matrixContainer.querySelectorAll(".matrix-input");
    inputs.forEach((el) => {
        const v = Math.floor(Math.random() * 11) - 5; // -5..5
        el.value = String(v);
    });
}

function clearAll() {
    const inputs = matrixContainer.querySelectorAll(".matrix-input");
    inputs.forEach((el) => {
        el.value = "";
    });
}

function renderSteps(steps) {
    stepsContainer.innerHTML = "";

    steps.forEach((step, idx) => {
        const card = document.createElement("div");
        card.className = "step-card";
        card.setAttribute("data-collapsed", stepsExpanded ? "false" : "true");

        const title = document.createElement("div");
        title.className = "step-title";
        title.textContent = `Step ${idx + 1}: ${step.operation ?? step.title ?? ""}`;
        title.style.cursor = "pointer";

        const body = document.createElement("div");
        body.className = "step-body";
        body.style.display = stepsExpanded ? "block" : "none";

        const mat = document.createElement("div");
        mat.className = "step-matrix";
        const stepRows = step.matrix.length;
        const stepCols = stepRows > 0 ? step.matrix[0].length : 0;
        mat.style.gridTemplateColumns = `repeat(${stepCols}, 50px)`;

        body.appendChild(mat);
        for (let r = 0; r < stepRows; r++) {
            for (let c = 0; c < stepCols; c++) {
                const cell = document.createElement("div");
                cell.className = "step-cell";
                cell.textContent = formatNumber(step.matrix[r][c]);
                if (step.pivot && step.pivot.r === r && step.pivot.c === c) {
                    cell.classList.add("is-pivot");
                }
                mat.appendChild(cell);
            }
        }

        title.addEventListener("click", () => {
            const collapsed = card.getAttribute("data-collapsed") === "true";
            card.setAttribute("data-collapsed", collapsed ? "false" : "true");
            body.style.display = collapsed ? "block" : "none";
        });

        card.appendChild(title);
        card.appendChild(body);
        stepsContainer.appendChild(card);
    });
}

async function calculateRank() {
    const matrix = readMatrixFromInputs();

    findRankBtn.disabled = true;
    findRankBtn.textContent = "Calculating...";

    try {
        const res = await fetch("/api/calculate-rank", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ matrix }),
        });
        const data = await res.json();

        if (!res.ok) {
            throw new Error(data?.error || "Failed to calculate rank");
        }

        finalRankValue.textContent = String(data.rank);
        renderSteps(Array.isArray(data.steps) ? data.steps : []);
        resultSection.classList.remove("hidden");
        resultSection.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
        alert(e?.message || "Something went wrong.");
    } finally {
        findRankBtn.disabled = false;
        findRankBtn.textContent = "Find Rank";
    }
}

addRowBtn.addEventListener("click", () => {
    rows = clamp(rows + 1, 1, 8);
    buildMatrixGrid();
});
removeRowBtn.addEventListener("click", () => {
    rows = clamp(rows - 1, 1, 8);
    buildMatrixGrid();
});
addColBtn.addEventListener("click", () => {
    cols = clamp(cols + 1, 1, 8);
    buildMatrixGrid();
});
removeColBtn.addEventListener("click", () => {
    cols = clamp(cols - 1, 1, 8);
    buildMatrixGrid();
});
randomMatrixBtn.addEventListener("click", fillRandom);
clearMatrixBtn.addEventListener("click", clearAll);
findRankBtn.addEventListener("click", calculateRank);

toggleStepsBtn.addEventListener("click", () => {
    stepsExpanded = !stepsExpanded;
    toggleStepsBtn.textContent = stepsExpanded ? "Collapse All" : "Expand All";
    const cards = stepsContainer.querySelectorAll(".step-card");
    cards.forEach((card) => {
        const body = card.querySelector(".step-body");
        card.setAttribute("data-collapsed", stepsExpanded ? "false" : "true");
        if (body) body.style.display = stepsExpanded ? "block" : "none";
    });
});

themeToggle.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    setTheme(current === "dark" ? "light" : "dark");
});

matrixContainer.addEventListener("keydown", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (!target.classList.contains("matrix-input")) return;

    const r = Number(target.getAttribute("data-r"));
    const c = Number(target.getAttribute("data-c"));

    // Stop arrow keys from incrementing/decrementing number inputs
    if (e.key === "ArrowRight") {
        e.preventDefault();
        moveFocusFrom(r, c, 0, 1);
    } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveFocusFrom(r, c, 0, -1);
    } else if (e.key === "ArrowDown") {
        e.preventDefault();
        moveFocusFrom(r, c, 1, 0);
    } else if (e.key === "ArrowUp") {
        e.preventDefault();
        moveFocusFrom(r, c, -1, 0);
    } else if (e.key === "Enter") {
        e.preventDefault();
        moveFocusFrom(r, c, 0, 1);
    }
});

initTheme();
toggleStepsBtn.textContent = stepsExpanded ? "Collapse All" : "Expand All";
buildMatrixGrid();
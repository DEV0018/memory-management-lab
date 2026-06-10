/*
 * SmartRAM — Smartphone Memory Analyzer
 * Simulates Android memory management with real app-based page replacement
 */

// ============================================================
// APP DEFINITIONS
// ============================================================
const APPS = {
    YT: { id: 'YT', name: 'YouTube',   icon: '▶',  color: '#ff4444', colorClass: 'app-color-youtube',   pages: 6, desc: 'Video streaming & player' },
    WA: { id: 'WA', name: 'WhatsApp',  icon: '💬', color: '#25d366', colorClass: 'app-color-whatsapp',  pages: 3, desc: 'Messaging & calls' },
    CH: { id: 'CH', name: 'Chrome',    icon: '🌐', color: '#4285f4', colorClass: 'app-color-chrome',    pages: 5, desc: 'Web browsing' },
    IG: { id: 'IG', name: 'Instagram', icon: '📸', color: '#e1306c', colorClass: 'app-color-instagram', pages: 4, desc: 'Photos & reels' },
    MA: { id: 'MA', name: 'Maps',      icon: '🗺', color: '#fbbc04', colorClass: 'app-color-maps',      pages: 4, desc: 'Navigation & GPS' },
};

// Scenarios: each item is an app page reference (app ID)
const SCENARIOS = {
    social: {
        name: 'Social Media Session',
        sequence: ['YT','WA','CH','YT','IG','WA','YT','CH','WA','IG','YT','MA','WA','YT','CH'],
        description: 'User browses YouTube, chats on WhatsApp, searches Chrome, scrolls Instagram'
    },
    navigation: {
        name: 'Navigation Trip',
        sequence: ['MA','YT','MA','CH','MA','WA','MA','IG','MA','CH','MA','WA','YT','MA','CH'],
        description: 'User navigates with Maps while occasionally switching to other apps'
    },
    heavy: {
        name: 'Heavy Multitasking',
        sequence: ['YT','CH','IG','WA','MA','YT','CH','WA','IG','MA','YT','WA','CH','MA','IG','YT','CH','WA','IG','MA'],
        description: 'Rapid app switching across all 5 apps with frequent returns'
    },
    custom: {
        name: 'Custom Sequence',
        sequence: [],
        description: 'User-defined activity sequence'
    }
};

// ============================================================
// STATE
// ============================================================
const State = {
    sim: {
        sequence: [...SCENARIOS.social.sequence],
        frameSize: 3,
        algo: 'FIFO',
        steps: [],
        stepIdx: -1,
        isPlaying: false,
        playTimer: null,
        speed: 1000,
        currentScenario: 'social'
    },
    cmp: {
        sequence: [...SCENARIOS.social.sequence],
        frameSize: 3,
        currentScenario: 'social'
    }
};

// ============================================================
// INIT
// ============================================================
window.addEventListener('DOMContentLoaded', () => {
    renderDashboard();
    initSimulator();
    initCompare();
});

// ============================================================
// NAVIGATION
// ============================================================
function switchTab(tabId) {
    pauseSimulation();
    document.querySelectorAll('.nav-item').forEach(n => {
        n.classList.toggle('active', n.dataset.tab === tabId);
    });
    document.querySelectorAll('.tab-page').forEach(p => {
        p.classList.toggle('active', p.id === `tab-${tabId}`);
    });
    if (tabId === 'compare') runCompare();
}

document.querySelectorAll('.nav-item').forEach(n => {
    n.addEventListener('click', () => switchTab(n.dataset.tab));
});

// ============================================================
// DASHBOARD
// ============================================================
function renderDashboard() {
    const lib = document.getElementById('app-library');
    lib.innerHTML = '';
    Object.values(APPS).forEach(app => {
        const tile = document.createElement('div');
        tile.className = 'app-tile';
        tile.innerHTML = `
            <div class="app-tile-icon" style="background:${app.color}20; border:1px solid ${app.color}40;">
                <span style="font-size:18px;">${app.icon}</span>
            </div>
            <div>
                <div class="app-tile-name">${app.name}</div>
                <div class="app-tile-pages">${app.pages} memory pages · ${app.desc}</div>
            </div>
        `;
        lib.appendChild(tile);
    });
    updateSidebarStatus();
}

function updateSidebarStatus() {
    const fill = document.getElementById('sidebar-ram-fill');
    const text = document.getElementById('sidebar-ram-text');
    const icons = document.getElementById('sidebar-app-icons');
    const idx = State.sim.stepIdx;

    let occupied = 0;
    if (idx >= 0 && State.sim.steps.length > 0) {
        const step = State.sim.steps[idx];
        occupied = step.framesAfter.filter(f => f !== null).length;
    }
    const pct = (occupied / State.sim.frameSize) * 100;
    fill.style.width = pct + '%';
    text.textContent = `${occupied} / ${State.sim.frameSize} frames used`;

    icons.innerHTML = '';
    if (idx >= 0 && State.sim.steps.length > 0) {
        const step = State.sim.steps[idx];
        const seen = new Set();
        step.framesAfter.forEach(appId => {
            if (appId && !seen.has(appId)) {
                seen.add(appId);
                const app = APPS[appId];
                const ic = document.createElement('div');
                ic.className = 'app-tile-icon';
                ic.style.cssText = `width:22px;height:22px;border-radius:5px;background:${app.color};display:flex;align-items:center;justify-content:center;font-size:11px;`;
                ic.textContent = app.icon;
                icons.appendChild(ic);
            }
        });
    }
}

// ============================================================
// PAGE REPLACEMENT ALGORITHMS
// ============================================================

function simulateFIFO(seq, frameSize) {
    const steps = [];
    const frames = [];
    const queue = [];
    let faults = 0, hits = 0;

    for (let i = 0; i < seq.length; i++) {
        const appId = seq[i];
        const app = APPS[appId];
        const isHit = frames.includes(appId);
        let evicted = null, changeIdx = -1, explanation = '';

        if (isHit) {
            hits++;
            explanation = `${app.name} pages are already in RAM. Cache hit — no loading needed.`;
        } else {
            faults++;
            if (frames.length < frameSize) {
                frames.push(appId); queue.push(appId);
                changeIdx = frames.length - 1;
                explanation = `RAM has free space. Loaded ${app.name} into Frame ${changeIdx}.`;
            } else {
                evicted = queue.shift();
                changeIdx = frames.indexOf(evicted);
                frames[changeIdx] = appId;
                queue.push(appId);
                explanation = `RAM full. FIFO evicted ${APPS[evicted].name} (oldest loaded app) from Frame ${changeIdx}. Loaded ${app.name}.`;
            }
        }

        steps.push({
            step: i, appId, app, isHit, evicted, changeIdx,
            framesAfter: [...frames],
            helperState: [...queue],
            explanation,
            stats: { total: i+1, faults, hits, hitRatio: hits/(i+1), missRatio: faults/(i+1) }
        });
    }
    return steps;
}

function simulateLRU(seq, frameSize) {
    const steps = [];
    const frames = [];
    const recency = []; // oldest at [0]
    let faults = 0, hits = 0;

    for (let i = 0; i < seq.length; i++) {
        const appId = seq[i];
        const app = APPS[appId];
        const isHit = frames.includes(appId);
        let evicted = null, changeIdx = -1, explanation = '';

        if (isHit) {
            hits++;
            const ri = recency.indexOf(appId);
            recency.splice(ri, 1); recency.push(appId);
            explanation = `${app.name} is already in RAM. Updated recency — it is now the most recently used.`;
        } else {
            faults++;
            if (frames.length < frameSize) {
                frames.push(appId); recency.push(appId);
                changeIdx = frames.length - 1;
                explanation = `RAM has free space. Loaded ${app.name} into Frame ${changeIdx}.`;
            } else {
                evicted = recency.shift();
                changeIdx = frames.indexOf(evicted);
                frames[changeIdx] = appId;
                recency.push(appId);
                explanation = `RAM full. LRU evicted ${APPS[evicted].name} (least recently used) from Frame ${changeIdx}. Loaded ${app.name}.`;
            }
        }

        steps.push({
            step: i, appId, app, isHit, evicted, changeIdx,
            framesAfter: [...frames],
            helperState: [...recency],
            explanation,
            stats: { total: i+1, faults, hits, hitRatio: hits/(i+1), missRatio: faults/(i+1) }
        });
    }
    return steps;
}

function simulateOptimal(seq, frameSize) {
    const steps = [];
    const frames = [];
    const arrival = [];
    let faults = 0, hits = 0;

    for (let i = 0; i < seq.length; i++) {
        const appId = seq[i];
        const app = APPS[appId];
        const isHit = frames.includes(appId);
        let evicted = null, changeIdx = -1, explanation = '';

        if (isHit) {
            hits++;
            explanation = `${app.name} is already in RAM. Optimal skips — no eviction needed.`;
        } else {
            faults++;
            if (frames.length < frameSize) {
                frames.push(appId); arrival.push(appId);
                changeIdx = frames.length - 1;
                explanation = `RAM has free space. Loaded ${app.name} into Frame ${changeIdx}.`;
            } else {
                // Find which frame page will be used furthest in future
                let victimApp = null;
                let furthestIdx = -1;
                const neverUsed = [];

                frames.forEach(fApp => {
                    let nextUse = -1;
                    for (let k = i+1; k < seq.length; k++) {
                        if (seq[k] === fApp) { nextUse = k; break; }
                    }
                    if (nextUse === -1) neverUsed.push(fApp);
                    else if (nextUse > furthestIdx && neverUsed.length === 0) {
                        furthestIdx = nextUse; victimApp = fApp;
                    }
                });

                if (neverUsed.length > 0) {
                    // evict first-loaded among never-used
                    victimApp = neverUsed.reduce((a, b) =>
                        arrival.indexOf(a) < arrival.indexOf(b) ? a : b
                    );
                    explanation = `RAM full. Optimal evicted ${APPS[victimApp].name} — it is never needed again. Loaded ${app.name}.`;
                } else {
                    explanation = `RAM full. Optimal evicted ${APPS[victimApp].name} — its next use is furthest in the future (step ${furthestIdx}). Loaded ${app.name}.`;
                }

                evicted = victimApp;
                changeIdx = frames.indexOf(evicted);
                frames[changeIdx] = appId;
                const ai = arrival.indexOf(evicted);
                arrival.splice(ai, 1); arrival.push(appId);
            }
        }

        // Build future map for helper display
        const futureMap = frames.map(fApp => {
            let next = -1;
            for (let k = i+1; k < seq.length; k++) if (seq[k] === fApp) { next = k; break; }
            return { appId: fApp, next: next === -1 ? 'Never' : `Step ${next}` };
        });

        steps.push({
            step: i, appId, app, isHit, evicted, changeIdx,
            framesAfter: [...frames],
            helperState: futureMap,
            explanation,
            stats: { total: i+1, faults, hits, hitRatio: hits/(i+1), missRatio: faults/(i+1) }
        });
    }
    return steps;
}

// ============================================================
// SIMULATOR INIT
// ============================================================
function initSimulator() {
    // Algorithm selector
    document.querySelectorAll('#algo-selector .seg-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('#algo-selector .seg-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            State.sim.algo = btn.dataset.algo;
            resetSimulation();
        });
    });

    // Frame spinner
    document.getElementById('frame-dec').addEventListener('click', () => {
        if (State.sim.frameSize > 2) {
            State.sim.frameSize--;
            document.getElementById('frame-display').textContent = State.sim.frameSize;
            resetSimulation();
        }
    });
    document.getElementById('frame-inc').addEventListener('click', () => {
        if (State.sim.frameSize < 8) {
            State.sim.frameSize++;
            document.getElementById('frame-display').textContent = State.sim.frameSize;
            resetSimulation();
        }
    });

    // Preset buttons
    document.querySelectorAll('#tab-simulator .btn-preset').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('#tab-simulator .btn-preset').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const preset = btn.dataset.preset;
            State.sim.currentScenario = preset;
            if (preset === 'custom') {
                document.getElementById('custom-sequence-row').style.display = '';
            } else {
                document.getElementById('custom-sequence-row').style.display = 'none';
                State.sim.sequence = [...SCENARIOS[preset].sequence];
                resetSimulation();
            }
        });
    });

    // Custom input
    document.getElementById('custom-sequence-input').addEventListener('input', e => {
        const parsed = parseAppSequence(e.target.value);
        if (parsed.length > 0) {
            State.sim.sequence = parsed;
            resetSimulation();
        }
    });

    // Playback
    document.getElementById('btn-play').addEventListener('click', togglePlay);
    document.getElementById('btn-prev').addEventListener('click', stepBack);
    document.getElementById('btn-next').addEventListener('click', stepForward);
    document.getElementById('btn-reset').addEventListener('click', resetSimulation);

    document.getElementById('speed-slider').addEventListener('input', e => {
        State.sim.speed = parseInt(e.target.value);
        document.getElementById('speed-label').textContent = (State.sim.speed/1000).toFixed(1) + 's';
        if (State.sim.isPlaying) { clearInterval(State.sim.playTimer); startPlayTimer(); }
    });

    resetSimulation();
}

function parseAppSequence(str) {
    return str.toUpperCase().split(/[\s,;|]+/)
        .map(s => s.trim())
        .filter(s => APPS[s]);
}

// ============================================================
// SIMULATION CONTROL
// ============================================================
function resetSimulation() {
    pauseSimulation();
    const s = State.sim;

    if (s.algo === 'FIFO')    s.steps = simulateFIFO(s.sequence, s.frameSize);
    else if (s.algo === 'LRU') s.steps = simulateLRU(s.sequence, s.frameSize);
    else                       s.steps = simulateOptimal(s.sequence, s.frameSize);

    s.stepIdx = -1;
    renderTimeline();
    renderRAMFrames();
    renderDecision();
    renderStats();
    updateSidebarStatus();
    document.getElementById('step-counter').textContent = `Step 0 / ${s.sequence.length}`;
}

function togglePlay() {
    if (State.sim.isPlaying) pauseSimulation();
    else {
        State.sim.isPlaying = true;
        const btn = document.getElementById('btn-play');
        btn.textContent = '⏸'; btn.classList.add('playing');
        if (State.sim.stepIdx >= State.sim.steps.length - 1) State.sim.stepIdx = -1;
        startPlayTimer();
    }
}

function startPlayTimer() {
    State.sim.playTimer = setInterval(() => {
        if (State.sim.stepIdx < State.sim.steps.length - 1) stepForward();
        else pauseSimulation();
    }, State.sim.speed);
}

function pauseSimulation() {
    State.sim.isPlaying = false;
    if (State.sim.playTimer) clearInterval(State.sim.playTimer);
    const btn = document.getElementById('btn-play');
    if (btn) { btn.textContent = '▶'; btn.classList.remove('playing'); }
}

function stepForward() {
    if (State.sim.stepIdx < State.sim.steps.length - 1) {
        State.sim.stepIdx++;
        updateStepView();
    }
}

function stepBack() {
    if (State.sim.stepIdx > -1) {
        State.sim.stepIdx--;
        updateStepView();
    }
}

function updateStepView() {
    const s = State.sim;
    const idx = s.stepIdx;
    document.getElementById('step-counter').textContent = `Step ${idx < 0 ? 0 : idx+1} / ${s.sequence.length}`;

    // Timeline badges
    document.querySelectorAll('.activity-badge').forEach((badge, bi) => {
        badge.classList.remove('active', 'hit', 'fault');
        if (bi === idx) badge.classList.add('active');
        if (bi < idx && s.steps[bi]) {
            badge.classList.add(s.steps[bi].isHit ? 'hit' : 'fault');
        }
    });

    renderRAMFrames();
    renderDecision();
    renderStats();
    updateSidebarStatus();
}

// ============================================================
// RENDER: TIMELINE
// ============================================================
function renderTimeline() {
    const cont = document.getElementById('activity-timeline');
    cont.innerHTML = '';
    State.sim.sequence.forEach((appId, i) => {
        const app = APPS[appId];
        const badge = document.createElement('div');
        badge.className = 'activity-badge';
        badge.innerHTML = `
            <div class="badge-icon" style="background:${app.color};">${app.icon}</div>
            ${app.name}
        `;
        badge.addEventListener('click', () => {
            pauseSimulation();
            State.sim.stepIdx = i;
            updateStepView();
        });
        cont.appendChild(badge);
    });
}

// ============================================================
// RENDER: RAM FRAMES
// ============================================================
function renderRAMFrames() {
    const cont = document.getElementById('ram-frames');
    cont.innerHTML = '';
    const s = State.sim;
    const idx = s.stepIdx;
    const frameSize = s.frameSize;

    let framesData = Array(frameSize).fill(null);
    let changeIdx = -1, isHit = false, hasEviction = false;

    if (idx >= 0 && s.steps[idx]) {
        const step = s.steps[idx];
        framesData = [...step.framesAfter];
        while (framesData.length < frameSize) framesData.push(null);
        changeIdx = step.changeIdx;
        isHit = step.isHit;
        hasEviction = step.evicted !== null;
    }

    for (let f = 0; f < frameSize; f++) {
        const appId = framesData[f] || null;
        const frame = document.createElement('div');
        frame.className = 'ram-frame';

        if (appId) {
            const app = APPS[appId];
            frame.classList.add('occupied');
            if (f === changeIdx) {
                if (isHit)        frame.classList.add('just-hit');
                else if (hasEviction) frame.classList.add('just-evicted');
                else              frame.classList.add('just-loaded');
            }

            // Algo meta
            let metaLabel = '';
            if (idx >= 0 && s.steps[idx]) {
                const step = s.steps[idx];
                if (s.algo === 'FIFO') {
                    const q = step.helperState;
                    const qi = q.indexOf(appId);
                    metaLabel = qi === 0 ? 'Evict next' : qi >= 0 ? `Age ${q.length - qi}` : '';
                } else if (s.algo === 'LRU') {
                    const rec = step.helperState;
                    const ri = rec.indexOf(appId);
                    if (ri === 0)              metaLabel = 'LRU';
                    else if (ri === rec.length-1) metaLabel = 'MRU';
                    else                       metaLabel = `Rank ${ri+1}`;
                } else {
                    const fm = step.helperState.find(m => m.appId === appId);
                    metaLabel = fm ? fm.next : '';
                }
            }

            frame.innerHTML = `
                <span class="frame-index">Frame ${f}</span>
                <div class="frame-app-icon" style="background:${app.color}20; border: 1px solid ${app.color}40;">${app.icon}</div>
                <div style="flex:1;">
                    <div class="frame-app-name">${app.name}</div>
                    <div class="frame-app-page" style="color:${app.color}80;">${app.id} page</div>
                </div>
                ${metaLabel ? `<div class="frame-meta-tag">${metaLabel}</div>` : ''}
            `;
        } else {
            frame.classList.add('empty');
            frame.innerHTML = `
                <span class="frame-index">Frame ${f}</span>
                <div class="frame-empty-label">
                    <div class="frame-slot-dot"></div>
                    Empty slot
                </div>
            `;
        }
        cont.appendChild(frame);
    }

    // Usage badge
    const occ = framesData.filter(f => f !== null).length;
    document.getElementById('ram-usage-badge').textContent = `${occ} / ${frameSize} frames occupied`;
}

// ============================================================
// RENDER: DECISION
// ============================================================
function renderDecision() {
    const panel = document.getElementById('decision-panel');
    const dot   = panel.querySelector('.status-dot');
    const statusText = document.getElementById('decision-status-text');
    const detail = document.getElementById('decision-detail');
    const algoState = document.getElementById('decision-algo-state');

    const idx = State.sim.stepIdx;
    algoState.innerHTML = '';

    if (idx < 0) {
        dot.className = 'status-dot idle';
        statusText.textContent = 'Ready to simulate';
        detail.textContent = 'Select a scenario and press Play to watch how Android manages memory as you switch between apps.';
        return;
    }

    const step = State.sim.steps[idx];
    const app = step.app;

    if (step.isHit) {
        dot.className = 'status-dot hit';
        statusText.style.color = 'var(--hit-color)';
        statusText.textContent = `Cache Hit — ${app.name}`;
    } else {
        dot.className = 'status-dot fault';
        statusText.style.color = 'var(--fault-color)';
        statusText.textContent = `Page Fault — ${app.name}`;
    }
    statusText.style.color = '';
    detail.textContent = step.explanation;

    // Show algorithm internal state chips
    const algo = State.sim.algo;
    if (algo === 'FIFO') {
        const q = step.helperState;
        q.forEach((appId, qi) => {
            const chip = document.createElement('div');
            chip.className = 'algo-state-chip' + (qi === 0 ? ' evict-next' : '');
            chip.textContent = `${APPS[appId]?.icon || ''} ${appId}`;
            chip.title = qi === 0 ? 'Next to be evicted (oldest)' : `Queue position ${qi}`;
            algoState.appendChild(chip);
            if (qi < q.length - 1) {
                const arrow = document.createElement('span');
                arrow.style.cssText = 'font-size:10px;color:var(--text-muted);';
                arrow.textContent = '→';
                algoState.appendChild(arrow);
            }
        });
    } else if (algo === 'LRU') {
        const rec = step.helperState;
        rec.forEach((appId, ri) => {
            const chip = document.createElement('div');
            chip.className = 'algo-state-chip' +
                (ri === 0 ? ' evict-next' : ri === rec.length-1 ? ' mru' : '');
            chip.textContent = `${APPS[appId]?.icon || ''} ${appId}`;
            chip.title = ri === 0 ? 'LRU — evict next' : ri === rec.length-1 ? 'MRU — most recent' : `Recency ${ri}`;
            algoState.appendChild(chip);
        });
    } else {
        step.helperState.forEach(m => {
            const chip = document.createElement('div');
            chip.className = 'algo-state-chip';
            chip.textContent = `${APPS[m.appId]?.icon || ''} ${m.appId}: ${m.next}`;
            algoState.appendChild(chip);
        });
    }
}

// ============================================================
// RENDER: STATS
// ============================================================
function renderStats() {
    const idx = State.sim.stepIdx;
    if (idx < 0) {
        ['stat-faults','stat-hits','stat-hit-ratio','stat-miss-ratio'].forEach(id => {
            document.getElementById(id).textContent = '0';
        });
        document.getElementById('stat-hit-ratio').textContent = '—';
        document.getElementById('stat-miss-ratio').textContent = '—';
        return;
    }
    const st = State.sim.steps[idx].stats;
    document.getElementById('stat-faults').textContent = st.faults;
    document.getElementById('stat-hits').textContent = st.hits;
    document.getElementById('stat-hit-ratio').textContent = (st.hitRatio * 100).toFixed(1) + '%';
    document.getElementById('stat-miss-ratio').textContent = (st.missRatio * 100).toFixed(1) + '%';
}

// ============================================================
// COMPARE TAB
// ============================================================
function initCompare() {
    // Preset buttons
    document.querySelectorAll('.comp-preset').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.comp-preset').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const preset = btn.dataset.preset;
            State.cmp.currentScenario = preset;
            if (preset === 'custom') {
                document.getElementById('comp-custom-row').style.display = '';
            } else {
                document.getElementById('comp-custom-row').style.display = 'none';
                State.cmp.sequence = [...SCENARIOS[preset].sequence];
            }
        });
    });

    document.getElementById('comp-custom-input').addEventListener('input', e => {
        const parsed = parseAppSequence(e.target.value);
        if (parsed.length > 0) State.cmp.sequence = parsed;
    });

    document.getElementById('comp-dec').addEventListener('click', () => {
        if (State.cmp.frameSize > 2) {
            State.cmp.frameSize--;
            document.getElementById('comp-display').textContent = State.cmp.frameSize;
        }
    });
    document.getElementById('comp-inc').addEventListener('click', () => {
        if (State.cmp.frameSize < 8) {
            State.cmp.frameSize++;
            document.getElementById('comp-display').textContent = State.cmp.frameSize;
        }
    });

    document.getElementById('btn-run-compare').addEventListener('click', runCompare);
}

function runCompare() {
    const seq = State.cmp.sequence;
    const fs  = State.cmp.frameSize;
    if (!seq || seq.length === 0) return;

    const fifoTrace = simulateFIFO(seq, fs);
    const lruTrace  = simulateLRU(seq, fs);
    const optTrace  = simulateOptimal(seq, fs);

    const results = {
        FIFO:    { trace: fifoTrace, final: fifoTrace[fifoTrace.length - 1].stats },
        LRU:     { trace: lruTrace,  final: lruTrace[lruTrace.length - 1].stats  },
        OPTIMAL: { trace: optTrace,  final: optTrace[optTrace.length - 1].stats  }
    };

    renderScorecard(results);
    renderFaultsChart(results);
    renderRatioChart(results);
    renderTraceComparison(results, seq);
    renderInsights(results, seq.length, fs);
}

function renderScorecard(results) {
    const order = ['FIFO', 'LRU', 'OPTIMAL'];
    const ranked = [...order].sort((a, b) => results[a].final.faults - results[b].final.faults);

    document.getElementById('score-fifo').classList.remove('winner');
    document.getElementById('score-lru').classList.remove('winner');
    document.getElementById('score-opt').classList.remove('winner');

    const keys = { FIFO: 'fifo', LRU: 'lru', OPTIMAL: 'opt' };
    order.forEach(algo => {
        const k = keys[algo];
        const f = results[algo].final;
        const rank = ranked.indexOf(algo) + 1;

        document.getElementById(`sc-${k}-faults`).textContent = f.faults;
        document.getElementById(`sc-${k}-hits`).textContent   = f.hits;
        document.getElementById(`sc-${k}-hit`).textContent    = (f.hitRatio*100).toFixed(1) + '%';
        document.getElementById(`sc-${k}-miss`).textContent   = (f.missRatio*100).toFixed(1) + '%';

        const rankEl = document.getElementById(`sc-${k}-rank`);
        rankEl.innerHTML = `<span class="rank-badge rank-${rank}">${rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉'} Rank ${rank}</span>`;

        if (rank === 1) document.getElementById(`score-${k}`).classList.add('winner');
    });
}

function renderFaultsChart(results) {
    const svg = document.getElementById('chart-faults');
    svg.innerHTML = '';

    const algos   = ['FIFO', 'LRU', 'OPTIMAL'];
    const faults  = algos.map(a => results[a].final.faults);
    const maxF    = Math.max(...faults, 1);
    const colors  = { FIFO: '#38bdf8', LRU: '#a78bfa', OPTIMAL: '#34d399' };

    const W = 420, H = 220, pb = 44, pt = 20, pl = 40;
    const chartH = H - pb - pt;
    const barW = 60;
    const totalBars = algos.length;
    const spacing = (W - pl - (barW * totalBars)) / (totalBars + 1);

    // Defs for gradients
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    svg.appendChild(defs);

    // Grid
    for (let i = 0; i <= 4; i++) {
        const y = pt + (chartH / 4) * i;
        const val = Math.round(maxF - (maxF/4)*i);
        _svgLine(svg, pl, y, W-10, y, 'rgba(255,255,255,0.05)');
        _svgText(svg, pl-4, y+4, String(val), '9', '#5a5a72', 'end');
    }

    algos.forEach((algo, i) => {
        const val = faults[i];
        const h   = (val / maxF) * chartH;
        const x   = pl + spacing + i * (barW + spacing);
        const y   = H - pb - h;
        const color = colors[algo];

        // Gradient
        const gid = `g-fault-${algo}`;
        const grad = _svgEl('linearGradient', { id: gid, x1:'0%', y1:'100%', x2:'0%', y2:'0%' });
        const s1 = _svgEl('stop', { offset:'0%', 'stop-color': color, 'stop-opacity':'0.6' });
        const s2 = _svgEl('stop', { offset:'100%', 'stop-color': color, 'stop-opacity':'1' });
        grad.appendChild(s1); grad.appendChild(s2); defs.appendChild(grad);

        const rect = _svgEl('rect', { x, y, width: barW, height: h, rx: '6', fill: `url(#${gid})` });
        svg.appendChild(rect);
        _svgText(svg, x + barW/2, y - 6, String(val), '11', '#fff', 'middle', '700');
        _svgText(svg, x + barW/2, H - pb + 18, algo, '11', '#9090a8', 'middle', '600');
    });
}

function renderRatioChart(results) {
    const svg  = document.getElementById('chart-ratio');
    svg.innerHTML = '';

    const algos   = ['FIFO', 'LRU', 'OPTIMAL'];
    const colors  = { FIFO: '#38bdf8', LRU: '#a78bfa', OPTIMAL: '#34d399' };
    const total   = results.FIFO.trace.length;
    if (total === 0) return;

    const W = 420, H = 220, pl = 36, pr = 15, pt = 20, pb = 28;
    const cW = W - pl - pr, cH = H - pt - pb;

    // Grid
    for (let i = 0; i <= 4; i++) {
        const y = pt + (cH/4)*i;
        _svgLine(svg, pl, y, W-pr, y, 'rgba(255,255,255,0.05)');
        _svgText(svg, 8, y+3, `${100 - (100/4)*i}%`, '9', '#5a5a72');
    }

    algos.forEach(algo => {
        const trace  = results[algo].trace;
        const points = trace.map((step, si) => {
            const x = pl + (si / Math.max(total-1,1)) * cW;
            const y = pt + cH - (step.stats.hitRatio * cH);
            return `${x},${y}`;
        });

        const path = _svgEl('path', {
            d: `M ${points.join(' L ')}`,
            fill: 'none', stroke: colors[algo],
            'stroke-width': '2.5',
            'stroke-linecap': 'round', 'stroke-linejoin': 'round'
        });
        svg.appendChild(path);

        // End dot
        const last = points[points.length-1].split(',');
        const circle = _svgEl('circle', { cx: last[0], cy: last[1], r:'4', fill: colors[algo], stroke:'#fff', 'stroke-width':'1' });
        svg.appendChild(circle);
    });

    _svgText(svg, pl, H-8, 'Start', '9', '#5a5a72');
    _svgText(svg, W-pr, H-8, 'End', '9', '#5a5a72', 'end');
}

function renderTraceComparison(results, seq) {
    const cont = document.getElementById('trace-comparison');
    cont.innerHTML = '';

    const table = document.createElement('table');
    table.className = 'trace-table';

    table.innerHTML = `<thead>
        <tr>
            <th>Step</th>
            <th>Action</th>
            <th>FIFO</th>
            <th>LRU</th>
            <th>Optimal</th>
        </tr>
    </thead>`;

    const tbody = document.createElement('tbody');
    seq.forEach((appId, i) => {
        const app   = APPS[appId];
        const fifo  = results.FIFO.trace[i];
        const lru   = results.LRU.trace[i];
        const opt   = results.OPTIMAL.trace[i];

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><code style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">${i+1}</code></td>
            <td>
                <div style="display:flex;align-items:center;gap:6px;">
                    <div style="width:20px;height:20px;border-radius:5px;background:${app.color};display:flex;align-items:center;justify-content:center;font-size:11px;">${app.icon}</div>
                    <span style="font-size:12px;font-weight:600;">${app.name}</span>
                </div>
            </td>
            <td class="${fifo.isHit ? 'trace-hit' : 'trace-fault'}">${fifo.isHit ? '✓ Hit' : '✗ Fault'}${fifo.evicted ? `<br><span style="font-size:10px;opacity:0.7;">evicted ${APPS[fifo.evicted]?.name}</span>` : ''}</td>
            <td class="${lru.isHit ? 'trace-hit' : 'trace-fault'}">${lru.isHit ? '✓ Hit' : '✗ Fault'}${lru.evicted ? `<br><span style="font-size:10px;opacity:0.7;">evicted ${APPS[lru.evicted]?.name}</span>` : ''}</td>
            <td class="${opt.isHit ? 'trace-hit' : 'trace-fault'}">${opt.isHit ? '✓ Hit' : '✗ Fault'}${opt.evicted ? `<br><span style="font-size:10px;opacity:0.7;">evicted ${APPS[opt.evicted]?.name}</span>` : ''}</td>
        `;
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    cont.appendChild(table);
}

function renderInsights(results, totalRefs, frameSize) {
    const el = document.getElementById('insight-text');

    const fifoF = results.FIFO.final.faults;
    const lruF  = results.LRU.final.faults;
    const optF  = results.OPTIMAL.final.faults;
    const fifoH = (results.FIFO.final.hitRatio*100).toFixed(1);
    const lruH  = (results.LRU.final.hitRatio*100).toFixed(1);
    const optH  = (results.OPTIMAL.final.hitRatio*100).toFixed(1);

    let html = `Comparing ${frameSize} RAM frames across <strong>${totalRefs} app switches</strong>:<br><br>`;

    html += `<strong>Optimal</strong> achieved the theoretical minimum of <strong>${optF} page faults</strong> (${optH}% hit ratio) — this is the best any algorithm can possibly do, using future knowledge to always evict the app page that won't be needed soonest.<br><br>`;

    if (lruF < fifoF) {
        html += `<strong>LRU outperformed FIFO</strong> (${lruF} vs ${fifoF} faults). Your scenario shows strong <em>temporal locality</em> — apps you used recently tend to be opened again shortly after. LRU exploits this by keeping recently-used apps in RAM.`;
    } else if (fifoF < lruF) {
        html += `<strong>FIFO outperformed LRU</strong> (${fifoF} vs ${lruF} faults). This typically happens with cyclic or looping patterns where the MRU page is paradoxically the worst to keep. Your switching pattern has a sequential quality that FIFO handles surprisingly well.`;
    } else {
        html += `<strong>FIFO and LRU tied</strong> at ${lruF} faults each — both algorithms made the same effective decisions despite different internal tracking mechanisms.`;
    }

    const gap = fifoF - optF;
    if (gap > 0) {
        html += `<br><br>The gap between FIFO and Optimal is <strong>${gap} extra faults</strong> — these represent moments where a smarter eviction choice could have kept a needed app page in RAM. In a real Android device, this translates to ${gap} times the system had to reload app state from storage.`;
    }

    html += `<br><br><strong>Note on Belady's Anomaly:</strong> FIFO can exhibit a counterintuitive property where adding more RAM frames <em>increases</em> page faults. LRU and Optimal are "stack algorithms" mathematically immune to this — more RAM always means fewer or equal faults.`;

    el.innerHTML = html;
}

// ============================================================
// SVG HELPERS
// ============================================================
function _svgEl(tag, attrs) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
}
function _svgLine(svg, x1, y1, x2, y2, stroke) {
    svg.appendChild(_svgEl('line', { x1, y1, x2, y2, stroke, 'stroke-width':'1' }));
}
function _svgText(svg, x, y, text, fontSize, fill, textAnchor='start', fontWeight='400') {
    const el = _svgEl('text', {
        x, y, fill,
        'font-size': fontSize,
        'font-family': 'Inter, sans-serif',
        'font-weight': fontWeight,
        'text-anchor': textAnchor
    });
    el.textContent = text;
    svg.appendChild(el);
    return el;
}

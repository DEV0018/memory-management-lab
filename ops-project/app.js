/*
   ==========================================================================
   MemLab - OS Memory Management Simulator Core JavaScript
   ==========================================================================
*/

// GLOBAL APP STATE
const AppState = {
    // Paging State
    paging: {
        referenceString: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1],
        frameSize: 4,
        algo: 'FIFO',
        steps: [],             // Execution trace
        currentStepIdx: -1,    // Pointer to current active step
        isPlaying: false,
        playTimer: null,
        playbackSpeed: 1000,   // ms per step
    },
    // Segmentation State
    segmentation: {
        totalSize: 512,        // KB
        policy: 'first-fit',   // first-fit, best-fit, worst-fit
        blocks: [              // Start with one big free hole
            { base: 0, limit: 512, status: 'free', name: null, classIndex: -1 }
        ],
        allocatedSegments: [], // List of active allocated segment names/sizes
        segmentColorCounter: 0
    },
    // Benchmark State
    benchmark: {
        referenceString: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1],
        frameSize: 4,
        results: {}
    }
};

// PRESETS
const WORKLOAD_PRESETS = {
    textbook: [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1],
    temporal: [2, 3, 2, 3, 2, 1, 5, 2, 1, 5, 2, 1, 2, 3, 7, 7, 2, 3, 2, 3],
    spatial: [1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2],
    random: [] // Generated dynamically
};

// Initialize app on load
window.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initPagingSimulator();
    initSegmentationSimulator();
    initBenchmarkLab();
});

/* 
   ==========================================================================
   Navigation Tabs Controller
   ========================================================================== 
*/
function initNavigation() {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const targetTab = tab.getAttribute('data-tab');
            switchTab(targetTab);
        });
    });
}

function switchTab(tabId) {
    // Pause paging simulator if playing
    pausePagingSimulation();
    
    // Update tabs active class
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    
    const activeTabButton = document.querySelector(`[data-tab="${tabId}"]`);
    if (activeTabButton) activeTabButton.classList.add('active');
    
    const activeContent = document.getElementById(tabId);
    if (activeContent) activeContent.classList.add('active');

    // Trigger specific tab refreshes if needed
    if (tabId === 'comparison-tab') {
        // Populate inputs with current paging inputs
        document.getElementById('comp-frame-size').value = AppState.paging.frameSize;
        document.getElementById('comp-ref-string').value = document.getElementById('page-reference-input').value;
        runBenchmark();
    }
}

/* 
   ==========================================================================
   Paging Algorithm Implementations
   ========================================================================== 
*/

/**
 * Runs the FIFO Page Replacement Simulation
 */
function simulateFIFO(pages, frameSize) {
    const steps = [];
    const frames = [];
    const queue = []; // Tracks arrival order of pages in frames
    let faults = 0;
    let hits = 0;

    for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        const framesBefore = [...frames];
        const isHit = frames.includes(page);
        let evictedPage = null;
        let changeIdx = -1;
        let explanation = "";

        if (isHit) {
            hits++;
            changeIdx = -1;
            explanation = `Page ${page} is already in Frame ${frames.indexOf(page)}. Reference hit!`;
        } else {
            faults++;
            if (frames.length < frameSize) {
                frames.push(page);
                queue.push(page);
                changeIdx = frames.length - 1;
                explanation = `Frame ${changeIdx} is empty. Loaded Page ${page}.`;
            } else {
                // Evict first in queue
                evictedPage = queue.shift();
                changeIdx = frames.indexOf(evictedPage);
                frames[changeIdx] = page;
                queue.push(page);
                explanation = `Evicted Page ${evictedPage} from Frame ${changeIdx} because it arrived first. Loaded Page ${page}.`;
            }
        }

        steps.push({
            step: i,
            page: page,
            isHit: isHit,
            framesBefore: framesBefore,
            framesAfter: [...frames],
            changeIdx: changeIdx,
            evictedPage: evictedPage,
            explanation: explanation,
            helperState: [...queue], // Copy queue showing arrival order
            stats: {
                total: i + 1,
                faults: faults,
                hits: hits,
                ratio: ((hits / (i + 1)) * 100).toFixed(1) + '%'
            }
        });
    }
    return steps;
}

/**
 * Runs the LRU Page Replacement Simulation
 */
function simulateLRU(pages, frameSize) {
    const steps = [];
    const frames = [];
    const recencyStack = []; // Most recently used at end
    let faults = 0;
    let hits = 0;

    for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        const framesBefore = [...frames];
        const isHit = frames.includes(page);
        let evictedPage = null;
        let changeIdx = -1;
        let explanation = "";

        if (isHit) {
            hits++;
            changeIdx = -1;
            // Move page to end of recency stack (MRU)
            const stackIdx = recencyStack.indexOf(page);
            recencyStack.splice(stackIdx, 1);
            recencyStack.push(page);
            explanation = `Page ${page} found in Frame ${frames.indexOf(page)}. Updated recency stack (MRU).`;
        } else {
            faults++;
            if (frames.length < frameSize) {
                frames.push(page);
                recencyStack.push(page);
                changeIdx = frames.length - 1;
                explanation = `Frame ${changeIdx} is empty. Loaded Page ${page}.`;
            } else {
                // Evict least recently used (head of recency stack)
                evictedPage = recencyStack.shift();
                changeIdx = frames.indexOf(evictedPage);
                frames[changeIdx] = page;
                recencyStack.push(page);
                explanation = `Evicted Page ${evictedPage} from Frame ${changeIdx} because it was Least Recently Used. Loaded Page ${page}.`;
            }
        }

        steps.push({
            step: i,
            page: page,
            isHit: isHit,
            framesBefore: framesBefore,
            framesAfter: [...frames],
            changeIdx: changeIdx,
            evictedPage: evictedPage,
            explanation: explanation,
            helperState: [...recencyStack], // MRU order list
            stats: {
                total: i + 1,
                faults: faults,
                hits: hits,
                ratio: ((hits / (i + 1)) * 100).toFixed(1) + '%'
            }
        });
    }
    return steps;
}

/**
 * Runs the Optimal Page Replacement Simulation
 */
function simulateOptimal(pages, frameSize) {
    const steps = [];
    const frames = [];
    const arrivalOrder = []; // Track when page was loaded for ties (FIFO order)
    let faults = 0;
    let hits = 0;

    for (let i = 0; i < pages.length; i++) {
        const page = pages[i];
        const framesBefore = [...frames];
        const isHit = frames.includes(page);
        let evictedPage = null;
        let changeIdx = -1;
        let explanation = "";

        if (isHit) {
            hits++;
            changeIdx = -1;
            explanation = `Page ${page} found in Frame ${frames.indexOf(page)}. No evictions needed.`;
        } else {
            faults++;
            if (frames.length < frameSize) {
                frames.push(page);
                arrivalOrder.push(page);
                changeIdx = frames.length - 1;
                explanation = `Frame ${changeIdx} is empty. Loaded Page ${page}.`;
            } else {
                // Find next occurrences
                let furthestIdx = -1;
                let victimPage = null;

                // To tie-break consistently (if multiple pages are never used again, evict the one loaded first)
                const neverUsedAgainList = [];

                for (let f = 0; f < frames.length; f++) {
                    const fPage = frames[f];
                    // Search in future sequence
                    let nextIdx = -1;
                    for (let k = i + 1; k < pages.length; k++) {
                        if (pages[k] === fPage) {
                            nextIdx = k;
                            break;
                        }
                    }

                    if (nextIdx === -1) {
                        neverUsedAgainList.push(fPage);
                    } else if (nextIdx > furthestIdx && neverUsedAgainList.length === 0) {
                        furthestIdx = nextIdx;
                        victimPage = fPage;
                    }
                }

                if (neverUsedAgainList.length > 0) {
                    // Tie break: evict the one that arrived first (FIFO order)
                    let earliestArrivalIdx = Infinity;
                    neverUsedAgainList.forEach(p => {
                        const arrIdx = arrivalOrder.indexOf(p);
                        if (arrIdx < earliestArrivalIdx) {
                            earliestArrivalIdx = arrIdx;
                            victimPage = p;
                        }
                    });
                    explanation = `Evicted Page ${victimPage} because it is never used again (FIFO tie-break). Loaded Page ${page}.`;
                } else {
                    explanation = `Evicted Page ${victimPage} because its next occurrence is furthest in the future (at step ${furthestIdx}). Loaded Page ${page}.`;
                }

                evictedPage = victimPage;
                changeIdx = frames.indexOf(evictedPage);
                frames[changeIdx] = page;
                
                // Update arrival tracking
                const arrIdx = arrivalOrder.indexOf(evictedPage);
                arrivalOrder.splice(arrIdx, 1);
                arrivalOrder.push(page);
            }
        }

        // Prepare futures table helper mapping
        const futureMapping = frames.map(fPage => {
            let nextIndex = -1;
            for (let k = i + 1; k < pages.length; k++) {
                if (pages[k] === fPage) {
                    nextIndex = k;
                    break;
                }
            }
            return { page: fPage, nextOccur: nextIndex === -1 ? 'Never' : 'Step ' + nextIndex };
        });

        steps.push({
            step: i,
            page: page,
            isHit: isHit,
            framesBefore: framesBefore,
            framesAfter: [...frames],
            changeIdx: changeIdx,
            evictedPage: evictedPage,
            explanation: explanation,
            helperState: futureMapping, // array of {page, nextOccur}
            stats: {
                total: i + 1,
                faults: faults,
                hits: hits,
                ratio: ((hits / (i + 1)) * 100).toFixed(1) + '%'
            }
        });
    }
    return steps;
}

/* 
   ==========================================================================
   Paging Simulation Controller
   ========================================================================== 
*/

function initPagingSimulator() {
    // Frame size spinner controls
    document.getElementById('frame-dec').addEventListener('click', () => {
        const input = document.getElementById('frame-size-input');
        let val = parseInt(input.value);
        if (val > 2) {
            input.value = --val;
            AppState.paging.frameSize = val;
            resetPagingSimulation();
        }
    });
    
    document.getElementById('frame-inc').addEventListener('click', () => {
        const input = document.getElementById('frame-size-input');
        let val = parseInt(input.value);
        if (val < 8) {
            input.value = ++val;
            AppState.paging.frameSize = val;
            resetPagingSimulation();
        }
    });

    // Algorithm Change
    document.getElementById('paging-algo-select').addEventListener('change', (e) => {
        AppState.paging.algo = e.target.value;
        resetPagingSimulation();
    });

    // Reference String Input
    document.getElementById('page-reference-input').addEventListener('input', (e) => {
        parseReferenceInput(e.target.value);
    });

    // Preset Buttons
    document.querySelectorAll('.btn-preset').forEach(btn => {
        btn.addEventListener('click', () => {
            const presetType = btn.getAttribute('data-preset');
            loadPagingPreset(presetType);
        });
    });

    // Playback Controls
    document.getElementById('btn-play').addEventListener('click', togglePlayPaging);
    document.getElementById('btn-step-prev').addEventListener('click', stepBackPaging);
    document.getElementById('btn-step-next').addEventListener('click', stepForwardPaging);
    document.getElementById('btn-reset').addEventListener('click', resetPagingSimulation);
    
    // Playback Speed Slider
    const speedSlider = document.getElementById('playback-speed');
    speedSlider.addEventListener('input', (e) => {
        const speedVal = parseInt(e.target.value);
        AppState.paging.playbackSpeed = speedVal;
        document.getElementById('speed-label').innerText = (speedVal / 1000).toFixed(1) + 's';
        
        // If actively playing, restart timer with new speed
        if (AppState.paging.isPlaying) {
            clearInterval(AppState.paging.playTimer);
            startPlayTimer();
        }
    });

    // First time setup load
    loadPagingPreset('textbook');
}

function parseReferenceInput(strVal) {
    // Parse commas or spaces
    const parts = strVal.split(/[\s,]+/);
    const pages = parts
        .map(p => parseInt(p.trim()))
        .filter(num => !isNaN(num) && num >= 0 && num <= 99); // Max double digits for neat visuals
    
    if (pages.length > 0) {
        AppState.paging.referenceString = pages;
        resetPagingSimulation();
    }
}

function loadPagingPreset(presetType) {
    let pages = [];
    if (presetType === 'textbook') {
        pages = [...WORKLOAD_PRESETS.textbook];
    } else if (presetType === 'temporal') {
        pages = [...WORKLOAD_PRESETS.temporal];
    } else if (presetType === 'spatial') {
        pages = [...WORKLOAD_PRESETS.spatial];
    } else if (presetType === 'random') {
        // Generate 15-20 random integers from 0 to 9
        const len = 15 + Math.floor(Math.random() * 6);
        for (let i = 0; i < len; i++) {
            pages.push(Math.floor(Math.random() * 10));
        }
    }
    
    AppState.paging.referenceString = pages;
    document.getElementById('page-reference-input').value = pages.join(', ');
    resetPagingSimulation();
}

function resetPagingSimulation() {
    pausePagingSimulation();
    const pagingState = AppState.paging;
    
    // Run selected algorithm
    if (pagingState.algo === 'FIFO') {
        pagingState.steps = simulateFIFO(pagingState.referenceString, pagingState.frameSize);
    } else if (pagingState.algo === 'LRU') {
        pagingState.steps = simulateLRU(pagingState.referenceString, pagingState.frameSize);
    } else if (pagingState.algo === 'OPTIMAL') {
        pagingState.steps = simulateOptimal(pagingState.referenceString, pagingState.frameSize);
    }
    
    pagingState.currentStepIdx = -1;
    
    // Reset stats views
    document.getElementById('stat-total-refs').innerText = pagingState.referenceString.length;
    document.getElementById('stat-faults').innerText = '0';
    document.getElementById('stat-hits').innerText = '0';
    document.getElementById('stat-hit-ratio').innerText = '0.0%';
    
    document.getElementById('timeline-step-indicator').innerText = `Step: 0 / ${pagingState.referenceString.length}`;
    
    renderPagingTimeline();
    renderFramesGrid();
    renderInternalStateTracker();
    renderDecisionCard();
}

function togglePlayPaging() {
    const playBtn = document.getElementById('btn-play');
    if (AppState.paging.isPlaying) {
        pausePagingSimulation();
    } else {
        AppState.paging.isPlaying = true;
        playBtn.innerText = '⏸ Pause';
        playBtn.classList.remove('btn-primary');
        playBtn.classList.add('btn-secondary');
        
        // If at end, loop back to start
        if (AppState.paging.currentStepIdx >= AppState.paging.steps.length - 1) {
            AppState.paging.currentStepIdx = -1;
        }
        
        startPlayTimer();
    }
}

function startPlayTimer() {
    AppState.paging.playTimer = setInterval(() => {
        if (AppState.paging.currentStepIdx < AppState.paging.steps.length - 1) {
            stepForwardPaging();
        } else {
            pausePagingSimulation();
        }
    }, AppState.paging.playbackSpeed);
}

function pausePagingSimulation() {
    AppState.paging.isPlaying = false;
    const playBtn = document.getElementById('btn-play');
    if (playBtn) {
        playBtn.innerText = '▶ Play';
        playBtn.classList.remove('btn-secondary');
        playBtn.classList.add('btn-primary');
    }
    if (AppState.paging.playTimer) {
        clearInterval(AppState.paging.playTimer);
    }
}

function stepForwardPaging() {
    if (AppState.paging.currentStepIdx < AppState.paging.steps.length - 1) {
        AppState.paging.currentStepIdx++;
        updatePagingStepView();
    }
}

function stepBackPaging() {
    if (AppState.paging.currentStepIdx > -1) {
        AppState.paging.currentStepIdx--;
        updatePagingStepView();
    }
}

function updatePagingStepView() {
    const idx = AppState.paging.currentStepIdx;
    
    // Highlight correct badge on timeline
    const badges = document.querySelectorAll('.ref-badge');
    badges.forEach((badge, bIdx) => {
        badge.classList.remove('active');
        if (bIdx === idx) {
            badge.classList.add('active');
            // Scroll into view
            badge.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
        
        // Mark hits/faults up to current step
        badge.classList.remove('hit', 'fault');
        if (bIdx <= idx) {
            const stepData = AppState.paging.steps[bIdx];
            if (stepData.isHit) {
                badge.classList.add('hit');
            } else {
                badge.classList.add('fault');
            }
        }
    });

    // Update stats counter
    if (idx === -1) {
        document.getElementById('stat-faults').innerText = '0';
        document.getElementById('stat-hits').innerText = '0';
        document.getElementById('stat-hit-ratio').innerText = '0.0%';
        document.getElementById('timeline-step-indicator').innerText = `Step: 0 / ${AppState.paging.referenceString.length}`;
    } else {
        const currentStep = AppState.paging.steps[idx];
        document.getElementById('stat-faults').innerText = currentStep.stats.faults;
        document.getElementById('stat-hits').innerText = currentStep.stats.hits;
        document.getElementById('stat-hit-ratio').innerText = currentStep.stats.ratio;
        document.getElementById('timeline-step-indicator').innerText = `Step: ${idx + 1} / ${AppState.paging.referenceString.length}`;
    }

    renderFramesGrid();
    renderInternalStateTracker();
    renderDecisionCard();
}

/* 
   ==========================================================================
   Paging DOM Rendering
   ========================================================================== 
*/

function renderPagingTimeline() {
    const container = document.getElementById('paging-ref-timeline');
    container.innerHTML = '';
    
    AppState.paging.referenceString.forEach((page, idx) => {
        const badge = document.createElement('div');
        badge.className = 'ref-badge';
        badge.innerText = page;
        badge.setAttribute('data-idx', idx);
        
        // Allow jumping directly to a step by clicking its timeline badge
        badge.addEventListener('click', () => {
            pausePagingSimulation();
            AppState.paging.currentStepIdx = idx;
            updatePagingStepView();
        });
        
        container.appendChild(badge);
    });
}

function renderFramesGrid() {
    const grid = document.getElementById('paging-frames-grid');
    grid.innerHTML = '';
    
    const idx = AppState.paging.currentStepIdx;
    const frameSize = AppState.paging.frameSize;
    
    // Default frames layout
    let framesToDisplay = Array(frameSize).fill(null);
    let justChangedIdx = -1;
    let isHit = false;
    
    if (idx > -1) {
        const stepData = AppState.paging.steps[idx];
        framesToDisplay = stepData.framesAfter;
        justChangedIdx = stepData.changeIdx;
        isHit = stepData.isHit;
        
        // Pad out if frames are not fully loaded
        while (framesToDisplay.length < frameSize) {
            framesToDisplay.push(null);
        }
    }

    for (let f = 0; f < frameSize; f++) {
        const slot = document.createElement('div');
        slot.className = 'frame-slot';
        
        const indexLabel = document.createElement('span');
        indexLabel.className = 'frame-index';
        indexLabel.innerText = `Frame ${f}`;
        slot.appendChild(indexLabel);
        
        const value = framesToDisplay[f];
        if (value !== null) {
            slot.classList.add('occupied');
            
            const valueSpan = document.createElement('span');
            valueSpan.className = 'frame-value';
            valueSpan.innerText = value;
            slot.appendChild(valueSpan);

            // Additional details metadata depending on algo
            const metaSpan = document.createElement('span');
            metaSpan.className = 'frame-meta';
            
            if (AppState.paging.algo === 'LRU' && idx > -1) {
                // Show how steps ago it was used
                const currentStepData = AppState.paging.steps[idx];
                const recStack = currentStepData.helperState;
                const recencyRank = recStack.indexOf(value);
                const recencyWords = ['Coldest', 'Old', 'Warm', 'Recent', 'Hot'];
                const rankWord = recencyWords[Math.min(recencyRank, recencyWords.length - 1)] || 'Active';
                metaSpan.innerText = rankWord;
            } else if (AppState.paging.algo === 'OPTIMAL' && idx > -1) {
                const currentStepData = AppState.paging.steps[idx];
                const helperState = currentStepData.helperState;
                const match = helperState.find(item => item.page === value);
                metaSpan.innerText = match ? match.nextOccur : '';
            } else if (AppState.paging.algo === 'FIFO' && idx > -1) {
                const currentStepData = AppState.paging.steps[idx];
                const fifoQueue = currentStepData.helperState;
                const ageRank = fifoQueue.indexOf(value);
                metaSpan.innerText = ageRank === 0 ? 'Next Evict' : `Age: ${fifoQueue.length - ageRank}`;
            }
            slot.appendChild(metaSpan);

            // Add hit/fault visual indicators
            if (f === justChangedIdx) {
                if (isHit) {
                    slot.classList.add('just-hit');
                } else {
                    const currentStepData = AppState.paging.steps[idx];
                    if (currentStepData.evictedPage !== null) {
                        slot.classList.add('just-evicted');
                    } else {
                        slot.classList.add('just-added');
                    }
                }
            }
        } else {
            const valueSpan = document.createElement('span');
            valueSpan.className = 'frame-value';
            valueSpan.innerHTML = '&middot;';
            valueSpan.style.opacity = '0.3';
            slot.appendChild(valueSpan);
        }
        
        grid.appendChild(slot);
    }
}

function renderInternalStateTracker() {
    const visualizer = document.getElementById('algo-state-visualizer');
    visualizer.innerHTML = '';
    
    const idx = AppState.paging.currentStepIdx;
    
    if (idx === -1) {
        visualizer.innerHTML = `<div class="placeholder-text">Awaiting simulation run...</div>`;
        return;
    }

    const currentStep = AppState.paging.steps[idx];
    const algo = AppState.paging.algo;
    
    if (algo === 'FIFO') {
        const queue = currentStep.helperState;
        if (queue.length === 0) {
            visualizer.innerHTML = `<span class="placeholder-text">FIFO Queue is empty</span>`;
            return;
        }
        
        queue.forEach((page, qIdx) => {
            const item = document.createElement('div');
            item.className = 'state-item';
            item.innerText = page;
            
            if (qIdx === 0) {
                item.classList.add('fifo-head');
                item.setAttribute('data-meta', 'Head (Oldest)');
            } else if (qIdx === queue.length - 1) {
                item.classList.add('fifo-tail');
                item.setAttribute('data-meta', 'Tail (Newest)');
            } else {
                item.setAttribute('data-meta', `Queue Pos ${qIdx}`);
            }
            
            visualizer.appendChild(item);
            
            if (qIdx < queue.length - 1) {
                const arrow = document.createElement('span');
                arrow.className = 'state-arrow';
                arrow.innerHTML = '&larr;'; // Arrows point to the head (next out)
                visualizer.appendChild(arrow);
            }
        });
    } else if (algo === 'LRU') {
        const stack = currentStep.helperState; // MRU stack: oldest at stack[0]
        if (stack.length === 0) {
            visualizer.innerHTML = `<span class="placeholder-text">LRU Recency Stack is empty</span>`;
            return;
        }
        
        stack.forEach((page, sIdx) => {
            const item = document.createElement('div');
            item.className = 'state-item';
            item.innerText = page;
            
            if (sIdx === 0) {
                item.classList.add('fifo-head'); // Reuse head color for oldest
                item.setAttribute('data-meta', 'LRU (Evict Next)');
            } else if (sIdx === stack.length - 1) {
                item.classList.add('fifo-tail'); // Reuse tail for newest
                item.setAttribute('data-meta', 'MRU (Most Recent)');
            } else {
                item.setAttribute('data-meta', `Rank ${sIdx}`);
            }
            
            visualizer.appendChild(item);
            
            if (sIdx < stack.length - 1) {
                const arrow = document.createElement('span');
                arrow.className = 'state-arrow';
                arrow.innerHTML = '&rarr;'; // Arrow points to most recently used
                visualizer.appendChild(arrow);
            }
        });
    } else if (algo === 'OPTIMAL') {
        const mapping = currentStep.helperState;
        if (mapping.length === 0) {
            visualizer.innerHTML = `<span class="placeholder-text">No optimal data available</span>`;
            return;
        }
        
        mapping.forEach((itemData, mIdx) => {
            const item = document.createElement('div');
            item.className = 'state-item';
            item.innerHTML = `<strong>P${itemData.page}</strong>: ${itemData.nextOccur}`;
            item.setAttribute('data-meta', `Frame ${mIdx}`);
            visualizer.appendChild(item);
            
            if (mIdx < mapping.length - 1) {
                const divider = document.createElement('span');
                divider.className = 'state-arrow';
                divider.innerHTML = '|';
                visualizer.appendChild(divider);
            }
        });
    }
}

function renderDecisionCard() {
    const card = document.getElementById('step-decision-card');
    const badge = document.getElementById('decision-type-badge');
    const title = document.getElementById('decision-title-text');
    const desc = document.getElementById('decision-desc-text');
    
    // Clear styles
    card.className = 'decision-card';
    badge.className = 'decision-badge';
    
    const idx = AppState.paging.currentStepIdx;
    if (idx === -1) {
        badge.innerText = '-';
        title.innerText = 'Awaiting Simulation Start';
        desc.innerText = 'Select a reference string and click Play or Next Step to begin the memory simulation.';
        return;
    }
    
    const stepData = AppState.paging.steps[idx];
    if (stepData.isHit) {
        card.classList.add('hit-card');
        badge.classList.add('hit-badge');
        badge.innerText = 'HIT';
        title.innerText = `Step ${idx + 1}: Requested Page ${stepData.page}`;
    } else {
        card.classList.add('fault-card');
        badge.classList.add('fault-badge');
        badge.innerText = 'FAULT';
        if (stepData.evictedPage === null) {
            title.innerText = `Step ${idx + 1}: Page Fault (Initial Load)`;
        } else {
            title.innerText = `Step ${idx + 1}: Page Fault (Eviction)`;
        }
    }
    
    desc.innerText = stepData.explanation;
}

/* 
   ==========================================================================
   Segmentation Logic
   ========================================================================== 
*/

function initSegmentationSimulator() {
    // Memory size selection change
    document.getElementById('seg-memory-size').addEventListener('change', (e) => {
        const newSize = parseInt(e.target.value);
        AppState.segmentation.totalSize = newSize;
        resetSegmentation();
    });

    // Policy selector
    document.getElementById('seg-fit-policy').addEventListener('change', (e) => {
        AppState.segmentation.policy = e.target.value;
    });

    // Add Segment Form
    document.getElementById('add-segment-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const nameInput = document.getElementById('seg-name-input');
        const sizeInput = document.getElementById('seg-size-input');
        
        allocateSegment(nameInput.value.trim(), parseInt(sizeInput.value));
        
        // Reset form name
        nameInput.value = '';
    });

    // Compact button
    document.getElementById('btn-compact-mem').addEventListener('click', compactMemory);
    
    // Clear button
    document.getElementById('btn-clear-segments').addEventListener('click', resetSegmentation);

    resetSegmentation();
}

function resetSegmentation() {
    const segState = AppState.segmentation;
    segState.blocks = [
        { base: 0, limit: segState.totalSize, status: 'free', name: null, classIndex: -1 }
    ];
    segState.allocatedSegments = [];
    segState.segmentColorCounter = 0;
    
    updateSegmentationUI();
}

function allocateSegment(name, size) {
    const segState = AppState.segmentation;
    
    // Check if segment name already exists
    const exists = segState.blocks.some(b => b.status === 'allocated' && b.name.toLowerCase() === name.toLowerCase());
    if (exists) {
        alert(`A segment with name "${name}" is already allocated in memory!`);
        return;
    }

    if (size > segState.totalSize) {
        alert(`Cannot allocate segment of size ${size} KB. Total memory limit is ${segState.totalSize} KB.`);
        return;
    }

    // Filter free blocks
    let freeBlocks = segState.blocks.filter(b => b.status === 'free' && b.limit >= size);
    
    if (freeBlocks.length === 0) {
        alert(`Allocation Failure: Out of Contiguous Memory! No free hole is large enough to allocate ${size} KB. Try running Memory Compaction!`);
        return;
    }

    // Apply allocation policy to find the chosen free block
    let chosenBlock = null;
    
    if (segState.policy === 'first-fit') {
        // First block from left to right that matches
        chosenBlock = freeBlocks[0];
    } else if (segState.policy === 'best-fit') {
        // Free block that fits and minimizes leftover space
        chosenBlock = freeBlocks.reduce((best, current) => {
            return (current.limit < best.limit) ? current : best;
        }, freeBlocks[0]);
    } else if (segState.policy === 'worst-fit') {
        // Free block that fits and maximizes leftover space
        chosenBlock = freeBlocks.reduce((worst, current) => {
            return (current.limit > worst.limit) ? current : worst;
        }, freeBlocks[0]);
    }

    if (!chosenBlock) return;

    // Find block index in master list
    const masterIdx = segState.blocks.indexOf(chosenBlock);
    
    // Assign color class sequence index (0-5 cycling)
    const colorIdx = segState.segmentColorCounter % 6;
    segState.segmentColorCounter++;

    // Split block or assign entirely
    if (chosenBlock.limit === size) {
        chosenBlock.status = 'allocated';
        chosenBlock.name = name;
        chosenBlock.classIndex = colorIdx;
    } else {
        // Split free block: [allocated segment] [free leftover]
        const allocatedPart = {
            base: chosenBlock.base,
            limit: size,
            status: 'allocated',
            name: name,
            classIndex: colorIdx
        };
        
        const freePart = {
            base: chosenBlock.base + size,
            limit: chosenBlock.limit - size,
            status: 'free',
            name: null,
            classIndex: -1
        };
        
        // Replace chosen block in list with the split components
        segState.blocks.splice(masterIdx, 1, allocatedPart, freePart);
    }

    updateSegmentationUI();
}

function deallocateSegment(name) {
    const segState = AppState.segmentation;
    const block = segState.blocks.find(b => b.status === 'allocated' && b.name === name);
    if (!block) return;

    block.status = 'free';
    block.name = null;
    block.classIndex = -1;

    // Merge adjacent free blocks (coalescing)
    for (let i = 0; i < segState.blocks.length - 1; i++) {
        const current = segState.blocks[i];
        const next = segState.blocks[i + 1];
        
        if (current.status === 'free' && next.status === 'free') {
            current.limit += next.limit;
            segState.blocks.splice(i + 1, 1);
            i--; // Regress step to check next combination
        }
    }

    updateSegmentationUI();
}

function compactMemory() {
    const segState = AppState.segmentation;
    
    // Filter out allocated blocks and free blocks
    const allocatedBlocks = segState.blocks.filter(b => b.status === 'allocated');
    
    if (allocatedBlocks.length === 0) {
        alert("Memory is already empty. No compaction needed.");
        return;
    }

    let nextBase = 0;
    const compactedList = [];

    // Re-pack allocated blocks back-to-back starting at base 0
    allocatedBlocks.forEach(block => {
        compactedList.push({
            base: nextBase,
            limit: block.limit,
            status: 'allocated',
            name: block.name,
            classIndex: block.classIndex
        });
        nextBase += block.limit;
    });

    // Create single combined free space at end
    const totalAllocatedSize = nextBase;
    const leftoverFreeSize = segState.totalSize - totalAllocatedSize;
    
    if (leftoverFreeSize > 0) {
        compactedList.push({
            base: totalAllocatedSize,
            limit: leftoverFreeSize,
            status: 'free',
            name: null,
            classIndex: -1
        });
    }

    // Apply state change
    segState.blocks = compactedList;
    
    updateSegmentationUI();
}

function updateSegmentationUI() {
    const segState = AppState.segmentation;
    
    // Calculate stats
    let totalAllocated = 0;
    let totalFree = 0;
    let freeHolesCount = 0;
    let largestFreeHole = 0;

    segState.blocks.forEach(b => {
        if (b.status === 'allocated') {
            totalAllocated += b.limit;
        } else {
            totalFree += b.limit;
            freeHolesCount++;
            if (b.limit > largestFreeHole) {
                largestFreeHole = b.limit;
            }
        }
    });

    // External Fragmentation calculation
    // Dynamic formula: total free space except the largest contiguous hole
    let extFragRatio = 0;
    if (freeHolesCount > 1) {
        const fragmentedFree = totalFree - largestFreeHole;
        extFragRatio = (fragmentedFree / segState.totalSize) * 100;
    }
    
    // Render Stats values
    document.getElementById('stat-seg-allocated').innerText = `${totalAllocated} KB`;
    document.getElementById('stat-seg-free').innerText = `${totalFree} KB`;
    document.getElementById('stat-seg-holes').innerText = freeHolesCount;
    document.getElementById('stat-seg-frag').innerText = `${extFragRatio.toFixed(1)}%`;

    // Render Memory Map Visual Bar
    renderPhysicalMemoryMap();

    // Render Table Rows
    renderSegmentTable();
}

function renderPhysicalMemoryMap() {
    const container = document.getElementById('physical-memory-map');
    container.innerHTML = '';
    
    const segState = AppState.segmentation;
    
    // Set midpoint and endpoint labels
    document.getElementById('mem-map-midpoint').innerText = `${segState.totalSize / 2} KB`;
    document.getElementById('mem-map-endpoint').innerText = `${segState.totalSize} KB`;

    segState.blocks.forEach(block => {
        const element = document.createElement('div');
        element.className = 'memory-block';
        
        // Percent width based on limit size
        const percentWidth = (block.limit / segState.totalSize) * 100;
        element.style.flex = `0 0 ${percentWidth}%`;

        // Inner label formatting
        const label = document.createElement('div');
        label.className = 'block-label';
        
        const sub = document.createElement('div');
        sub.className = 'block-sub';

        if (block.status === 'allocated') {
            element.classList.add('block-allocated', `segment-idx-${block.classIndex}`);
            label.innerText = block.name;
            sub.innerText = `${block.limit} KB [${block.base}-${block.base + block.limit}]`;
            
            // Clicking allocated segment provides quick options or double check deallocate
            element.addEventListener('click', () => {
                if (confirm(`Deallocate Segment "${block.name}"?`)) {
                    deallocateSegment(block.name);
                }
            });
            element.setAttribute('title', `Click to deallocate ${block.name}`);
        } else {
            element.classList.add('block-free');
            label.innerText = 'Free Hole';
            sub.innerText = `${block.limit} KB [${block.base}-${block.base + block.limit}]`;
            element.setAttribute('title', `Free Memory Hole (${block.limit} KB)`);
        }

        element.appendChild(label);
        element.appendChild(sub);
        container.appendChild(element);
    });
}

function renderSegmentTable() {
    const tbody = document.querySelector('#segment-table tbody');
    tbody.innerHTML = '';
    
    const segState = AppState.segmentation;
    const allocatedBlocks = segState.blocks.filter(b => b.status === 'allocated');

    if (allocatedBlocks.length === 0) {
        tbody.innerHTML = `
            <tr id="empty-table-row">
                <td colspan="5" class="placeholder-text" style="text-align: center; padding: 20px;">No segments allocated. Add a segment to begin.</td>
            </tr>
        `;
        return;
    }

    allocatedBlocks.forEach(block => {
        const tr = document.createElement('tr');
        
        tr.innerHTML = `
            <td><strong>${block.name}</strong></td>
            <td>${block.limit} KB</td>
            <td><code style="font-family: var(--font-mono);">${block.base} KB</code></td>
            <td><span class="badge-status allocated">Allocated</span></td>
            <td>
                <button class="btn btn-danger-outline btn-sm deallocate-btn" data-name="${block.name}">Deallocate</button>
            </td>
        `;

        // Wire button event
        tr.querySelector('.deallocate-btn').addEventListener('click', () => {
            deallocateSegment(block.name);
        });

        tbody.appendChild(tr);
    });
}

/* 
   ==========================================================================
   Benchmark Suite & SVG Rendering
   ========================================================================== 
*/

function initBenchmarkLab() {
    // Number buttons for Frame configuration
    document.getElementById('comp-frame-dec').addEventListener('click', () => {
        const input = document.getElementById('comp-frame-size');
        let val = parseInt(input.value);
        if (val > 2) {
            input.value = --val;
            AppState.benchmark.frameSize = val;
            runBenchmark();
        }
    });
    
    document.getElementById('comp-frame-inc').addEventListener('click', () => {
        const input = document.getElementById('comp-frame-size');
        let val = parseInt(input.value);
        if (val < 8) {
            input.value = ++val;
            AppState.benchmark.frameSize = val;
            runBenchmark();
        }
    });

    // Custom string input
    document.getElementById('comp-ref-string').addEventListener('input', (e) => {
        const val = e.target.value;
        const parts = val.split(/[\s,]+/);
        const pages = parts
            .map(p => parseInt(p.trim()))
            .filter(num => !isNaN(num) && num >= 0 && num <= 99);
        
        if (pages.length > 0) {
            AppState.benchmark.referenceString = pages;
        }
    });

    // Run Button
    document.getElementById('btn-run-benchmark').addEventListener('click', runBenchmark);

    // Preset buttons inside benchmark tab
    document.querySelectorAll('.comp-preset').forEach(btn => {
        btn.addEventListener('click', () => {
            const presetType = btn.getAttribute('data-preset');
            loadBenchmarkPreset(presetType);
        });
    });
}

function loadBenchmarkPreset(presetType) {
    let pages = [];
    if (presetType === 'textbook') {
        pages = [...WORKLOAD_PRESETS.textbook];
    } else if (presetType === 'temporal') {
        pages = [...WORKLOAD_PRESETS.temporal];
    } else if (presetType === 'spatial') {
        pages = [...WORKLOAD_PRESETS.spatial];
    } else if (presetType === 'random') {
        const len = 18;
        for (let i = 0; i < len; i++) {
            pages.push(Math.floor(Math.random() * 10));
        }
    }
    
    AppState.benchmark.referenceString = pages;
    document.getElementById('comp-ref-string').value = pages.join(', ');
    runBenchmark();
}

function runBenchmark() {
    const frameSize = AppState.benchmark.frameSize;
    const pages = AppState.benchmark.referenceString;

    // Run simulations in background
    const fifoTrace = simulateFIFO(pages, frameSize);
    const lruTrace = simulateLRU(pages, frameSize);
    const optTrace = simulateOptimal(pages, frameSize);

    const fifoFinal = fifoTrace[fifoTrace.length - 1];
    const lruFinal = lruTrace[lruTrace.length - 1];
    const optFinal = optTrace[optTrace.length - 1];

    const results = {
        FIFO: {
            faults: fifoFinal.stats.faults,
            hits: fifoFinal.stats.hits,
            ratio: fifoFinal.stats.ratio,
            trace: fifoTrace
        },
        LRU: {
            faults: lruFinal.stats.faults,
            hits: lruFinal.stats.hits,
            ratio: lruFinal.stats.ratio,
            trace: lruTrace
        },
        OPTIMAL: {
            faults: optFinal.stats.faults,
            hits: optFinal.stats.hits,
            ratio: optFinal.stats.ratio,
            trace: optTrace
        }
    };

    AppState.benchmark.results = results;

    // Populate scorecard table
    populateScorecardTable(results);

    // Draw custom SVG charts
    drawPageFaultsBarChart(results);
    drawHitRatioLineChart(results);

    // Dynamic educational insights compilation
    generateBenchmarkInsights(results, pages.length, frameSize);
}

function populateScorecardTable(results) {
    // Sort to determine ranks
    const sortedAlgos = Object.keys(results).sort((a, b) => results[a].faults - results[b].faults);
    
    // Clear winner classes
    const rows = document.querySelectorAll('#comparison-stats-table tbody tr');
    rows.forEach(row => {
        row.classList.remove('winner-row');
        const algo = row.getAttribute('data-algo');
        const data = results[algo];
        const rank = sortedAlgos.indexOf(algo) + 1;
        
        const cells = row.querySelectorAll('td');
        cells[1].innerText = data.trace.length;
        cells[2].innerText = data.faults;
        cells[3].innerText = data.hits;
        cells[4].innerText = data.ratio;
        
        // Rank Badge
        cells[5].innerHTML = `<span class="rank-badge rank-${rank}">Rank ${rank}</span>`;

        if (rank === 1) {
            row.classList.add('winner-row');
        }
    });
}

/**
 * Draws a beautiful animated custom SVG bar chart for page fault counts
 */
function drawPageFaultsBarChart(results) {
    const svg = document.getElementById('svg-faults-bar');
    svg.innerHTML = ''; // Clear prior drawings
    
    const algos = ['FIFO', 'LRU', 'OPTIMAL'];
    const faults = algos.map(a => results[a].faults);
    
    // Max faults height reference, ensure division safety
    const maxFaults = Math.max(...faults, 1);
    
    const svgWidth = 400;
    const svgHeight = 200;
    const bottomPadding = 40;
    const topPadding = 20;
    const chartHeight = svgHeight - bottomPadding - topPadding;
    
    const barWidth = 60;
    const colSpacing = (svgWidth - (barWidth * algos.length)) / (algos.length + 1);

    // Render Grid Lines
    const gridLines = 4;
    for (let i = 0; i <= gridLines; i++) {
        const yVal = topPadding + (chartHeight / gridLines) * i;
        const faultLabel = Math.round(maxFaults - (maxFaults / gridLines) * i);
        
        // Line element
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", "35");
        line.setAttribute("y1", yVal);
        line.setAttribute("x2", svgWidth - 10);
        line.setAttribute("y2", yVal);
        line.setAttribute("stroke", "rgba(255, 255, 255, 0.05)");
        line.setAttribute("stroke-width", "1");
        svg.appendChild(line);

        // Label element
        const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
        label.setAttribute("x", "10");
        label.setAttribute("y", yVal + 4);
        label.setAttribute("fill", "#9ca3af");
        label.setAttribute("font-size", "10");
        label.setAttribute("font-family", "var(--font-mono)");
        label.textContent = faultLabel;
        svg.appendChild(label);
    }

    // Render Bars
    algos.forEach((algo, idx) => {
        const val = results[algo].faults;
        const normHeight = (val / maxFaults) * chartHeight;
        
        const x = colSpacing + idx * (barWidth + colSpacing);
        const y = svgHeight - bottomPadding - normHeight;

        // Bar container/group for hover animations
        const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
        
        // Define color gradient
        let gradientColorStart = '#4facfe';
        let gradientColorEnd = '#00f2fe';
        if (algo === 'LRU') {
            gradientColorStart = '#8b5cf6';
            gradientColorEnd = '#d946ef';
        } else if (algo === 'OPTIMAL') {
            gradientColorStart = '#10b981';
            gradientColorEnd = '#059669';
        }

        // Create SVG linearGradient element dynamically inside defs if possible
        let defs = svg.querySelector('defs');
        if (!defs) {
            defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
            svg.appendChild(defs);
        }
        
        const gradId = `grad-fault-${algo}`;
        const grad = document.createElementNS("http://www.w3.org/2000/svg", "linearGradient");
        grad.setAttribute("id", gradId);
        grad.setAttribute("x1", "0%");
        grad.setAttribute("y1", "100%");
        grad.setAttribute("x2", "0%");
        grad.setAttribute("y2", "0%");
        
        const stop1 = document.createElementNS("http://www.w3.org/2000/svg", "stop");
        stop1.setAttribute("offset", "0%");
        stop1.setAttribute("stop-color", gradientColorStart);
        
        const stop2 = document.createElementNS("http://www.w3.org/2000/svg", "stop");
        stop2.setAttribute("offset", "100%");
        stop2.setAttribute("stop-color", gradientColorEnd);
        
        grad.appendChild(stop1);
        grad.appendChild(stop2);
        defs.appendChild(grad);

        // Bar Rectangle
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", x);
        rect.setAttribute("y", y);
        rect.setAttribute("width", barWidth);
        rect.setAttribute("height", normHeight);
        rect.setAttribute("rx", "6");
        rect.setAttribute("fill", `url(#${gradId})`);
        
        // Animate bar entry height
        const anim = document.createElementNS("http://www.w3.org/2000/svg", "animate");
        anim.setAttribute("attributeName", "height");
        anim.setAttribute("from", "0");
        anim.setAttribute("to", normHeight);
        anim.setAttribute("dur", "0.5s");
        anim.setAttribute("fill", "freeze");
        rect.appendChild(anim);

        const animY = document.createElementNS("http://www.w3.org/2000/svg", "animate");
        animY.setAttribute("attributeName", "y");
        animY.setAttribute("from", svgHeight - bottomPadding);
        animY.setAttribute("to", y);
        animY.setAttribute("dur", "0.5s");
        animY.setAttribute("fill", "freeze");
        rect.appendChild(animY);

        group.appendChild(rect);

        // Text value above bar
        const valText = document.createElementNS("http://www.w3.org/2000/svg", "text");
        valText.setAttribute("x", x + barWidth/2);
        valText.setAttribute("y", y - 6);
        valText.setAttribute("text-anchor", "middle");
        valText.setAttribute("fill", "#ffffff");
        valText.setAttribute("font-weight", "bold");
        valText.setAttribute("font-size", "11");
        valText.setAttribute("font-family", "var(--font-sans)");
        valText.textContent = val;
        group.appendChild(valText);

        // Text label below bar
        const labelText = document.createElementNS("http://www.w3.org/2000/svg", "text");
        labelText.setAttribute("x", x + barWidth/2);
        labelText.setAttribute("y", svgHeight - bottomPadding + 18);
        labelText.setAttribute("text-anchor", "middle");
        labelText.setAttribute("fill", "#9ca3af");
        labelText.setAttribute("font-weight", "600");
        labelText.setAttribute("font-size", "11");
        labelText.setAttribute("font-family", "var(--font-sans)");
        labelText.textContent = algo;
        group.appendChild(labelText);

        svg.appendChild(group);
    });
}

/**
 * Draws a beautiful custom SVG line graph comparing the cumulative hit ratio over time
 */
function drawHitRatioLineChart(results) {
    const svg = document.getElementById('svg-ratio-line');
    svg.innerHTML = ''; // Clear prior drawings

    const algos = ['FIFO', 'LRU', 'OPTIMAL'];
    const totalRefs = results.FIFO.trace.length;
    
    if (totalRefs === 0) return;

    const svgWidth = 400;
    const svgHeight = 200;
    const paddingLeft = 35;
    const paddingRight = 15;
    const paddingTop = 20;
    const paddingBottom = 25;
    
    const chartWidth = svgWidth - paddingLeft - paddingRight;
    const chartHeight = svgHeight - paddingTop - paddingBottom;

    // Render Grid Lines for Hit Ratio (0% to 100%)
    const grids = 4;
    for (let i = 0; i <= grids; i++) {
        const yVal = paddingTop + (chartHeight / grids) * i;
        const ratioLabel = 100 - (100 / grids) * i + '%';
        
        // Line element
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", paddingLeft);
        line.setAttribute("y1", yVal);
        line.setAttribute("x2", svgWidth - paddingRight);
        line.setAttribute("y2", yVal);
        line.setAttribute("stroke", "rgba(255, 255, 255, 0.05)");
        line.setAttribute("stroke-width", "1");
        svg.appendChild(line);

        // Label
        const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
        label.setAttribute("x", "8");
        label.setAttribute("y", yVal + 3);
        label.setAttribute("fill", "#9ca3af");
        label.setAttribute("font-size", "9");
        label.setAttribute("font-family", "var(--font-mono)");
        label.textContent = ratioLabel;
        svg.appendChild(label);
    }

    // Colors mapping
    const algoColors = {
        FIFO: '#00f2fe',
        LRU: '#8b5cf6',
        OPTIMAL: '#10b981'
    };

    // Plot lines for each algorithm
    algos.forEach(algo => {
        const trace = results[algo].trace;
        const points = [];

        trace.forEach((step, sIdx) => {
            // Parse hit ratio percentage value
            const ratioVal = parseFloat(step.stats.ratio);
            
            // X maps to progress through reference list
            // Y maps to hit ratio (100% at top, 0% at bottom)
            const x = paddingLeft + (sIdx / (totalRefs - 1)) * chartWidth;
            const y = paddingTop + chartHeight - (ratioVal / 100) * chartHeight;
            points.push(`${x},${y}`);
        });

        // Path representation
        const pathData = `M ${points.join(' L ')}`;
        
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", pathData);
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", algoColors[algo]);
        path.setAttribute("stroke-width", "2.5");
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-linejoin", "round");
        
        // Add animated drawing stroke effect
        const totalLength = 1000; // Large estimate for animation dasharray
        path.setAttribute("stroke-dasharray", totalLength);
        path.setAttribute("stroke-dashoffset", totalLength);
        
        const anim = document.createElementNS("http://www.w3.org/2000/svg", "animate");
        anim.setAttribute("attributeName", "stroke-dashoffset");
        anim.setAttribute("from", totalLength);
        anim.setAttribute("to", "0");
        anim.setAttribute("dur", "0.8s");
        anim.setAttribute("fill", "freeze");
        path.appendChild(anim);
        
        svg.appendChild(path);

        // Add a small legend bullet at the end of the line
        if (points.length > 0) {
            const lastPoint = points[points.length - 1].split(',');
            const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            circle.setAttribute("cx", lastPoint[0]);
            circle.setAttribute("cy", lastPoint[1]);
            circle.setAttribute("r", "4");
            circle.setAttribute("fill", algoColors[algo]);
            circle.setAttribute("stroke", "#ffffff");
            circle.setAttribute("stroke-width", "1");
            svg.appendChild(circle);
        }
    });

    // Simple X Axis bottom labels
    const stepLabel1 = document.createElementNS("http://www.w3.org/2000/svg", "text");
    stepLabel1.setAttribute("x", paddingLeft);
    stepLabel1.setAttribute("y", svgHeight - 8);
    stepLabel1.setAttribute("fill", "#9ca3af");
    stepLabel1.setAttribute("font-size", "9");
    stepLabel1.setAttribute("font-family", "var(--font-sans)");
    stepLabel1.textContent = "Start";
    svg.appendChild(stepLabel1);

    const stepLabel2 = document.createElementNS("http://www.w3.org/2000/svg", "text");
    stepLabel2.setAttribute("x", svgWidth - paddingRight);
    stepLabel2.setAttribute("y", svgHeight - 8);
    stepLabel2.setAttribute("text-anchor", "end");
    stepLabel2.setAttribute("fill", "#9ca3af");
    stepLabel2.setAttribute("font-size", "9");
    stepLabel2.setAttribute("font-family", "var(--font-sans)");
    stepLabel2.textContent = "Finish";
    svg.appendChild(stepLabel2);
}

/**
 * Compiles dynamic diagnostics explaining behavior details
 */
function generateBenchmarkInsights(results, totalRefs, frameSize) {
    const insightText = document.getElementById('benchmark-insight-text');
    
    const fifoF = results.FIFO.faults;
    const lruF = results.LRU.faults;
    const optF = results.OPTIMAL.faults;

    let diagnosis = `Comparing algorithms using <strong>${frameSize} frames</strong> on a sequence of <strong>${totalRefs} accesses</strong>:<br><br>`;
    
    // Check for Belady's Anomaly or relative rankings
    if (optF === lruF && lruF === fifoF) {
        diagnosis += `All algorithms performed identically with <strong>${fifoF} faults</strong>. This often occurs in highly sequential or short strings where no pattern adjustments can avoid initial frame filling.`;
    } else {
        diagnosis += `The **Optimal Replacement** algorithm achieved the minimum possible limit of **${optF} faults** (Hit Ratio: ${results.OPTIMAL.ratio}) because it uses future lookahead. <br><br>`;
        
        if (lruF < fifoF) {
            diagnosis += `**LRU** outperformed **FIFO** (${lruF} vs ${fifoF} faults). This indicates strong *temporal locality* in your reference sequence — pages accessed recently have a higher likelihood of being requested again shortly, which LRU exploits by keeping 'hot' pages loaded.`;
        } else if (fifoF < lruF) {
            diagnosis += `**FIFO** surprisingly outperformed **LRU** (${fifoF} vs ${lruF} faults). This usually indicates a cyclic or looping access pattern (like sequential looping scans) where the MRU/LRU stack behavior works counter-productively to the cyclical page reuse.`;
        } else {
            diagnosis += `**LRU and FIFO** tied at **${lruF} faults**. Both algorithms handled evictions with equal success, though their internal replacement order differed step-by-step.`;
        }
    }

    // Check for Belady's anomaly possibility (educational bonus)
    diagnosis += `<br><br><strong>Educational Note:</strong> FIFO is subject to <em>Belady's Anomaly</em>, where increasing the number of physical frames can paradoxically increase page faults. LRU and Optimal are "Stack Algorithms" and are mathematically immune to this anomaly.`;

    insightText.innerHTML = diagnosis;
}

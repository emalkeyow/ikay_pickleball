// Tutorial, Kitchen Coach, audience, music, pop-ups, ranks and paddles.
// Loads after script.js and plugs into its "hooks".

// ---------- helpers ----------
function makeEl(tag, id, html, parent) {
    const el = document.createElement(tag);
    el.id = id;
    el.innerHTML = html;
    (parent || gamePageEl).appendChild(el);
    return el;
}

// The coach is a friendly pickle with a cap.
const PICKLE_SVG = `
<svg viewBox="0 0 100 130" aria-hidden="true">
    <ellipse cx="50" cy="75" rx="32" ry="50" fill="#5fbf4a"/>
    <circle cx="33" cy="98" r="4" fill="#3f9a33"/><circle cx="68" cy="106" r="3" fill="#3f9a33"/>
    <circle cx="70" cy="50" r="3" fill="#3f9a33"/>
    <path d="M22 42 Q50 4 78 42 Z" fill="#ff4757"/>
    <rect x="56" y="36" width="36" height="8" rx="4" fill="#ff4757"/>
    <circle cx="39" cy="62" r="9" fill="#fff"/><circle cx="62" cy="62" r="9" fill="#fff"/>
    <circle cx="41" cy="63" r="4" fill="#141a29"/><circle cx="60" cy="63" r="4" fill="#141a29"/>
    <path d="M36 82 Q50 96 65 82" stroke="#141a29" stroke-width="4" fill="none" stroke-linecap="round"/>
</svg>`;

// ---------- Kitchen Coach ----------
const coachEl = makeEl('div', 'coach-card', `
    <div class="pickle">${PICKLE_SVG}</div>
    <div class="coach-text">
        <span class="coach-tag">KITCHEN COACH</span>
        <h3 id="coach-title"></h3>
        <p id="coach-body"></p>
        <button id="coach-ok" class="btn btn-secondary">Got it! (Enter)</button>
    </div>`);

const coach = { enabled: true, open: false, delay: 0, lesson: null };

// A red patch on the court that shows where the rule applies.
const coachZone = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.5, depthWrite: false })
);
coachZone.rotation.x = -Math.PI / 2;
coachZone.visible = false;
scene.add(coachZone);

function showZone(x, z, width, length) {
    coachZone.position.set(x, 0.045, z);
    coachZone.scale.set(width, length, 1);
    coachZone.visible = true;
}

// Returns a lesson for rule faults, or null for ordinary misses.
function lessonFor(winnerId, reason) {
    const loser = winnerId === 1 ? 2 : 1;
    const end = loser === 1 ? 1 : -1;     // +z is player 1's end
    const who = nameOf(loser);
    const kitchen = () => showZone(0, end * KITCHEN_LINE_Z / 2, COURT_WIDTH, KITCHEN_LINE_Z);

    if (reason.startsWith('Two-bounce')) {
        return {
            title: 'Let it bounce!',
            body: `${who} hit the ball in the air too early. The serve must bounce once, and so must the return.`,
            zone: () => showZone(0, end * HALF_LENGTH / 2, COURT_WIDTH, HALF_LENGTH)
        };
    }
    if (reason.includes('stepped in')) {
        return {
            title: 'Watch your feet!',
            body: `After hitting the ball in the air, ${who} moved into the kitchen. Stay out until you have your balance.`,
            zone: kitchen
        };
    }
    if (reason.startsWith('Kitchen')) {
        return {
            title: 'Out of the kitchen!',
            body: `${who} hit the ball in the air while standing in the kitchen. Let it bounce first, or step back.`,
            zone: kitchen
        };
    }
    if (reason.startsWith('Serve fault')) {
        const boxX = -Math.sign(getServeSideX(winnerId === gameState.server ? loser : gameState.server));
        const length = HALF_LENGTH - KITCHEN_LINE_Z;
        return {
            title: 'Serve diagonally!',
            body: 'A serve must land in the box across from you, past the kitchen line.',
            zone: () => showZone(boxX * COURT_WIDTH / 4, -end * (KITCHEN_LINE_Z + length / 2), COURT_WIDTH / 2, length)
        };
    }
    return null;
}

function openCoach(lesson) {
    coach.open = true;
    clearInputKeys();
    document.getElementById('coach-title').textContent = lesson.title;
    document.getElementById('coach-body').textContent = lesson.body;
    lesson.zone();
    coachEl.classList.add('show');
}

function closeCoach() {
    coach.open = false;
    coach.lesson = null;
    coachZone.visible = false;
    coachEl.classList.remove('show');
    clearInputKeys();
}

document.getElementById('coach-ok').addEventListener('click', (e) => {
    e.currentTarget.blur();
    closeCoach();
});

// ---------- pop-ups ----------
const popupEl = makeEl('div', 'popup', '');

function popup(text, color) {
    popupEl.textContent = text;
    popupEl.style.color = color || '#ffeaa7';
    popupEl.classList.remove('show');
    void popupEl.offsetWidth;          // restart the animation
    popupEl.classList.add('show');
}

// ---------- audience ----------
const crowd = { people: [], cheerTimer: 0, time: 0 };

(function buildCrowd() {
    const standMat = new THREE.MeshLambertMaterial({ color: 0xb08968 });
    const bodyGeo = new THREE.CylinderGeometry(0.16, 0.24, 0.45, 8);
    const headGeo = new THREE.SphereGeometry(0.19, 10, 8);
    const shirts = [0xff6b6b, 0xffd93d, 0x6bcb77, 0x4d96ff, 0xc77dff, 0xff9f45]
        .map((color) => new THREE.MeshLambertMaterial({ color }));
    const skins = [0xffdbac, 0xe0ac69, 0xc68642, 0x8d5524]
        .map((color) => new THREE.MeshLambertMaterial({ color }));

    [-1, 1].forEach((side) => {
        for (let row = 0; row < 3; row++) {
            const x = side * (5.3 + row * 0.75);
            const height = 0.25 + row * 0.35;

            const step = new THREE.Mesh(new THREE.BoxGeometry(0.75, height, 10.4), standMat);
            step.position.set(x, height / 2, 0);
            step.receiveShadow = true;
            scene.add(step);

            for (let seat = 0; seat < 12; seat++) {
                const person = new THREE.Group();
                const body = new THREE.Mesh(bodyGeo, shirts[Math.floor(Math.random() * shirts.length)]);
                body.position.y = 0.22;
                const head = new THREE.Mesh(headGeo, skins[Math.floor(Math.random() * skins.length)]);
                head.position.y = 0.6;
                person.add(body, head);
                person.position.set(x, height, -4.8 + seat * 0.87 + (Math.random() - 0.5) * 0.2);
                scene.add(person);
                crowd.people.push({ mesh: person, base: height, phase: Math.random() * 6.28 });
            }
        }
    });
})();

function updateCrowd(dt) {
    crowd.time += dt;
    crowd.cheerTimer = Math.max(0, crowd.cheerTimer - dt);
    const excited = crowd.cheerTimer > 0;
    crowd.people.forEach((p) => {
        const wave = Math.sin(crowd.time * (excited ? 11 : 2) + p.phase);
        p.mesh.position.y = p.base + (excited ? Math.abs(wave) * 0.32 : wave * 0.02);
    });
}

// ---------- sound: cheering and music (made in the browser, no files needed) ----------
let musicVolume = 0.4;

function crowdCheerSound(strength) {
    const ctx = ensureAudioContext();
    if (!ctx || audioState.muted) return;
    const volume = 0.12 * strength * audioState.master * audioState.sfx;
    if (volume <= 0.0005) return;

    const length = 1.4;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
}

// An original, bouncy eight-beat loop.
const MELODY = [523, 0, 659, 784, 880, 784, 659, 0, 587, 0, 698, 880, 784, 659, 587, 0];
const BASS = [131, 131, 175, 175, 147, 147, 196, 196];
const music = { step: 0, nextTime: 0 };

function musicNote(ctx, freq, when, length, type, level) {
    const volume = level * musicVolume * audioState.master;
    if (!freq || volume <= 0.0005) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, when + length);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(when);
    osc.stop(when + length + 0.02);
}

setInterval(() => {
    const ctx = audioState.ctx;     // exists only after the player has clicked or pressed something
    if (!ctx || audioState.muted || ctx.state !== 'running' || document.hidden) return;
    const beat = 0.24;
    if (music.nextTime < ctx.currentTime) music.nextTime = ctx.currentTime + 0.05;
    while (music.nextTime < ctx.currentTime + 0.3) {
        musicNote(ctx, MELODY[music.step % MELODY.length], music.nextTime, beat * 0.9, 'triangle', 0.07);
        if (music.step % 2 === 0) {
            musicNote(ctx, BASS[(music.step / 2) % BASS.length], music.nextTime, beat * 1.6, 'sine', 0.11);
        }
        music.step = (music.step + 1) % 16;
        music.nextTime += beat;
    }
}, 100);

bindSlider('music-vol', 'music-vol-val', (val) => { musicVolume = val; });

// ---------- tutorial ----------
const tutorialEl = makeEl('div', 'tutorial-card', `
    <div class="pickle">${PICKLE_SVG}</div>
    <div class="coach-text">
        <span class="coach-tag" id="tutorial-step"></span>
        <h3 id="tutorial-title"></h3>
        <p id="tutorial-body"></p>
        <p id="tutorial-note"></p>
    </div>
    <button id="tutorial-exit" class="chip-btn">Exit tutorial</button>`);

const LESSONS = [
    { title: 'Move around', body: 'Use W, A, S and D to run.', type: 'move' },
    { title: 'Serve', body: 'Press Space. The serve flies diagonally into the other box.', type: 'serve' },
    { title: 'Let it bounce', body: 'The coach serves to you. Wait for one bounce, move close, then press Space.', type: 'return' },
    { title: 'Drop it in the kitchen', body: 'After the bounce, hold W while pressing Space to make a short, soft shot.', type: 'dink' },
    { title: 'Lob it high', body: 'After the bounce, hold the left Shift key and press Space.', type: 'lob' },
    { title: 'You are ready!', body: 'One more rule: no hitting the ball in the air while standing in the kitchen. Have fun!', type: 'done' }
];

const tutorial = { active: false, index: 0, wait: 0, next: 0, feed: 0, moved: 0, last: null,
    landedZ: null, lobbed: false, easyBefore: false };

function setNote(text) {
    document.getElementById('tutorial-note').textContent = text;
}

function beginLesson(index) {
    tutorial.index = index;
    tutorial.wait = 0;
    tutorial.moved = 0;
    tutorial.landedZ = null;
    tutorial.lobbed = false;
    const lesson = LESSONS[index];
    document.getElementById('tutorial-step').textContent = `LESSON ${index + 1} OF ${LESSONS.length}`;
    document.getElementById('tutorial-title').textContent = lesson.title;
    document.getElementById('tutorial-body').textContent = lesson.body;
    document.getElementById('tutorial-exit').textContent = lesson.type === 'done' ? 'Finish' : 'Exit tutorial';
    setNote('');
    resetRound();
}

// Puts the players and ball back for the current lesson.
function resetRound() {
    const type = LESSONS[tutorial.index].type;
    const fed = type === 'return' || type === 'dink' || type === 'lob';
    tutorial.landedZ = null;
    tutorial.lobbed = false;
    tutorial.feed = fed ? 1.6 : 0;
    setupServe(fed ? 2 : 1);
    if (type === 'move' || type === 'done') {
        // No rally in these lessons, so the player can run anywhere on their side.
        gameState.pointActive = false;
        gameState.isServeState = false;
        statusEl.textContent = 'Practice time!';
    }
    tutorial.last = { x: p1.mesh.position.x, z: p1.mesh.position.z };
}

function startTutorial() {
    ensureAudioContext();
    tutorial.easyBefore = gameState.easyRules;
    startGame(true);                   // this also clears any earlier tutorial
    tutorial.active = true;
    gameState.easyRules = false;
    document.body.classList.add('learning');
    beginLesson(0);
}

function stopTutorial() {
    if (!tutorial.active) return;
    tutorial.active = false;
    gameState.easyRules = tutorial.easyBefore;
    document.body.classList.remove('learning');
}

function updateTutorial(dt) {
    const type = LESSONS[tutorial.index].type;

    if (tutorial.wait > 0) {
        tutorial.wait -= dt;
        if (tutorial.wait <= 0) {
            if (tutorial.next !== tutorial.index) beginLesson(tutorial.next);
            else resetRound();
        }
        return;
    }
    if (type === 'move') {
        tutorial.moved += Math.hypot(p1.mesh.position.x - tutorial.last.x, p1.mesh.position.z - tutorial.last.z);
        tutorial.last = { x: p1.mesh.position.x, z: p1.mesh.position.z };
        if (tutorial.moved > 5) {
            setNote('Great moving!');
            tutorial.next = tutorial.index + 1;
            tutorial.wait = 1.2;
        }
    }
    if (tutorial.feed > 0) {
        tutorial.feed -= dt;
        if (tutorial.feed <= 0) {
            p2.cooldown = 0;
            triggerSwing(p2, 0, 0, false);
        }
    }
}

// The coach never returns the ball, so a good shot always ends as a point for player 1.
function judgeLesson(winnerId, reason) {
    const type = LESSONS[tutorial.index].type;
    let passed = winnerId === 1 && ballState.lastHitter === 1;
    let note = passed ? 'Nice shot!' : `Try again. ${reason}`;

    if (passed && type === 'dink' && !(Math.abs(tutorial.landedZ) <= KITCHEN_LINE_Z + 0.1)) {
        passed = false;
        note = isTouch
            ? 'Good hit, but too deep. Push the stick up while you tap HIT.'
            : 'Good hit, but too deep. Hold W while you press Space.';
    }
    if (passed && type === 'lob' && !tutorial.lobbed) {
        passed = false;
        note = isTouch ? 'Good hit! Now use the LOB button.' : 'Good hit! Now hold left Shift to lob it.';
    }
    if (type === 'move' || type === 'done') passed = false;

    setNote(type === 'move' || type === 'done' ? '' : note);
    if (passed) {
        popup('NICE SHOT!');
        crowd.cheerTimer = 1.4;
        crowdCheerSound(0.8);
    }
    tutorial.next = passed ? tutorial.index + 1 : tutorial.index;
    tutorial.wait = 1.8;
}

makeEl('button', 'how-to-btn', 'How to Play', document.querySelector('#main-menu-page .btn-group'))
    .className = 'btn btn-ghost';
document.getElementById('how-to-btn').addEventListener('click', (e) => {
    e.currentTarget.blur();
    closeNamePrompt();
    startTutorial();
});
document.getElementById('tutorial-exit').addEventListener('click', (e) => {
    e.currentTarget.blur();
    stopTutorial();
    setPage('menu');
});

bindChipGroup('coach-group', (btn) => { coach.enabled = btn.dataset.coach === 'on'; });

// ---------- hooks called by script.js ----------
hooks.hit = (player, isServe, isLob) => {
    if (tutorial.active) {
        if (player.id === 1) tutorial.lobbed = isLob;
        return;
    }
    const shots = ballState.shotCount;
    if (shots === 6 || shots === 12 || shots === 20) {
        popup(shots === 6 ? 'GREAT RALLY!' : shots === 12 ? 'WOW!' : 'UNSTOPPABLE!');
        crowd.cheerTimer = 1;
        crowdCheerSound(0.6);
    }
};

hooks.botIdle = () => tutorial.active;

hooks.bounce = (z) => {
    if (tutorial.active && ballState.lastHitter === 1) tutorial.landedZ = z;
};

// Return true to stop the normal scoring.
hooks.rallyEnd = (winnerId, reason) => {
    if (tutorial.active) {
        judgeLesson(winnerId, reason);
        return true;
    }
    const lesson = lessonFor(winnerId, reason);
    if (lesson) {
        if (coach.enabled) {
            coach.lesson = lesson;
            coach.delay = 0.45;       // a moment to see what happened
        }
    } else if (reason.startsWith('Double bounce') || reason.startsWith('Unreturned')) {
        popup('NICE SHOT!', winnerId === 1 ? '#ff6b81' : '#7bed9f');
    }
    crowd.cheerTimer = 1.6;
    crowdCheerSound(1);
    return false;
};

// Return true to freeze the game.
hooks.frame = (dt) => {
    updateCrowd(dt);
    if (coach.lesson && !coach.open) {
        coach.delay -= dt;
        if (coach.delay <= 0) openCoach(coach.lesson);
    }
    if (coach.open) return true;
    if (tutorial.active) updateTutorial(dt);
    return false;
};

// Return true when the key has been used up.
hooks.key = (e) => {
    if (!coach.open) return false;
    if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        closeCoach();
    }
    return true;
};

hooks.matchReset = () => {
    closeCoach();
    stopTutorial();
    popupEl.classList.remove('show');
};

hooks.page = (page) => {
    if (page === 'menu') {
        closeCoach();
        stopTutorial();
    }
};

// ---------- ranks, leaderboard and unlockable paddles ----------
// Progress is saved in this browser, one record for each player name.
const SAVE_KEY = 'ikayPickleball.players.v1';

const RANKS = [
    { name: 'Rookie', points: 0, paddle: 'Team', color: null },
    { name: 'Bronze', points: 40, paddle: 'Bronze', color: 0xcd7f32 },
    { name: 'Silver', points: 100, paddle: 'Silver', color: 0xdfe6e9 },
    { name: 'Gold', points: 200, paddle: 'Gold', color: 0xffc312 },
    { name: 'Champion', points: 350, paddle: 'Rainbow', color: 0xff4fd8 }
];
const WIN_POINTS = { easy: 10, medium: 20, hard: 30, versus: 15 };
const PLAY_POINTS = 2;     // for finishing a match, even after losing

let players = {};
try {
    players = JSON.parse(localStorage.getItem(SAVE_KEY)) || {};
} catch (err) {
    console.warn('Progress could not be loaded:', err);
}

function savePlayers() {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(players));
    } catch (err) {
        console.warn('Progress could not be saved:', err);
    }
}

function recordOf(name) {
    return Object.prototype.hasOwnProperty.call(players, name)
        ? players[name]
        : { points: 0, wins: 0, losses: 0, paddle: null };
}

function rankIndex(points) {
    let index = 0;
    RANKS.forEach((rank, i) => { if (points >= rank.points) index = i; });
    return index;
}

// The chosen paddle, or the best one unlocked.
function paddleOf(name) {
    const record = recordOf(name);
    const best = rankIndex(record.points);
    return record.paddle === null || record.paddle > best ? best : record.paddle;
}

const paddles = [p1, p2].map((player) => {
    const face = player.paddle.children.find((child) => child.geometry === paddleFaceGeo);
    const material = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.25 });
    return { player, face, material, index: 0 };
});

function wearPaddle(slot, index) {
    const paddle = paddles[slot];
    paddle.index = index;
    const { color } = RANKS[index];
    if (color === null) {
        paddle.face.material = paddle.player.accentMat;    // follows the team colour
        return;
    }
    paddle.material.color.setHex(color);
    paddle.material.emissive.setHex(color).multiplyScalar(0.25);
    paddle.face.material = paddle.material;
}

function wearMatchPaddles() {
    wearPaddle(0, paddleOf(customNames.p1));
    wearPaddle(1, gameState.p2IsBot ? 0 : paddleOf(customNames.p2));
}

// The Champion paddle slowly changes colour.
function shinePaddles() {
    paddles.forEach((paddle) => {
        if (paddle.index !== RANKS.length - 1) return;
        const hue = (crowd.time * 0.25) % 1;
        paddle.material.color.setHSL(hue, 0.9, 0.6);
        paddle.material.emissive.setHSL(hue, 0.9, 0.2);
    });
}

// Adds points after a whole match and returns a line for the winner banner.
function addResult(name, won, winPoints) {
    const record = recordOf(name);
    const before = rankIndex(record.points);
    const gained = (won ? winPoints : PLAY_POINTS) * gameState.gamesToWin;
    record.points += gained;
    if (won) record.wins += 1;
    else record.losses += 1;

    const after = rankIndex(record.points);
    let line = `${name}: +${gained} points, ${RANKS[after].name}`;
    if (after > before) {
        record.paddle = after;    // put the new paddle on straight away
        line += ` | NEW ${RANKS[after].paddle.toUpperCase()} PADDLE!`;
    }
    players[name] = record;
    return line;
}

const rankLineEl = document.createElement('p');
rankLineEl.id = 'winner-rank';
winnerSubEl.after(rankLineEl);

hooks.matchEnd = (winnerId) => {
    const vsBot = gameState.p2IsBot;
    if (!vsBot && customNames.p1 === customNames.p2) {
        rankLineEl.textContent = 'Use two different names to earn rank points.';
        return;
    }
    const winPoints = vsBot ? WIN_POINTS[gameState.botLevel] : WIN_POINTS.versus;
    const lines = [addResult(customNames.p1, winnerId === 1, winPoints)];
    if (!vsBot) lines.push(addResult(customNames.p2, winnerId === 2, winPoints));
    savePlayers();
    wearMatchPaddles();
    rankLineEl.textContent = lines.join('\n');
};

const resetBeforeRanks = hooks.matchReset;
hooks.matchReset = () => {
    resetBeforeRanks();
    rankLineEl.textContent = '';
    wearMatchPaddles();
};

const frameBeforeRanks = hooks.frame;
hooks.frame = (dt) => {
    shinePaddles();
    return frameBeforeRanks(dt);
};

// ----- paddle picker under each name box -----
function typedName(input) {
    return (input.value.trim() || input.placeholder).toUpperCase();
}

function swatchStyle(rank) {
    if (rank.name === 'Champion') return 'background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red)';
    if (rank.color === null) return 'background: linear-gradient(135deg, #ffa502 50%, #1e90ff 50%)';
    return `background: #${rank.color.toString(16).padStart(6, '0')}`;
}

const pickers = [p1NameInputEl, p2NameInputEl].map((input) => {
    const picker = document.createElement('div');
    picker.className = 'paddle-picker';
    input.after(picker);
    return { input, picker };
});

function drawPicker({ input, picker }, hidden) {
    picker.textContent = '';
    if (hidden) return;
    const name = typedName(input);
    const record = recordOf(name);
    const best = rankIndex(record.points);
    const chosen = paddleOf(name);

    RANKS.forEach((rank, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `paddle-chip${index === chosen ? ' active' : ''}`;
        button.disabled = index > best;
        button.title = index > best ? `Reach ${rank.name} (${rank.points} points) to unlock` : `${rank.paddle} paddle`;
        button.innerHTML = `<span class="swatch" style="${swatchStyle(rank)}"></span>` +
            `<span>${index > best ? '🔒 ' : ''}${rank.paddle}</span>`;
        button.addEventListener('click', () => {
            players[name] = { ...record, paddle: index };
            savePlayers();
            drawPicker({ input, picker }, false);
        });
        picker.appendChild(button);
    });
}

function drawPickers() {
    drawPicker(pickers[0], false);
    drawPicker(pickers[1], pendingModeUseBot);
}

pickers.forEach(({ input }) => input.addEventListener('input', drawPickers));
['play-1v1-btn', 'play-bot-btn'].forEach((id) => {
    document.getElementById(id).addEventListener('click', drawPickers);
});

// ----- leaderboard screen -----
const menuPageEl = document.getElementById('main-menu-page');
const boardEl = makeEl('div', 'board', `
    <div class="menu-card options-card">
        <div class="card-top">
            <h2>Leaderboard</h2>
            <button id="board-close" class="chip-btn">&larr; Main Menu</button>
        </div>
        <table>
            <thead><tr><th>#</th><th>Name</th><th>Rank</th><th>Points</th><th>Won</th><th>Lost</th></tr></thead>
            <tbody id="board-rows"></tbody>
        </table>
        <p id="board-empty">No matches yet. Finish one to get on the board!</p>
        <p class="board-help">Bronze 40 · Silver 100 · Gold 200 · Champion 350. Each rank unlocks a paddle.<br>
            Saved on this computer only. Use a nickname.</p>
        <button id="board-clear" class="chip-btn">Clear all records</button>
    </div>`, menuPageEl);

function drawBoard() {
    const rows = document.getElementById('board-rows');
    rows.textContent = '';
    const ranked = Object.entries(players)
        .filter(([, record]) => record.wins + record.losses > 0)
        .sort((a, b) => b[1].points - a[1].points || b[1].wins - a[1].wins)
        .slice(0, 10);

    ranked.forEach(([name, record], i) => {
        const row = rows.insertRow();
        [i + 1, name, RANKS[rankIndex(record.points)].name, record.points, record.wins, record.losses]
            .forEach((value) => { row.insertCell().textContent = value; });
    });
    document.getElementById('board-empty').style.display = ranked.length ? 'none' : 'block';
}

const boardButton = makeEl('button', 'board-btn', 'Leaderboard', menuPageEl.querySelector('.btn-group'));
boardButton.className = 'btn btn-ghost';
boardButton.addEventListener('click', () => {
    boardButton.blur();
    closeNamePrompt();
    drawBoard();
    boardEl.classList.add('show');
});
document.getElementById('board-close').addEventListener('click', () => boardEl.classList.remove('show'));
document.getElementById('board-clear').addEventListener('click', () => {
    if (!window.confirm('Delete every saved rank and paddle on this computer?')) return;
    players = {};
    savePlayers();
    drawBoard();
});

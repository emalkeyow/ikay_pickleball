// --- 1. GAME & WORLD CONSTANTS ---
const COURT_WIDTH = 6;
const COURT_LENGTH = 13.4;
const HALF_LENGTH = COURT_LENGTH / 2;
const KITCHEN_LENGTH = 4.26;
const LINE_THICKNESS = 0.1;
const NET_HEIGHT = 0.9;

const BASE_Y = 0;
const HIT_RADIUS = 1.8;
const P1_MOVE_SPEED = 6.8;
const BOT_MOVE_SPEED = 4.4;
const PLAYER_MARGIN = 0.55;
const NET_BUFFER = 0.65;
const SERVE_DEPTH = 1.45;
const MIN_PLAYER_X = -(COURT_WIDTH / 2) + PLAYER_MARGIN;
const MAX_PLAYER_X = (COURT_WIDTH / 2) - PLAYER_MARGIN;

const BALL_RADIUS = 0.22;
const GRAVITY = 28;
const WIN_SCORE = 11;

const COURT_THEMES = {
    classic: {
        bg: 0x8be9fd,
        grass: 0x7bed9f,
        apron: 0x57606f,
        court: 0x2b7bbb,
        kitchen: 0x3aa76d,
        foliage: 0x2ecc71
    },
    sunset: {
        bg: 0xffbe76,
        grass: 0xf6e58d,
        apron: 0x6c5ce7,
        court: 0xd65a31,
        kitchen: 0x22a6b3,
        foliage: 0xe17055
    },
    sakura: {
        bg: 0x2c2c54,
        grass: 0x3d3d6b,
        apron: 0x1e1e38,
        court: 0x474787,
        kitchen: 0xc44569,
        foliage: 0xffb8b8
    }
};

const PALETTES = {
    classic: {
        p1Outfit: 0xff4757, p1Accent: 0xffa502, p1Name: 'RED',
        p2Outfit: 0x2ed573, p2Accent: 0x1e90ff, p2Name: 'GREEN'
    },
    neon: {
        p1Outfit: 0xff6b81, p1Accent: 0xffeaa7, p1Name: 'CORAL',
        p2Outfit: 0x55efc4, p2Accent: 0x0984e3, p2Name: 'MINT'
    }
};

// --- 2. SCENE, CAMERA & LIGHTING ---
const gamePageEl = document.getElementById('game-page');

const scene = new THREE.Scene();
scene.background = new THREE.Color(COURT_THEMES.classic.bg);
scene.fog = new THREE.FogExp2(COURT_THEMES.classic.bg, 0.008);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
gamePageEl.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 15.5, 17.5);
camera.lookAt(0, 0, 0);

const ambientLight = new THREE.AmbientLight(0xfff8eb, 0.68);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.82);
dirLight.position.set(10, 20, 10);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 55;
dirLight.shadow.camera.left = -14;
dirLight.shadow.camera.right = 14;
dirLight.shadow.camera.top = 14;
dirLight.shadow.camera.bottom = -14;
scene.add(dirLight);

// --- 3. WEB AUDIO SOUND EFFECTS ---
const audioState = {
    ctx: null,
    muted: false,
    master: 0.8,
    sfx: 0.85
};

function ensureAudioContext() {
    if (audioState.muted) return null;
    if (!audioState.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) audioState.ctx = new AudioCtx();
    }
    if (audioState.ctx && audioState.ctx.state === 'suspended') {
        audioState.ctx.resume().catch(() => {});
    }
    return audioState.ctx;
}

function playTone({ freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.18, delay = 0 }) {
    const ctx = ensureAudioContext();
    if (!ctx || audioState.muted) return;

    const finalPeak = gainPeak * audioState.master * audioState.sfx;
    if (finalPeak <= 0.0005) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(finalPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
}

const sfx = {
    swing(hitBall, isLob) {
        if (!hitBall) {
            playTone({ freqStart: 220, freqEnd: 120, duration: 0.09, type: 'sine', gainPeak: 0.08 });
            return;
        }
        playTone({
            freqStart: isLob ? 360 : 480,
            freqEnd: isLob ? 620 : 165,
            duration: 0.11,
            type: 'triangle',
            gainPeak: 0.24
        });
    },
    bounce(bounceNum) {
        const base = bounceNum === 1 ? 260 : 210;
        playTone({ freqStart: base, freqEnd: base * 0.65, duration: 0.08, type: 'sine', gainPeak: 0.16 });
    },
    net() {
        playTone({ freqStart: 155, freqEnd: 65, duration: 0.14, type: 'sawtooth', gainPeak: 0.14 });
    },
    point() {
        playTone({ freqStart: 523.25, freqEnd: 523.25, duration: 0.11, type: 'triangle', gainPeak: 0.16, delay: 0 });
        playTone({ freqStart: 659.25, freqEnd: 659.25, duration: 0.16, type: 'triangle', gainPeak: 0.18, delay: 0.09 });
    },
    win() {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
            playTone({ freqStart: freq, freqEnd: freq, duration: 0.16, type: 'triangle', gainPeak: 0.18, delay: idx * 0.11 });
        });
    }
};

// --- 4. COURT, ENVIRONMENT & NET ---
function createGroundPlane(width, length, color, yPos) {
    const mat = new THREE.MeshLambertMaterial({ color });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = yPos;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mat;
}

const grassMat = createGroundPlane(54, 54, COURT_THEMES.classic.grass, 0);
const apronMat = createGroundPlane(COURT_WIDTH + 3.4, COURT_LENGTH + 4.4, COURT_THEMES.classic.apron, 0.005);
const courtMat = createGroundPlane(COURT_WIDTH, COURT_LENGTH, COURT_THEMES.classic.court, 0.012);
const kitchenMat = createGroundPlane(COURT_WIDTH - 0.1, KITCHEN_LENGTH, COURT_THEMES.classic.kitchen, 0.02);

const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
function createCourtLine(width, length, x, z) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(width, length), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.03, z);
    scene.add(line);
}

const serviceLineLen = HALF_LENGTH - 2.13;
createCourtLine(COURT_WIDTH, LINE_THICKNESS, 0, -HALF_LENGTH);
createCourtLine(COURT_WIDTH, LINE_THICKNESS, 0, HALF_LENGTH);
createCourtLine(LINE_THICKNESS, COURT_LENGTH, -COURT_WIDTH / 2, 0);
createCourtLine(LINE_THICKNESS, COURT_LENGTH, COURT_WIDTH / 2, 0);
createCourtLine(COURT_WIDTH, LINE_THICKNESS, 0, -2.13);
createCourtLine(COURT_WIDTH, LINE_THICKNESS, 0, 2.13);
createCourtLine(LINE_THICKNESS, serviceLineLen, 0, -(2.13 + serviceLineLen / 2));
createCourtLine(LINE_THICKNESS, serviceLineLen, 0, 2.13 + serviceLineLen / 2);

const postGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.1, 16);
const postMat = new THREE.MeshStandardMaterial({ color: 0x222222 });

[-1, 1].forEach((side) => {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(side * (COURT_WIDTH / 2 + 0.2), 0.55, 0);
    post.castShadow = true;
    scene.add(post);
});

const net = new THREE.Mesh(
    new THREE.PlaneGeometry(COURT_WIDTH + 0.4, NET_HEIGHT),
    new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide
    })
);
net.position.set(0, NET_HEIGHT / 2, 0);
net.castShadow = true;
scene.add(net);

const trunkGeo = new THREE.CylinderGeometry(0.18, 0.25, 1.1, 8);
const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8d5b4c });
const crownLargeGeo = new THREE.DodecahedronGeometry(0.95, 0);
const crownSmallGeo = new THREE.DodecahedronGeometry(0.65, 0);
const foliageMat = new THREE.MeshLambertMaterial({ color: COURT_THEMES.classic.foliage });

function createChibiTree(x, z, scale = 1) {
    const tree = new THREE.Group();
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);

    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.55;
    trunk.castShadow = true;
    tree.add(trunk);

    const crown1 = new THREE.Mesh(crownLargeGeo, foliageMat);
    crown1.position.y = 1.55;
    crown1.castShadow = true;
    tree.add(crown1);

    const crown2 = new THREE.Mesh(crownSmallGeo, foliageMat);
    crown2.position.set(0.45, 1.25, 0.25);
    crown2.castShadow = true;
    tree.add(crown2);

    return tree;
}

const fallbackTreesGroup = new THREE.Group();
[
    [-8.2, -7.5, 1.1],
    [8.4, -6.8, 0.95],
    [-8.6, 6.5, 1.0],
    [8.2, 7.2, 1.15],
    [-9.5, 0, 0.85],
    [9.5, 0, 0.9]
].forEach(([x, z, s]) => {
    fallbackTreesGroup.add(createChibiTree(x, z, s));
});
scene.add(fallbackTreesGroup);

function applyCourtTheme(themeKey) {
    const theme = COURT_THEMES[themeKey] || COURT_THEMES.classic;
    scene.background.setHex(theme.bg);
    scene.fog.color.setHex(theme.bg);
    grassMat.color.setHex(theme.grass);
    apronMat.color.setHex(theme.apron);
    courtMat.color.setHex(theme.court);
    kitchenMat.color.setHex(theme.kitchen);
    foliageMat.color.setHex(theme.foliage);
}

// --- 5. CHIBI CHARACTERS WITH PADDLES ---
const rangeRingGeo = new THREE.RingGeometry(HIT_RADIUS - 0.06, HIT_RADIUS, 32);
const rangeRingMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false
});

const torsoGeo = new THREE.SphereGeometry(0.36, 16, 14);
torsoGeo.scale(1.05, 0.95, 0.9);

const headGeo = new THREE.SphereGeometry(0.48, 20, 18);
headGeo.scale(1.08, 0.96, 1.02);

const skinMat = new THREE.MeshStandardMaterial({ color: 0xffe0bd, roughness: 0.5 });
const eyeGeo = new THREE.SphereGeometry(0.065, 10, 10);
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1e272e });
const cheekGeo = new THREE.SphereGeometry(0.06, 10, 10);
const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff9ff3 });
const shoeGeo = new THREE.BoxGeometry(0.24, 0.16, 0.34);
const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf5f6fa, roughness: 0.5 });
const gripGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.24, 10);
gripGeo.rotateX(Math.PI / 2);
const gripMat = new THREE.MeshStandardMaterial({ color: 0x2f3542 });
const paddleFaceGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.05, 18);
paddleFaceGeo.rotateX(Math.PI / 2);

function createChibiCharacter(id, outfitColor, accentColor, startX, startZ) {
    const root = new THREE.Group();
    root.position.set(startX, BASE_Y, startZ);

    const rig = new THREE.Group();
    root.add(rig);

    [-0.22, 0.22].forEach((xOffset) => {
        const shoe = new THREE.Mesh(shoeGeo, shoeMat);
        shoe.position.set(xOffset, 0.08, 0.05);
        shoe.castShadow = true;
        rig.add(shoe);
    });

    const torsoMat = new THREE.MeshStandardMaterial({ color: outfitColor, roughness: 0.45 });
    const torso = new THREE.Mesh(torsoGeo, torsoMat);
    torso.position.y = 0.44;
    torso.castShadow = true;
    rig.add(torso);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.05, 0.03);
    rig.add(headGroup);

    const head = new THREE.Mesh(headGeo, skinMat);
    head.castShadow = true;
    headGroup.add(head);

    const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.4 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.505, 0.505, 0.14, 20), accentMat);
    band.position.y = 0.14;
    headGroup.add(band);

    [-0.17, 0.17].forEach((xOffset) => {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(xOffset, 0.02, 0.44);
        headGroup.add(eye);
    });

    [-0.26, 0.26].forEach((xOffset) => {
        const cheek = new THREE.Mesh(cheekGeo, cheekMat);
        cheek.position.set(xOffset, -0.08, 0.39);
        headGroup.add(cheek);
    });

    const paddlePivot = new THREE.Group();
    paddlePivot.position.set(0.42, 0.56, 0.05);
    rig.add(paddlePivot);

    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.z = 0.12;
    paddlePivot.add(grip);

    const face = new THREE.Mesh(paddleFaceGeo, accentMat);
    face.position.z = 0.36;
    face.castShadow = true;
    paddlePivot.add(face);

    const ring = new THREE.Mesh(rangeRingGeo, rangeRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    root.add(ring);

    scene.add(root);

    return {
        id,
        mesh: root,
        rig,
        torsoMat,
        accentMat,
        paddlePivot,
        swingTimer: 0,
        cooldown: 0,
        dashTimer: 0,
        dashX: 0,
        dashZ: 0
    };
}

const p1 = createChibiCharacter(1, PALETTES.classic.p1Outfit, PALETTES.classic.p1Accent, 0, HALF_LENGTH + 0.85);
const p2 = createChibiCharacter(2, PALETTES.classic.p2Outfit, PALETTES.classic.p2Accent, 0, -(HALF_LENGTH + 0.85));

const p1LabelEl = document.getElementById('p1-label');
const p2LabelEl = document.getElementById('p2-label');

// --- 6. PICKLEBALL, SHADOW & GAME STATE ---
const ball = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0x32ff7e, roughness: 0.35, metalness: 0.05 })
);
ball.castShadow = true;
scene.add(ball);

const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x0b192c,
    transparent: true,
    opacity: 0.45,
    depthWrite: false
});
const ballShadow = new THREE.Mesh(new THREE.CircleGeometry(BALL_RADIUS * 1.15, 20), shadowMat);
ballShadow.rotation.x = -Math.PI / 2;
ballShadow.position.y = 0.035;
scene.add(ballShadow);

const pages = {
    menu: document.getElementById('main-menu-page'),
    options: document.getElementById('options-page'),
    game: document.getElementById('game-page'),
    pause: document.getElementById('pause-page')
};

const p1ScoreEl = document.getElementById('p1-score-val');
const p2ScoreEl = document.getElementById('p2-score-val');
const pauseP1ScoreEl = document.getElementById('pause-p1-score');
const pauseP2ScoreEl = document.getElementById('pause-p2-score');
const modeBadgeEl = document.getElementById('mode-badge');
const audioBadgeEl = document.getElementById('audio-badge');
const statusEl = document.getElementById('ball-status');
const winnerBannerEl = document.getElementById('winner-banner');
const winnerTextEl = document.getElementById('winner-text');

const namePromptBoxEl = document.getElementById('name-prompt-box');
const namePromptTitleEl = document.getElementById('name-prompt-title');
const p1NameInputEl = document.getElementById('p1-name-input');
const p2NameInputEl = document.getElementById('p2-name-input');
const p2NameLabelEl = document.getElementById('p2-name-label');

let currentPaletteKey = 'classic';
let pendingModeUseBot = true;

const customNames = {
    p1: PALETTES.classic.p1Name,
    p2: 'BOT'
};

const gameState = {
    page: 'menu',
    optionsReturnTo: 'menu',
    p1Score: 0,
    p2Score: 0,
    server: 1,
    pointActive: false,
    isServeState: false,
    p2IsBot: true,
    matchOver: false,
    resetDelay: 0
};

const botState = {
    serveTimer: 0,
    targetX: 0,
    targetZ: -4.2,
    decisionTimer: 0
};

const ballState = {
    x: 0,
    y: 1.35,
    z: HALF_LENGTH + 0.25,
    vx: 0,
    vy: 0,
    vz: 0,
    prevZ: HALF_LENGTH + 0.25,
    lastHitter: null,
    bouncesOnSide: { 1: 0, 2: 0 },
    hitNet: false
};

const keys = {};

function clearInputKeys() {
    for (const code in keys) {
        keys[code] = false;
    }
}

function closeNamePrompt() {
    if (namePromptBoxEl) {
        namePromptBoxEl.style.display = 'none';
    }
}

function openNamePrompt(useBot) {
    ensureAudioContext();
    pendingModeUseBot = useBot;
    const pal = PALETTES[currentPaletteKey] || PALETTES.classic;

    if (namePromptTitleEl) {
        namePromptTitleEl.textContent = useBot ? 'Player vs Bot — Enter Names' : '1v1 Match — Enter Names';
    }
    if (p1NameInputEl) {
        p1NameInputEl.placeholder = pal.p1Name;
        p1NameInputEl.value = '';
    }
    if (p2NameLabelEl && p2NameInputEl) {
        if (useBot) {
            p2NameLabelEl.textContent = 'Bot Name';
            p2NameInputEl.placeholder = 'BOT';
        } else {
            p2NameLabelEl.textContent = 'Player 2 Name';
            p2NameInputEl.placeholder = pal.p2Name;
        }
        p2NameInputEl.value = '';
    }

    if (namePromptBoxEl) {
        namePromptBoxEl.style.display = 'block';
        if (p1NameInputEl) p1NameInputEl.focus();
    }
}

function applyMatchNames(useBot) {
    const pal = PALETTES[currentPaletteKey] || PALETTES.classic;
    const typedP1 = p1NameInputEl ? p1NameInputEl.value.trim() : '';
    const typedP2 = p2NameInputEl ? p2NameInputEl.value.trim() : '';

    customNames.p1 = (typedP1 || pal.p1Name).toUpperCase();
    customNames.p2 = (typedP2 || (useBot ? 'BOT' : pal.p2Name)).toUpperCase();

    if (p1LabelEl) p1LabelEl.textContent = customNames.p1;
    if (p2LabelEl) p2LabelEl.textContent = customNames.p2;
}

function applyPalette(paletteKey) {
    currentPaletteKey = paletteKey;
    const pal = PALETTES[paletteKey] || PALETTES.classic;
    p1.torsoMat.color.setHex(pal.p1Outfit);
    p1.accentMat.color.setHex(pal.p1Accent);
    p2.torsoMat.color.setHex(pal.p2Outfit);
    p2.accentMat.color.setHex(pal.p2Accent);
    applyMatchNames(gameState.p2IsBot);
}

function resizeRendererToViewport() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function setPage(nextPage) {
    gameState.page = nextPage;
    if (nextPage !== 'menu') {
        closeNamePrompt();
    }
    Object.entries(pages).forEach(([key, el]) => {
        el.classList.toggle('active', key === nextPage);
    });
    clearInputKeys();

    if (nextPage === 'game' || nextPage === 'pause') {
        resizeRendererToViewport();
        renderer.render(scene, camera);
    }
}

function openPausePage() {
    if (gameState.page !== 'game' || gameState.matchOver) return;
    pauseP1ScoreEl.textContent = gameState.p1Score;
    pauseP2ScoreEl.textContent = gameState.p2Score;
    setPage('pause');
}

function resumeFromPause() {
    if (gameState.page !== 'pause') return;
    setPage('game');
}

function updateModeBadge() {
    modeBadgeEl.textContent = gameState.p2IsBot ? 'P2: BOT' : 'P2: 1V1';
}

function updateAudioBadge() {
    audioBadgeEl.textContent = audioState.muted ? 'SFX: MUTED' : 'SFX: ON';
}

function updateScoreUI() {
    p1ScoreEl.textContent = gameState.p1Score;
    p2ScoreEl.textContent = gameState.p2Score;
}

function isInsideCourt(x, z) {
    return Math.abs(x) <= COURT_WIDTH / 2 && Math.abs(z) <= HALF_LENGTH;
}

function syncBallVisuals() {
    ball.position.set(ballState.x, ballState.y, ballState.z);
    ballShadow.position.set(ballState.x, 0.035, ballState.z);

    const heightAboveGround = Math.max(0, ballState.y - BALL_RADIUS);
    const heightFactor = Math.max(0.35, 1 - heightAboveGround * 0.14);
    ballShadow.scale.set(heightFactor, heightFactor, 1);
    shadowMat.opacity = Math.max(0.15, 0.45 * heightFactor);
}

function checkMatchWinner() {
    const diff = Math.abs(gameState.p1Score - gameState.p2Score);
    if ((gameState.p1Score >= WIN_SCORE || gameState.p2Score >= WIN_SCORE) && diff >= 2) {
        gameState.matchOver = true;
        gameState.pointActive = false;
        gameState.isServeState = false;
        const winnerName = gameState.p1Score > gameState.p2Score
            ? `${customNames.p1} Wins!`
            : `${customNames.p2} Wins!`;
        winnerTextEl.textContent = winnerName;
        winnerBannerEl.style.display = 'block';
        statusEl.textContent = winnerName;
        sfx.win();
        return true;
    }
    return false;
}

function setupServe(serverId) {
    if (gameState.matchOver) return;
    gameState.server = serverId;
    gameState.pointActive = true;
    gameState.isServeState = true;
    gameState.resetDelay = 0;
    botState.serveTimer = 1.15;

    if (serverId === 1) {
        p1.mesh.position.set(0, BASE_Y, HALF_LENGTH + 0.85);
        p2.mesh.position.set(0, BASE_Y, -4.2);
    } else {
        p1.mesh.position.set(0, BASE_Y, 4.2);
        p2.mesh.position.set(0, BASE_Y, -(HALF_LENGTH + 0.85));
    }

    p1.mesh.rotation.y = Math.PI;
    p2.mesh.rotation.y = 0;

    ballState.x = 0;
    ballState.y = 1.35;
    ballState.z = serverId === 1 ? HALF_LENGTH + 0.25 : -(HALF_LENGTH + 0.25);
    ballState.prevZ = ballState.z;
    ballState.vx = 0;
    ballState.vy = 0;
    ballState.vz = 0;
    ballState.lastHitter = null;
    ballState.bouncesOnSide = { 1: 0, 2: 0 };
    ballState.hitNet = false;

    if (serverId === 2 && gameState.p2IsBot) {
        statusEl.textContent = `${customNames.p2} preparing serve from outside baseline...`;
    } else {
        statusEl.textContent = serverId === 1
            ? `${customNames.p1} serves OUTSIDE baseline | ${customNames.p2} receives INSIDE court — press Space/F!`
            : `${customNames.p2} serves OUTSIDE baseline | ${customNames.p1} receives INSIDE court — press Enter//`;
    }
    syncBallVisuals();
}

function resetMatch() {
    gameState.p1Score = 0;
    gameState.p2Score = 0;
    gameState.server = 1;
    gameState.matchOver = false;
    gameState.resetDelay = 0;
    winnerBannerEl.style.display = 'none';
    updateScoreUI();
    setupServe(1);
}

function startGame(useBot) {
    ensureAudioContext();
    gameState.p2IsBot = useBot;
    applyMatchNames(useBot);
    updateModeBadge();
    resetMatch();
    setPage('game');
}

function awardPoint(winnerId, reason) {
    if (!gameState.pointActive || gameState.matchOver) return;
    gameState.pointActive = false;
    gameState.isServeState = false;

    if (winnerId === 1) gameState.p1Score += 1;
    else gameState.p2Score += 1;

    updateScoreUI();
    const winnerLabel = winnerId === 1 ? customNames.p1 : customNames.p2;
    statusEl.textContent = `Point to ${winnerLabel} — ${reason}`;
    sfx.point();

    if (!checkMatchWinner()) {
        gameState.resetDelay = 1.4;
    }
}

// --- 7. AIMING, HIT DETECTION & BOT AI ---
function triggerSwing(player, aimX, aimZ, isLob) {
    if (gameState.page !== 'game' || gameState.matchOver || player.cooldown > 0) return;

    player.cooldown = 0.22;
    player.swingTimer = 0.18;

    const lungeX = aimX !== 0 ? aimX : 0;
    const lungeZ = aimZ !== 0 ? aimZ : (player.id === 1 ? -0.5 : 0.5);
    const lungeLen = Math.hypot(lungeX, lungeZ) || 1;
    player.dashX = lungeX / lungeLen;
    player.dashZ = lungeZ / lungeLen;
    player.dashTimer = 0.1;

    const distXZ = Math.hypot(ballState.x - player.mesh.position.x, ballState.z - player.mesh.position.z);
    if (distXZ > HIT_RADIUS || ballState.y > 2.7) {
        sfx.swing(false, false);
        return;
    }

    const isP1 = player.id === 1;
    const isServe = !ballState.lastHitter;
    ballState.lastHitter = player.id;
    if (isServe) gameState.isServeState = false;

    const halfW = COURT_WIDTH / 2 - 0.35;
    let targetX = aimX === 0 ? (Math.random() - 0.5) * 1.4 : aimX * halfW;

    const zNorm = isP1 ? (aimZ + 1) / 2 : (-aimZ + 1) / 2;
    const baseZ = 2.7 + zNorm * 3.3;
    let targetZ = isP1 ? -baseZ : baseZ;

    targetX += (Math.random() - 0.5) * 0.45;
    targetZ += (Math.random() - 0.5) * 0.45;

    const flightTime = isServe ? 0.68 : (isLob ? 0.82 : 0.54);
    const peakClearance = isLob ? 1.6 : 0.3;
    const targetY = BALL_RADIUS + peakClearance * 0.35;

    const distToNetRatio = Math.abs(ballState.z) / (Math.abs(ballState.z) + Math.abs(targetZ) || 1);
    const minApex = NET_HEIGHT + 0.55;
    const requiredVyForApex = Math.sqrt(Math.max(0, 2 * GRAVITY * (minApex - ballState.y)));
    const ballisticVy = (targetY - ballState.y + 0.5 * GRAVITY * flightTime * flightTime) / flightTime;

    ballState.vx = (targetX - ballState.x) / flightTime;
    ballState.vz = (targetZ - ballState.z) / flightTime;
    ballState.vy = Math.max(ballisticVy, requiredVyForApex * (0.85 + distToNetRatio * 0.25));
    ballState.bouncesOnSide = { 1: 0, 2: 0 };
    ballState.hitNet = false;

    
    sfx.swing(true, isLob);
    const hitterName = player.id === 1 ? customNames.p1 : customNames.p2;
    statusEl.textContent = isServe
        ? `${hitterName} served! Rally on!`
        : `${hitterName} ${isLob ? 'lobbed' : 'hit'} the ball!`;
}

function updateBotController(dt) {
    if (!gameState.p2IsBot || gameState.matchOver) {
        return { moveX: 0, moveZ: 0 };
    }

    if (gameState.isServeState && gameState.server === 2) {
        botState.targetX = Math.sin(performance.now() * 0.002) * 1.1;
        botState.targetZ = -(HALF_LENGTH + 0.85);

        ballState.x = p2.mesh.position.x;
        ballState.z = -(HALF_LENGTH + 0.25);
        ballState.prevZ = ballState.z;

        botState.serveTimer -= dt;
        if (botState.serveTimer <= 0 && p2.cooldown <= 0) {
            triggerSwing(
                p2,
                Math.random() < 0.5 ? -0.65 : 0.65,
                Math.random() < 0.5 ? 0.2 : -0.4,
                false
            );
        }
    } else {
        botState.decisionTimer -= dt;
        if (botState.decisionTimer <= 0) {
            botState.decisionTimer = 0.22;

            const ballOnOrHeadingToBotSide = ballState.z < 1.5 || ballState.vz < 0;
            if (ballOnOrHeadingToBotSide) {
                const distZ = Math.abs(p2.mesh.position.z - ballState.z);
                const estTime = Math.min(0.25, distZ / Math.max(3.0, Math.abs(ballState.vz)));
                botState.targetX = Math.max(-2.5, Math.min(2.5, ballState.x + ballState.vx * estTime));

                const desiredZ = Math.max(-5.8, Math.min(-1.5, ballState.z - 0.35));
                botState.targetZ = gameState.isServeState
                    ? Math.min(-NET_BUFFER - 0.2, Math.max(-(HALF_LENGTH - PLAYER_MARGIN), desiredZ))
                    : desiredZ;
            } else {
                botState.targetX = ballState.x * 0.35;
                botState.targetZ = gameState.isServeState ? -4.2 : -4.4;
            }
        }

        const distXZ = Math.hypot(ballState.x - p2.mesh.position.x, ballState.z - p2.mesh.position.z);
        if (gameState.pointActive && distXZ <= HIT_RADIUS * 0.85 && ballState.y <= 2.6 && p2.cooldown <= 0) {
            const aimX = (Math.random() - 0.5) * 0.7;
            const aimZ = Math.random() < 0.5 ? 0.1 : -0.2;
             triggerSwing(p2, aimX, aimZ, false);
    }
    }

    const errX = botState.targetX - p2.mesh.position.x;
    const errZ = botState.targetZ - p2.mesh.position.z;

    return {
        moveX: Math.abs(errX) > 0.12 ? Math.max(-1, Math.min(1, errX)) : 0,
        moveZ: Math.abs(errZ) > 0.12 ? Math.max(-1, Math.min(1, errZ)) : 0
    };
}

// --- 8. BALL PHYSICS & BOUNCE RULES ---
function updateBallPhysics(dt) {
    if (!gameState.pointActive) {
        syncBallVisuals();
        return;
    }

    ballState.prevZ = ballState.z;
    ballState.vy -= GRAVITY * dt;
    ballState.x += ballState.vx * dt;
    ballState.y += ballState.vy * dt;
    ballState.z += ballState.vz * dt;

    const crossedNet =
        (ballState.prevZ < 0 && ballState.z >= 0) ||
        (ballState.prevZ > 0 && ballState.z <= 0);

    if (crossedNet && Math.abs(ballState.x) <= COURT_WIDTH / 2 + 0.2 && ballState.y - BALL_RADIUS < NET_HEIGHT) {
        ballState.z = ballState.prevZ < 0 ? -0.15 : 0.15;
        ballState.vz = -ballState.vz * 0.3;
        ballState.vx *= 0.5;
        ballState.hitNet = true;
        sfx.net();
        statusEl.textContent = 'Hit the net!';
    }

    if (ballState.y <= BALL_RADIUS) {
        ballState.y = BALL_RADIUS;

        const bounceSidePlayer = ballState.z >= 0 ? 1 : 2;
        const bounceSideName = bounceSidePlayer === 1 ? customNames.p1 : customNames.p2;
        const inBounds = isInsideCourt(ballState.x, ballState.z);

        if (!ballState.lastHitter) {
            ballState.vy = Math.abs(ballState.vy) > 1 ? Math.abs(ballState.vy) * 0.65 : 3.5;
            ballState.vx = 0;
            ballState.vz = 0;
            syncBallVisuals();
            return;
        }

        if (ballState.bouncesOnSide[bounceSidePlayer] >= 1) {
            awardPoint(ballState.lastHitter, `Double bounce on ${bounceSideName}'s side`);
            syncBallVisuals();
            return;
        }

        if (!inBounds) {
            awardPoint(ballState.lastHitter === 1 ? 2 : 1, 'Ball landed OUT');
            syncBallVisuals();
            return;
        }

        if (bounceSidePlayer === ballState.lastHitter) {
            awardPoint(
                ballState.lastHitter === 1 ? 2 : 1,
                ballState.hitNet ? 'Net fault on own side' : 'Landed on own side'
            );
            syncBallVisuals();
            return;
        }

        ballState.bouncesOnSide[bounceSidePlayer] += 1;
        ballState.vy = 6.6;
        ballState.vx *= 0.85;
        ballState.vz *= 0.85;
        sfx.bounce(1);
        statusEl.textContent = `Bounce #1 on ${bounceSideName}'s side — return it!`;
    }

    if (Math.abs(ballState.x) > 12 || Math.abs(ballState.z) > 14) {
        if (ballState.lastHitter) {
            const bouncedSide = ballState.z >= 0 ? 1 : 2;
            const bouncedSideName = bouncedSide === 1 ? customNames.p1 : customNames.p2;
            if (ballState.bouncesOnSide[bouncedSide] >= 1) {
                awardPoint(ballState.lastHitter, `Unreturned ball after bounce on ${bouncedSideName}'s side`);
            } else {
                awardPoint(ballState.lastHitter === 1 ? 2 : 1, 'Ball went out of bounds');
            }
        } else {
            setupServe(gameState.server);
        }
    }

    syncBallVisuals();
}

// --- 9. INPUT, NAVIGATION & PLAYER MOVEMENT ---
function getPlayerZBounds(playerId) {
    const isServerNow = gameState.isServeState && gameState.server === playerId;
    const isReceiverNow = gameState.isServeState && gameState.server !== playerId;

    if (playerId === 1) {
        if (isServerNow) return { minZ: HALF_LENGTH, maxZ: HALF_LENGTH + SERVE_DEPTH };
        if (isReceiverNow) return { minZ: NET_BUFFER, maxZ: HALF_LENGTH - PLAYER_MARGIN };
        return { minZ: NET_BUFFER, maxZ: HALF_LENGTH + SERVE_DEPTH };
    }

    if (isServerNow) return { minZ: -(HALF_LENGTH + SERVE_DEPTH), maxZ: -HALF_LENGTH };
    if (isReceiverNow) return { minZ: -(HALF_LENGTH - PLAYER_MARGIN), maxZ: -NET_BUFFER };
    return { minZ: -(HALF_LENGTH + SERVE_DEPTH), maxZ: -NET_BUFFER };
}

function updatePlayer(player, moveX, moveZ, moveSpeed, dt, elapsedTime, phaseOffset) {
    player.cooldown = Math.max(0, player.cooldown - dt);
    player.swingTimer = Math.max(0, player.swingTimer - dt);

    const len = Math.hypot(moveX, moveZ);
    let vx = 0;
    let vz = 0;

    if (len > 0) {
        vx = (moveX / len) * moveSpeed;
        vz = (moveZ / len) * moveSpeed;
        player.mesh.rotation.y = Math.atan2(moveX / len, moveZ / len);
    }

    if (player.dashTimer > 0) {
        player.dashTimer = Math.max(0, player.dashTimer - dt);
        vx += player.dashX * 6.5;
        vz += player.dashZ * 6.5;
    }

    const zBounds = getPlayerZBounds(player.id);
    player.mesh.position.x = Math.max(MIN_PLAYER_X, Math.min(MAX_PLAYER_X, player.mesh.position.x + vx * dt));
    player.mesh.position.z = Math.max(zBounds.minZ, Math.min(zBounds.maxZ, player.mesh.position.z + vz * dt));

    const hop = len > 0 ? Math.abs(Math.sin(elapsedTime * 14 + phaseOffset)) * 0.16 : 0;
    player.rig.position.y += (hop - player.rig.position.y) * Math.min(1, dt * 18);

    const isSwinging = player.swingTimer > 0;
    const targetScaleX = isSwinging ? 1.14 : 1.0;
    const targetScaleY = isSwinging ? 0.88 : 1.0;
    player.rig.scale.x += (targetScaleX - player.rig.scale.x) * Math.min(1, dt * 22);
    player.rig.scale.y += (targetScaleY - player.rig.scale.y) * Math.min(1, dt * 22);
    player.rig.scale.z = player.rig.scale.x;

    const swingProgress = isSwinging ? 1 - player.swingTimer / 0.18 : 0;
    const targetPaddleRotY = isSwinging ? Math.sin(swingProgress * Math.PI) * -1.45 : 0;
    player.paddlePivot.rotation.y += (targetPaddleRotY - player.paddlePivot.rotation.y) * Math.min(1, dt * 28);
}

// Page, Name Prompt & Options button wiring
document.getElementById('play-1v1-btn').addEventListener('click', () => openNamePrompt(false));
document.getElementById('play-bot-btn').addEventListener('click', () => openNamePrompt(true));
document.getElementById('cancel-names-btn').addEventListener('click', closeNamePrompt);
document.getElementById('confirm-names-btn').addEventListener('click', () => {
    closeNamePrompt();
    startGame(pendingModeUseBot);
});

[p1NameInputEl, p2NameInputEl].forEach((input) => {
    if (!input) return;
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            closeNamePrompt();
            startGame(pendingModeUseBot);
        }
    });
});

document.getElementById('open-options-btn').addEventListener('click', () => {
    ensureAudioContext();
    gameState.optionsReturnTo = 'menu';
    setPage('options');
});

document.getElementById('pause-options-btn').addEventListener('click', () => {
    ensureAudioContext();
    gameState.optionsReturnTo = 'pause';
    setPage('options');
});

document.getElementById('back-menu-btn').addEventListener('click', () => {
    setPage(gameState.optionsReturnTo);
});

document.getElementById('resume-btn').addEventListener('click', resumeFromPause);

document.getElementById('restart-match-btn').addEventListener('click', () => {
    resetMatch();
    setPage('game');
});

document.getElementById('pause-menu-btn').addEventListener('click', () => {
    gameState.pointActive = false;
    setPage('menu');
});

document.getElementById('rematch-btn').addEventListener('click', () => {
    resetMatch();
    setPage('game');
});

document.getElementById('winner-menu-btn').addEventListener('click', () => {
    winnerBannerEl.style.display = 'none';
    setPage('menu');
});

function bindSlider(inputId, readoutId, onUpdate) {
    const input = document.getElementById(inputId);
    const readout = document.getElementById(readoutId);
    input.addEventListener('input', () => {
        const pct = Number(input.value);
        readout.textContent = `${pct}%`;
        onUpdate(pct / 100);
        ensureAudioContext();
    });
}

bindSlider('master-vol', 'master-vol-val', (val) => { audioState.master = val; });
bindSlider('sfx-vol', 'sfx-vol-val', (val) => { audioState.sfx = val; });

function bindChipGroup(groupId, onSelect) {
    const buttons = document.querySelectorAll(`#${groupId} .chip-btn`);
    buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
            buttons.forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            onSelect(btn);
        });
    });
}

bindChipGroup('court-style-group', (btn) => applyCourtStyle(btn.dataset.court));
bindChipGroup('palette-group', (btn) => applyPalette(btn.dataset.palette));

window.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement ? document.activeElement.tagName : '';
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash'].includes(e.code)) {
        e.preventDefault();
    }

    const justPressed = !keys[e.code];
    keys[e.code] = true;
    if (!justPressed) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
        if (gameState.page === 'game') openPausePage();
        else if (gameState.page === 'pause') resumeFromPause();
        else if (gameState.page === 'options') setPage(gameState.optionsReturnTo);
        return;
    }

    if (e.code === 'KeyM') {
        audioState.muted = !audioState.muted;
        updateAudioBadge();
        return;
    }

    if (gameState.page !== 'game') return;

    if (e.code === 'KeyR') {
        if (gameState.matchOver) resetMatch();
        else setupServe(gameState.server);
        return;
    }

    if (e.code === 'Space' || e.code === 'KeyF') {
        triggerSwing(
            p1,
            (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0),
            (keys['KeyS'] ? 1 : 0) - (keys['KeyW'] ? 1 : 0),
            Boolean(keys['ShiftLeft'])
        );
    }

    if (!gameState.p2IsBot && (e.code === 'Enter' || e.code === 'Slash')) {
        triggerSwing(
            p2,
            (keys['ArrowRight'] ? 1 : 0) - (keys['ArrowLeft'] ? 1 : 0),
            (keys['ArrowDown'] ? 1 : 0) - (keys['ArrowUp'] ? 1 : 0),
            Boolean(keys['ShiftRight'])
        );
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
});

window.addEventListener('blur', clearInputKeys);

// --- 10. GLB COURT PROPS, RESIZE & ANIMATION LOOP ---
const gltfLoader = new THREE.GLTFLoader();
const envPropsGroup = new THREE.Group();
scene.add(envPropsGroup);

function clearEnvProps() {
    while (envPropsGroup.children.length > 0) {
        envPropsGroup.remove(envPropsGroup.children[0]);
    }
}

function addGlbProp(folder, filename, x, z, scale = 1, rotY = 0) {
    const modelPath = `assets/${folder}/Models/GLB format/${filename}`;
    gltfLoader.load(
        modelPath,
        (gltf) => {
            const model = gltf.scene;
            model.position.set(x, 0, z);
            model.rotation.y = rotY;
            model.scale.setScalar(scale);
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });
            envPropsGroup.add(model);
        },
        undefined,
        (err) => console.warn(`Could not load ${modelPath}:`, err)
    );
}

function addSuburbanProp(filename, x, z, scale = 1, rotY = 0) {
    addGlbProp('kenney_city-kit-suburban_20', filename, x, z, scale, rotY);
}

function addForestProp(filename, x, z, scale = 1, rotY = 0) {
    addGlbProp('kenney_mini-forest_1.0', filename, x, z, scale, rotY);
}

function applyCourtStyle(styleKey) {
    applyCourtTheme(styleKey);
    clearEnvProps();
    fallbackTreesGroup.visible = false;

   if (styleKey === 'classic') {
        addSuburbanProp('building-type-a.glb', -11, -8, 4, 0.4);
        addSuburbanProp('building-type-b.glb', 11, -7.5, 4, -0.5);
        addSuburbanProp('planter.glb', 5.5, 8.2, 3.5, 0);
        addForestProp('tree.glb', -8.5, 6.5, 4, 0);
        addForestProp('tree-high.glb', 8.8, 7.2, 4, 1.2);
        addForestProp('plant.glb', -6.2, 8.4, 3.5, 0.5);
        addForestProp('stones.glb', 6.8, -8.6, 2, 0.9);
    } else if (styleKey === 'sunset') {
        addSuburbanProp('building-type-c.glb', -10.5, 8.5, 3, 2.5);
        addSuburbanProp('building-type-d.glb', 10.5, -8.5, 3, -2.1);
        addSuburbanProp('fence-low.glb', 0, 0, 7.6, 0);
        addForestProp('tree-high.glb', 8.8, -7.2, 4, 0.8);
        addForestProp('tree.glb', -8.8, -7.2, 4, 0.3);
        addForestProp('rocks-low.glb', -7.2, 7.8, 2, 1.4);
        addForestProp('tent.glb', 9.2, 6.8, 3, -0.7);
    } else if (styleKey === 'sakura') {
        addSuburbanProp('building-type-e.glb', -11, -8.5, 3, 0.6);
        addSuburbanProp('building-type-f.glb', 11, 8.5, 2.6, -2);
        addForestProp('tree-high.glb', -9.0, 7.5, 3, 0.2);
        addForestProp('tree-high.glb', 9.0, -7.0, 3, 1.7);
        addForestProp('tree.glb', -9.4, 0, 4, 0.6);
        addForestProp('tree.glb', 9.4, 0, 4, 2.2);
        addForestProp('fence.glb', 0, -8.2, 3, 0);
        addForestProp('fence.glb', 0, 8.2, 3, 0);
    }
}

window.addEventListener('resize', resizeRendererToViewport);

updateModeBadge();
updateAudioBadge();
applyCourtStyle('classic');
setPage('menu');

const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    if (gameState.page === 'game') {
        if (!gameState.pointActive && !gameState.matchOver && gameState.resetDelay > 0) {
            gameState.resetDelay -= dt;
            if (gameState.resetDelay <= 0) {
                setupServe(gameState.server === 1 ? 2 : 1);
            }
        }

        const p1MoveX = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
        const p1MoveZ = (keys['KeyS'] ? 1 : 0) - (keys['KeyW'] ? 1 : 0);

        let p2MoveX = 0;
        let p2MoveZ = 0;
        let p2Speed = P1_MOVE_SPEED;

        if (gameState.p2IsBot) {
            const botCmd = updateBotController(dt);
            p2MoveX = botCmd.moveX;
            p2MoveZ = botCmd.moveZ;
            p2Speed = BOT_MOVE_SPEED;
        } else {
            p2MoveX = (keys['ArrowRight'] ? 1 : 0) - (keys['ArrowLeft'] ? 1 : 0);
            p2MoveZ = (keys['ArrowDown'] ? 1 : 0) - (keys['ArrowUp'] ? 1 : 0);
        }

        updatePlayer(p1, p1MoveX, p1MoveZ, P1_MOVE_SPEED, dt, elapsed, 0);
        updatePlayer(p2, p2MoveX, p2MoveZ, p2Speed, dt, elapsed, 1.5);

        updateBallPhysics(dt);
        renderer.render(scene, camera);
    }
}

animate();
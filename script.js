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
const PLAYER_MARGIN = 0.55;
const NET_BUFFER = 0.65;
const SERVE_DEPTH = 1.45;
const MIN_PLAYER_X = -(COURT_WIDTH / 2) + PLAYER_MARGIN;
const MAX_PLAYER_X = (COURT_WIDTH / 2) - PLAYER_MARGIN;

const BALL_RADIUS = 0.22;
const GRAVITY = 28;
const WIN_SCORE = 11;

const KITCHEN_LINE_Z = KITCHEN_LENGTH / 2;   // distance from the net to the kitchen line
const FOOT_REACH = 0.15;                     // how far a player's feet reach from their centre
const MOMENTUM_TIME = 0.45;                  // seconds after a volley when stepping in is a fault
const SERVE_X = 1.5;
const SERVE_CONTACT_Y = 0.8;                 // ball is held below the waist (underhand serve)

// Phones and tablets (a finger is the main pointer).
const isTouch = window.matchMedia('(pointer: coarse)').matches;

const hooks = {};    // learn.js adds the tutorial, coach and crowd here

const BOT_LEVELS = {
    easy:   { speed: 3.0, think: 0.42, missChance: 0.28, aim: 0.35, label: 'EASY' },
    medium: { speed: 4.4, think: 0.22, missChance: 0.08, aim: 0.65, label: 'MEDIUM' },
    hard:   { speed: 5.6, think: 0.10, missChance: 0.02, aim: 0.90, label: 'HARD' }
};
const CHARACTER_SETS = {
    sporty:  ['character-female-b', 'character-male-a'],
    friends: ['character-female-d', 'character-male-f'],
    fantasy: ['character-robot', 'character-alien']
};
const CHARACTER_SCALE = 2.1;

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
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
        paddle: paddlePivot,
        body: rig.children.filter((child) => child !== paddlePivot),
        model: null,
        mixer: null,
        actions: {},
        currentAction: null,
        emoteTimer: 0,
        emoteName: null,
        swingTimer: 0,
        cooldown: 0,
        volleyTimer: 0,
        dashTimer: 0,
        dashX: 0,
        dashZ: 0
    };
}

const p1 = createChibiCharacter(1, PALETTES.classic.p1Outfit, PALETTES.classic.p1Accent, 0, HALF_LENGTH + 0.85);
const p2 = createChibiCharacter(2, PALETTES.classic.p2Outfit, PALETTES.classic.p2Accent, 0, -(HALF_LENGTH + 0.85));

const characterLoader = new THREE.GLTFLoader();

function playAction(player, name) {
    const next = player.actions[name];
    if (!next || player.currentAction === next) return;
    if (player.currentAction) player.currentAction.fadeOut(0.15);
    next.reset().fadeIn(0.15).play();
    player.currentAction = next;
}

// Swaps the simple shapes for an animated model. The shapes stay if the model cannot load.
function loadCharacter(player, name) {
    player.wantedModel = name;
    const path = `assets/kenney_mini-characters/Models/GLB format/${name}.glb`;
    characterLoader.load(path, (gltf) => {
        if (player.wantedModel !== name) return;
        if (player.model) player.rig.remove(player.model);
        player.model = gltf.scene;
        player.model.scale.setScalar(CHARACTER_SCALE);
        player.model.traverse((child) => {
            if (child.isMesh) child.castShadow = true;
        });
        player.rig.add(player.model);
        player.body.forEach((part) => { part.visible = false; });
        player.paddle.position.set(-0.6, 0.62, 0.1);
        player.mixer = new THREE.AnimationMixer(player.model);
        player.actions = {};
        gltf.animations.forEach((clip) => {
            player.actions[clip.name] = player.mixer.clipAction(clip);
        });
        player.currentAction = null;
        playAction(player, 'idle');
    }, undefined, (err) => console.warn(`Could not load ${path}:`, err));
}

function applyCharacterSet(key) {
    const [first, second] = CHARACTER_SETS[key] || CHARACTER_SETS.sporty;
    loadCharacter(p1, first);
    loadCharacter(p2, second);
}

function animateCharacter(player, moving, dt) {
    if (!player.mixer) return;
    player.emoteTimer = Math.max(0, player.emoteTimer - dt);
    let name = moving ? 'sprint' : 'idle';
    if (player.swingTimer > 0) name = 'attack-melee-right';
    else if (player.emoteTimer > 0) name = player.emoteName;
    playAction(player, name);
    player.mixer.update(dt);
}

function cheer(winnerId) {
    [p1, p2].forEach((p) => {
        p.emoteName = p.id === winnerId ? 'emote-yes' : 'emote-no';
        p.emoteTimer = 1.6;
    });
}

// Team-coloured disc so each side is easy to tell apart.
function addTeamDisc(player) {
    const disc = new THREE.Mesh(
        new THREE.RingGeometry(0.48, 0.66, 32),
        new THREE.MeshBasicMaterial({ color: player.torsoMat.color, side: THREE.DoubleSide })
    );
    disc.material.color = player.torsoMat.color;    // follows the colour option
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.045;
    player.mesh.add(disc);
}
addTeamDisc(p1);
addTeamDisc(p2);
applyCharacterSet('sporty');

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
const winnerSubEl = document.getElementById('winner-sub');
const rematchBtnEl = document.getElementById('rematch-btn');
const clockEl = document.getElementById('match-clock');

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
    easyRules: false,
    firstPerson: false,
    botLevel: 'medium',
    gamesToWin: 2,
    wins: { 1: 0, 2: 0 },
    round: 1,
    roundOver: false,
    elapsed: 0,
    matchOver: false,
    resetDelay: 0
};

const botState = {
    serveTimer: 0,
    targetX: 0,
    targetZ: -4.2,
    decisionTimer: 0,
    seenShot: -1,
    willMiss: false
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
    shotCount: 0,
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

    document.getElementById('bot-level-field').style.display = useBot ? 'block' : 'none';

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
    // Tall, narrow windows: pull the camera back so the court still fits.
    const tall = camera.aspect < 0.9;
    camera.position.set(0, tall ? 19 : 15.5, tall ? 21 : 17.5);
    camera.lookAt(0, 0, tall ? 1.2 : 0);
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

function setPage(nextPage) {
    gameState.page = nextPage;
    if (hooks.page) hooks.page(nextPage);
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
    modeBadgeEl.textContent = gameState.p2IsBot ? `BOT: ${BOT_LEVELS[gameState.botLevel].label}` : '1 v 1';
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

function updateScoreboard() {
    [1, 2].forEach((id) => {
        document.getElementById(`card-p${id}`).classList.toggle('serving', gameState.server === id);
        document.getElementById(`p${id}-pips`).textContent = gameState.gamesToWin > 1
            ? '●'.repeat(gameState.wins[id]) + '○'.repeat(gameState.gamesToWin - gameState.wins[id])
            : '';
    });
    document.getElementById('round-label').textContent =
        gameState.gamesToWin > 1 ? `ROUND ${gameState.round}` : 'ONE GAME';
}

function formatTime(seconds) {
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function updateClock() {
    const text = formatTime(gameState.elapsed);
    if (clockEl.textContent !== text) clockEl.textContent = text;
}

// Called after every rally. Returns true when a game has just been won.
function checkMatchWinner() {
    const diff = Math.abs(gameState.p1Score - gameState.p2Score);
    if ((gameState.p1Score < WIN_SCORE && gameState.p2Score < WIN_SCORE) || diff < 2) return false;

    const winnerId = gameState.p1Score > gameState.p2Score ? 1 : 2;
    gameState.wins[winnerId] += 1;
    gameState.matchOver = true;
    gameState.pointActive = false;
    gameState.isServeState = false;
    gameState.roundOver = gameState.wins[winnerId] < gameState.gamesToWin;

    const winner = winnerId === 1 ? customNames.p1 : customNames.p2;
    const title = gameState.roundOver ? `${winner} wins round ${gameState.round}!` : `${winner} Wins!`;
    winnerTextEl.textContent = title;
    winnerSubEl.textContent =
        `Score ${gameState.p1Score}-${gameState.p2Score}  |  Match time ${formatTime(gameState.elapsed)}`;
    rematchBtnEl.textContent = gameState.roundOver ? 'Next Round' : 'Rematch';
    if (!gameState.roundOver && hooks.matchEnd) hooks.matchEnd(winnerId);
    winnerBannerEl.style.display = 'block';
    statusEl.textContent = title;
    updateScoreboard();
    sfx.win();
    return true;
}

// The button on the winner banner: next round if the match is still going, else a new match.
function continueMatch() {
    if (!gameState.roundOver) {
        resetMatch();
        return;
    }
    gameState.round += 1;
    gameState.roundOver = false;
    gameState.matchOver = false;
    gameState.p1Score = 0;
    gameState.p2Score = 0;
    winnerBannerEl.style.display = 'none';
    updateScoreUI();
    setupServe(gameState.round % 2 === 1 ? 1 : 2);    // players take turns serving first
}

function scoreOf(playerId) {
    return playerId === 1 ? gameState.p1Score : gameState.p2Score;
}

function nameOf(playerId) {
    return playerId === 1 ? customNames.p1 : customNames.p2;
}

// Even score serves from the server's right, odd from the left.
// P1 faces -z (right is +x); P2 faces +z (right is -x).
function getServeSideX(serverId) {
    const right = serverId === 1 ? 1 : -1;
    return scoreOf(serverId) % 2 === 0 ? right : -right;
}

function holdServeBall() {
    const server = gameState.server === 1 ? p1 : p2;
    const forward = gameState.server === 1 ? -1 : 1;
    ballState.x = server.mesh.position.x;
    ballState.y = SERVE_CONTACT_Y;
    ballState.z = server.mesh.position.z + forward * 0.6;
    ballState.prevZ = ballState.z;
}

function setupServe(serverId) {
    if (gameState.matchOver) return;
    gameState.server = serverId;
    gameState.pointActive = true;
    gameState.isServeState = true;
    gameState.resetDelay = 0;
    botState.serveTimer = 1.15;
    botState.decisionTimer = 0;
    botState.seenShot = -1;

    const server = serverId === 1 ? p1 : p2;
    const receiver = serverId === 1 ? p2 : p1;
    const serverEnd = serverId === 1 ? 1 : -1;
    const sideX = getServeSideX(serverId);

    server.mesh.position.set(sideX * SERVE_X, BASE_Y, serverEnd * (HALF_LENGTH + 0.85));
    receiver.mesh.position.set(-sideX * SERVE_X, BASE_Y, -serverEnd * 5.9);
    [p1, p2].forEach((p) => {
        p.volleyTimer = 0;
        p.dashTimer = 0;
        p.cooldown = 0;
    });

    p1.mesh.rotation.y = Math.PI;
    p2.mesh.rotation.y = 0;

    ballState.vx = 0;
    ballState.vy = 0;
    ballState.vz = 0;
    ballState.lastHitter = null;
    ballState.shotCount = 0;
    ballState.bouncesOnSide = { 1: 0, 2: 0 };
    ballState.hitNet = false;
    holdServeBall();

    const side = sideX === (serverId === 1 ? 1 : -1) ? 'right' : 'left';
    const score = `${scoreOf(serverId)}-${scoreOf(serverId === 1 ? 2 : 1)}`;
    let prompt = serverId === 1 ? ' — press Space or F!' : ' — press Enter or /!';
    if (serverId === 2 && gameState.p2IsBot) prompt = '';
    if (isTouch && prompt) prompt = ' — tap HIT!';
    statusEl.textContent = `${score}: ${nameOf(serverId)} serves from the ${side}${prompt}`;
    updateScoreboard();
    syncBallVisuals();
}

function resetMatch() {
    if (hooks.matchReset) hooks.matchReset();
    gameState.p1Score = 0;
    gameState.p2Score = 0;
    gameState.server = 1;
    gameState.matchOver = false;
    gameState.roundOver = false;
    gameState.wins = { 1: 0, 2: 0 };
    gameState.round = 1;
    gameState.elapsed = 0;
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

// Side-out scoring: only the server can score. If the receiver wins the rally, they take the serve.
function endRally(winnerId, reason) {
    if (!gameState.pointActive || gameState.matchOver) return;
    gameState.pointActive = false;
    gameState.isServeState = false;

    if (hooks.rallyEnd && hooks.rallyEnd(winnerId, reason)) {
        sfx.point();
        cheer(winnerId);
        return;
    }

    if (winnerId === gameState.server) {
        if (winnerId === 1) gameState.p1Score += 1;
        else gameState.p2Score += 1;
        updateScoreUI();
        statusEl.textContent = `Point to ${nameOf(winnerId)} — ${reason}`;
    } else {
        gameState.server = winnerId;
        statusEl.textContent = `Side out! ${nameOf(winnerId)} serves next — ${reason}`;
    }
    sfx.point();
    cheer(winnerId);
    updateScoreboard();

    if (!checkMatchWinner()) {
        gameState.resetDelay = 1.8;
    }
}

// --- 7. AIMING, HIT DETECTION & BOT AI ---
function isInKitchen(player) {
    return Math.abs(player.mesh.position.z) <= KITCHEN_LINE_Z + FOOT_REACH;
}

// Why hitting the ball right now would break a rule, or null if it is legal.
function findHitFault(player) {
    if (!ballState.lastHitter) return null;          // serving
    if (ballState.bouncesOnSide[player.id] > 0) return null;
    if (ballState.shotCount <= 2) return 'Two-bounce rule: let it bounce first!';
    if (isInKitchen(player)) return 'Kitchen fault: no volleys in the kitchen!';
    return null;
}

// Pick a flight time that lands on the target AND clears the net.
function aimShot(targetX, targetZ, flightTime) {
    const minNetY = NET_HEIGHT + BALL_RADIUS + 0.12;
    let t = flightTime;
    let vy = 0;
    for (let i = 0; i < 40; i++) {
        vy = (BALL_RADIUS - ballState.y + 0.5 * GRAVITY * t * t) / t;
        const netTime = t * (-ballState.z / (targetZ - ballState.z));
        const netY = ballState.y + vy * netTime - 0.5 * GRAVITY * netTime * netTime;
        if (netY >= minNetY) break;
        t += 0.03;
    }
    ballState.vx = (targetX - ballState.x) / t;
    ballState.vz = (targetZ - ballState.z) / t;
    ballState.vy = vy;
}

function triggerSwing(player, aimX, aimZ, isLob) {
    if (gameState.page !== 'game' || gameState.matchOver || !gameState.pointActive || player.cooldown > 0) return;

    player.cooldown = 0.22;
    player.swingTimer = 0.18;

    const lungeX = aimX;
    const lungeZ = aimZ !== 0 ? aimZ : (player.id === 1 ? -0.5 : 0.5);
    const lungeLen = Math.hypot(lungeX, lungeZ) || 1;
    player.dashX = lungeX / lungeLen;
    player.dashZ = lungeZ / lungeLen;
    player.dashTimer = gameState.isServeState ? 0 : 0.1;

    const isP1 = player.id === 1;
    const isServe = !ballState.lastHitter;
    const distXZ = Math.hypot(ballState.x - player.mesh.position.x, ballState.z - player.mesh.position.z);
    const onMySide = isP1 ? ballState.z > 0 : ballState.z < 0;
    const canReach = distXZ <= HIT_RADIUS && ballState.y <= 2.7 && onMySide;
    const myTurn = isServe ? gameState.server === player.id : ballState.lastHitter !== player.id;
    if (!canReach || !myTurn) {
        sfx.swing(false, false);
        return;
    }

    const fault = findHitFault(player);
    if (fault) {
        if (gameState.easyRules) {
            // Easy rules: the swing just misses and the player gets a hint.
            sfx.swing(false, false);
            statusEl.textContent = fault;
        } else {
            endRally(isP1 ? 2 : 1, fault);
        }
        return;
    }

    const isVolley = !isServe && ballState.bouncesOnSide[player.id] === 0;
    if (isVolley) {
        player.volleyTimer = MOMENTUM_TIME;
        player.dashTimer = 0;    // the automatic lunge must never carry a player into the kitchen
    }

    let targetX;
    let targetZ;
    if (isServe) {
        // Diagonal service box, past the kitchen line.
        const boxX = -Math.sign(getServeSideX(player.id));
        const offset = 1.5 + aimX * boxX * 0.8 + (Math.random() - 0.5) * 0.5;
        targetX = boxX * Math.max(0.4, Math.min(2.6, offset));
        const depth = isP1 ? -aimZ : aimZ;      // up the court = deeper serve
        targetZ = 4.4 + depth * 1.4 + (Math.random() - 0.5) * 0.5;
    } else {
        const halfW = COURT_WIDTH / 2 - 0.35;
        const scatter = 0.25 + 0.65 * (distXZ / HIT_RADIUS);   // stretched shots are less accurate
        targetX = aimX === 0 ? (Math.random() - 0.5) * 1.4 : aimX * halfW;
        const zNorm = isP1 ? (aimZ + 1) / 2 : (-aimZ + 1) / 2;
        targetZ = 1.5 + zNorm * 4.8;            // short aim = a dink into the kitchen
        targetX += (Math.random() - 0.5) * scatter;
        targetZ += (Math.random() - 0.5) * scatter;
    }
    if (isP1) targetZ = -targetZ;

    ballState.lastHitter = player.id;
    ballState.shotCount += 1;
    if (isServe) gameState.isServeState = false;

    aimShot(targetX, targetZ, isServe ? 0.72 : (isLob ? 0.95 : 0.56));
    ballState.bouncesOnSide = { 1: 0, 2: 0 };
    ballState.hitNet = false;

    sfx.swing(true, isLob);
    if (hooks.hit) hooks.hit(player, isServe, isLob);
    statusEl.textContent = isServe
        ? `${nameOf(player.id)} served! Let it bounce!`
        : `${nameOf(player.id)} ${isLob ? 'lobbed' : 'hit'} the ball!`;
}

// Where the ball will next touch the ground.
function predictLanding() {
    const h = Math.max(0, ballState.y - BALL_RADIUS);
    const t = (ballState.vy + Math.sqrt(ballState.vy * ballState.vy + 2 * GRAVITY * h)) / GRAVITY;
    return { x: ballState.x + ballState.vx * t, z: ballState.z + ballState.vz * t };
}

function updateBotController(dt) {
    if (!gameState.p2IsBot || gameState.matchOver) {
        return { moveX: 0, moveZ: 0 };
    }

    if (gameState.isServeState && gameState.server === 2) {
        botState.targetX = getServeSideX(2) * SERVE_X + Math.sin(performance.now() * 0.002) * 0.5;
        botState.targetZ = -(HALF_LENGTH + 0.85);

        botState.serveTimer -= dt;
        if (botState.serveTimer <= 0 && p2.cooldown <= 0) {
            triggerSwing(p2, Math.random() * 1.2 - 0.6, Math.random() * 1.2 - 0.6, false);
        }
    } else if (gameState.isServeState) {
        botState.targetX = p2.mesh.position.x;
        botState.targetZ = -5.9;
    } else {
        botState.decisionTimer -= dt;
        if (botState.decisionTimer <= 0) {
            botState.decisionTimer = BOT_LEVELS[gameState.botLevel].think;

            const incoming = ballState.lastHitter === 1;
            if (incoming && ballState.bouncesOnSide[2] === 0) {
                const landing = predictLanding();
                botState.targetX = landing.x;
                botState.targetZ = landing.z - 1.0;       // wait behind the bounce
            } else if (incoming) {
                botState.targetX = ballState.x + ballState.vx * 0.15;
                botState.targetZ = ballState.z - 0.35;
            } else {
                botState.targetX = ballState.x * 0.35;
                botState.targetZ = -4.4;
            }
        }

        // Decide once per incoming shot whether the bot fumbles it.
        if (ballState.lastHitter === 1 && botState.seenShot !== ballState.shotCount) {
            botState.seenShot = ballState.shotCount;
            botState.willMiss = ballState.shotCount > 1 &&
                Math.random() < BOT_LEVELS[gameState.botLevel].missChance;
        }

        // The bot plays the ball off the bounce, so it follows both rules.
        const distXZ = Math.hypot(ballState.x - p2.mesh.position.x, ballState.z - p2.mesh.position.z);
        if (gameState.pointActive && ballState.lastHitter === 1 && ballState.bouncesOnSide[2] > 0 &&
            distXZ <= HIT_RADIUS * 0.85 && ballState.y <= 2.6 && p2.cooldown <= 0 && !botState.willMiss) {
            const aim = BOT_LEVELS[gameState.botLevel].aim;
            triggerSwing(p2, (Math.random() * 2 - 1) * aim, (Math.random() * 2 - 1) * aim, false);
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

    if (!ballState.lastHitter) {
        holdServeBall();
        syncBallVisuals();
        return;
    }

    ballState.prevZ = ballState.z;
    ballState.vy -= GRAVITY * dt;
    ballState.x += ballState.vx * dt;
    ballState.y += (ballState.vy + 0.5 * GRAVITY * dt) * dt;   // same arc at any frame rate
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
        const bounceSideName = nameOf(bounceSidePlayer);
        const opponent = ballState.lastHitter === 1 ? 2 : 1;

        if (ballState.bouncesOnSide[bounceSidePlayer] >= 1) {
            endRally(ballState.lastHitter, `Double bounce on ${bounceSideName}'s side`);
            syncBallVisuals();
            return;
        }

        // A ball touching a line is in.
        const lineEdge = LINE_THICKNESS / 2;
        if (Math.abs(ballState.x) > COURT_WIDTH / 2 + lineEdge || Math.abs(ballState.z) > HALF_LENGTH + lineEdge) {
            endRally(opponent, 'Ball landed OUT');
            syncBallVisuals();
            return;
        }

        if (bounceSidePlayer === ballState.lastHitter) {
            endRally(opponent, ballState.hitNet ? 'Into the net' : 'Landed on own side');
            syncBallVisuals();
            return;
        }

        // The serve must land in the diagonal box; the kitchen line counts as a fault.
        if (ballState.shotCount === 1) {
            const boxX = -Math.sign(getServeSideX(ballState.lastHitter));
            if (ballState.x * boxX < -lineEdge || Math.abs(ballState.z) <= KITCHEN_LINE_Z + lineEdge) {
                endRally(opponent, 'Serve fault: outside the diagonal box');
                syncBallVisuals();
                return;
            }
        }

        if (hooks.bounce) hooks.bounce(ballState.z);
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
                endRally(ballState.lastHitter, `Unreturned ball after bounce on ${bouncedSideName}'s side`);
            } else {
                endRally(ballState.lastHitter === 1 ? 2 : 1, 'Ball went out of bounds');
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
    player.volleyTimer = Math.max(0, player.volleyTimer - dt);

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
    let minX = MIN_PLAYER_X;
    let maxX = MAX_PLAYER_X;
    if (gameState.isServeState && gameState.server === player.id) {
        // The server stays in their half of the baseline until the ball is hit.
        if (getServeSideX(player.id) > 0) minX = 0.15;
        else maxX = -0.15;
    }
    player.mesh.position.x = Math.max(minX, Math.min(maxX, player.mesh.position.x + vx * dt));
    player.mesh.position.z = Math.max(zBounds.minZ, Math.min(zBounds.maxZ, player.mesh.position.z + vz * dt));

    if (player.volleyTimer > 0 && !gameState.easyRules && isInKitchen(player)) {
        player.volleyTimer = 0;
        endRally(player.id === 1 ? 2 : 1, 'Kitchen fault: stepped in right after a volley!');
    }

    animateCharacter(player, len > 0, dt);
    const hop = len > 0 && !player.mixer ? Math.abs(Math.sin(elapsedTime * 14 + phaseOffset)) * 0.16 : 0;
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

function readMove(playerId) {
    const up = playerId === 1 ? 'KeyW' : 'ArrowUp';
    const down = playerId === 1 ? 'KeyS' : 'ArrowDown';
    const left = playerId === 1 ? 'KeyA' : 'ArrowLeft';
    const right = playerId === 1 ? 'KeyD' : 'ArrowRight';
    const x = (keys[right] ? 1 : 0) - (keys[left] ? 1 : 0);
    const z = (keys[down] ? 1 : 0) - (keys[up] ? 1 : 0);
    return { x, z };
}

function swing(playerId, isLob) {
    if (playerId === 2 && gameState.p2IsBot) return;
    const aim = readMove(playerId);
    triggerSwing(playerId === 1 ? p1 : p2, aim.x, aim.z, isLob);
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

rematchBtnEl.addEventListener('click', () => {
    continueMatch();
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
bindChipGroup('view-group', (btn) => { gameState.firstPerson = btn.dataset.view === 'first'; });
bindChipGroup('level-group', (btn) => { gameState.botLevel = btn.dataset.level; });
bindChipGroup('rounds-group', (btn) => {
    gameState.gamesToWin = Number(btn.dataset.games);
    if (gameState.optionsReturnTo === 'pause') resetMatch();    // new length, new match
});
bindChipGroup('character-group', (btn) => applyCharacterSet(btn.dataset.set));
bindChipGroup('rules-group', (btn) => { gameState.easyRules = btn.dataset.rules === 'easy'; });

window.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement ? document.activeElement.tagName : '';
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash'].includes(e.code)) {
        e.preventDefault();
    }

    if (gameState.page === 'game' && hooks.key && hooks.key(e)) return;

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
        if (gameState.matchOver) continueMatch();
        return;
    }

    if (e.code === 'KeyC') {
        toggleView();
        return;
    }

    if (e.code === 'Space' || e.code === 'KeyF') swing(1, Boolean(keys['ShiftLeft']));
    if (e.code === 'Enter' || e.code === 'Slash') swing(2, Boolean(keys['ShiftRight']));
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
        [-3.3, 0, 3.3].forEach((x) => addForestProp('fence.glb', x, -9.6, 3, 0));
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

function updateGame(dt, elapsed) {
    if (!gameState.pointActive && !gameState.matchOver && gameState.resetDelay > 0) {
        gameState.resetDelay -= dt;
        if (gameState.resetDelay <= 0) {
            setupServe(gameState.server);
        }
    }

    if (!gameState.matchOver) gameState.elapsed += dt;
    updateClock();

    const { x: p1MoveX, z: p1MoveZ } = readMove(1);
    let p2MoveX = 0;
    let p2MoveZ = 0;
    let p2Speed = P1_MOVE_SPEED;

    if (gameState.p2IsBot) {
        // In the tutorial the partner only serves when asked and never returns.
        const botCmd = hooks.botIdle && hooks.botIdle() ? { moveX: 0, moveZ: 0 } : updateBotController(dt);
        p2MoveX = botCmd.moveX;
        p2MoveZ = botCmd.moveZ;
        p2Speed = BOT_LEVELS[gameState.botLevel].speed;
    } else {
        ({ x: p2MoveX, z: p2MoveZ } = readMove(2));
    }

    updatePlayer(p1, p1MoveX, p1MoveZ, P1_MOVE_SPEED, dt, elapsed, 0);
    updatePlayer(p2, p2MoveX, p2MoveZ, p2Speed, dt, elapsed, 1.5);

    updateBallPhysics(dt);
}

// First person is for one player against the bot; two players share one screen.
let firstPersonShown = false;

const landingMarker = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.34, 24),
    new THREE.MeshBasicMaterial({ color: 0xffea00, side: THREE.DoubleSide })
);
landingMarker.rotation.x = -Math.PI / 2;
landingMarker.visible = false;
scene.add(landingMarker);

function updateCamera() {
    const firstPerson = gameState.firstPerson && gameState.p2IsBot;
    if (firstPerson !== firstPersonShown) {
        firstPersonShown = firstPerson;
        camera.fov = firstPerson ? 70 : 45;
        resizeRendererToViewport();    // also restores the court view camera

        // Hide your own body so it does not block the view. The paddle stays.
        p1.mesh.children.forEach((child) => {
            if (child !== p1.rig) child.visible = !firstPerson;
        });
        if (!firstPerson) {
            p1.body.forEach((part) => { part.visible = !p1.model; });
        }
    }

    landingMarker.visible = false;
    if (p1.model) p1.model.visible = !firstPerson;
    if (!firstPerson) return;

    p1.body.forEach((part) => { part.visible = false; });
    p1.mesh.rotation.y = Math.PI;

    const { x, z } = p1.mesh.position;
    camera.position.set(x, 2.2, z + 1.5);
    camera.lookAt(x * 0.5 + ballState.x * 0.2, 0.3, z - 7);

    // A yellow ring shows where the bot's shot will land.
    if (gameState.pointActive && ballState.lastHitter === 2 && ballState.bouncesOnSide[1] === 0) {
        const landing = predictLanding();
        landingMarker.position.set(landing.x, 0.05, landing.z);
        landingMarker.visible = true;
    }
}

function toggleView() {
    if (!gameState.p2IsBot) {
        statusEl.textContent = 'First-person view is for playing against the bot.';
        return;
    }
    gameState.firstPerson = !gameState.firstPerson;
    document.querySelectorAll('#view-group .chip-btn').forEach((btn) => {
        btn.classList.toggle('active', (btn.dataset.view === 'first') === gameState.firstPerson);
    });
}

function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    if (gameState.page === 'game') {
        const frozen = hooks.frame ? hooks.frame(dt) : false;
        if (!frozen) updateGame(dt, elapsed);
        updateCamera();
        renderer.render(scene, camera);
    }
}

animate();
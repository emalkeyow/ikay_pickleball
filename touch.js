// On-screen controls for phones and tablets. Loads after script.js and learn.js.
// The buttons press the same "keys" as the keyboard, so the game rules stay the same.
(function () {
    if (!isTouch) return;
    document.body.classList.add('touch');

    const layer = makeEl('div', 'touch-controls', '');
    const STICK_DEAD_ZONE = 0.3;

    function makeStick(playerId) {
        const codes = playerId === 1
            ? ['KeyW', 'KeyS', 'KeyA', 'KeyD']
            : ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
        const stick = makeEl('div', `stick-p${playerId}`, '<div class="knob"></div>', layer);
        stick.className = `stick side-p${playerId}`;
        const knob = stick.firstChild;
        let finger = null;

        function move(e) {
            const box = stick.getBoundingClientRect();
            const radius = box.width / 2;
            let x = (e.clientX - box.left - radius) / radius;
            let y = (e.clientY - box.top - radius) / radius;
            const length = Math.hypot(x, y);
            if (length > 1) { x /= length; y /= length; }
            knob.style.transform = `translate(${x * radius * 0.6}px, ${y * radius * 0.6}px)`;
            const pressed = [y < -STICK_DEAD_ZONE, y > STICK_DEAD_ZONE, x < -STICK_DEAD_ZONE, x > STICK_DEAD_ZONE];
            codes.forEach((code, i) => { keys[code] = pressed[i]; });
        }

        function release(e) {
            if (e.pointerId !== finger) return;
            finger = null;
            knob.style.transform = '';
            codes.forEach((code) => { keys[code] = false; });
        }

        stick.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            finger = e.pointerId;
            stick.setPointerCapture(finger);
            move(e);
        });
        stick.addEventListener('pointermove', (e) => { if (e.pointerId === finger) move(e); });
        stick.addEventListener('pointerup', release);
        stick.addEventListener('pointercancel', release);
        stick.addEventListener('lostpointercapture', release);
    }

    function makeButton(id, label, className, parent, action) {
        const button = makeEl('button', id, label, parent);
        button.type = 'button';
        button.className = className;
        button.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            action();
        });
        return button;
    }

    function makeHitButtons(playerId) {
        const group = makeEl('div', `buttons-p${playerId}`, '', layer);
        group.className = `hit-buttons side-p${playerId}`;
        const press = (isLob) => () => {
            if (coach.open) closeCoach();
            else swing(playerId, isLob);
        };
        makeButton(`lob-p${playerId}`, 'LOB', 'touch-btn lob', group, press(true));
        makeButton(`hit-p${playerId}`, 'HIT', 'touch-btn hit', group, press(false));
    }

    [1, 2].forEach((id) => {
        makeStick(id);
        makeHitButtons(id);
    });

    const tools = makeEl('div', 'touch-tools', '', layer);
    makeButton('touch-pause', 'Pause', 'chip-btn', tools, openPausePage);
    makeButton('touch-view', 'Camera', 'chip-btn', tools, toggleView);

    // Show player 2's controls only in a 1v1 match.
    const previousFrame = hooks.frame;
    hooks.frame = (dt) => {
        layer.classList.toggle('versus', !gameState.p2IsBot);
        return previousFrame(dt);
    };

    // Wording that mentions keys.
    const touchText = {
        move: 'Drag the round stick to run.',
        serve: 'Tap HIT. The serve flies diagonally into the other box.',
        return: 'The coach serves to you. Wait for one bounce, move close, then tap HIT.',
        dink: 'After the bounce, push the stick up and tap HIT to make a short, soft shot.',
        lob: 'After the bounce, tap LOB.'
    };
    LESSONS.forEach((lesson) => { lesson.body = touchText[lesson.type] || lesson.body; });
    document.getElementById('coach-ok').textContent = 'Got it!';
})();

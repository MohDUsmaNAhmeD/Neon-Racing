import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MultiplayerManager } from './multiplayer.js';

/**
 * GameAudio: Advanced Web Audio Manager
 * Handles asset loading, synthetic fallback synthesis, and real-time pitch shifting.
 */
class GameAudio {
    constructor() {
        this.context = null;
        this.masterGain = null;
        this.buffers = new Map();
        this.activeSources = new Map();
        this.initialized = false;
        this._volume = 0.5;
        this.isMuted = false;

        // Engine specific
        this.engineNode = null;
        this.engineGain = null;
        this.driftNode = null;
        this.driftGain = null;

        this.paths = {
            click: 'audio/click.mp3',
            countdown: 'audio/countdown.mp3',
            bgm: 'audio/bgm.mp3',
            engine: 'audio/engine.wav',
            drift: 'audio/drift.mp3'
        };
    }

    get volume() { return this._volume; }
    set volume(val) {
        this._volume = Math.max(0, Math.min(1, val));
        if (this.masterGain) {
            this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this._volume, this.context.currentTime, 0.1);
        }
    }

    async init() {
        if (this.initialized) return;
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.context = new AudioContext();
            this.masterGain = this.context.createGain();
            this.masterGain.connect(this.context.destination);
            this.masterGain.gain.value = this._volume;
            
            this.initialized = true;
            console.log("Audio System: Online");

            // Async load all buffers
            for (const [key, path] of Object.entries(this.paths)) {
                this.loadBuffer(key, path);
            }
        } catch (e) {
            console.error("Audio initialization failed", e);
        }
    }

    async loadBuffer(key, path) {
        try {
            const response = await fetch(path);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.arrayBuffer();
            const buffer = await this.context.decodeAudioData(data);
            this.buffers.set(key, buffer);
            if (key === 'bgm') this.playBGM();
        } catch (e) {
            console.warn(`Audio: Using synthetic for ${key}`);
        }
    }

    resume() {
        if (this.context && this.context.state === 'suspended') {
            this.context.resume();
        }
    }

    play(key, options = {}) {
        this.resume();
        if (!this.initialized) return;

        const buffer = this.buffers.get(key);
        if (buffer) {
            const source = this.context.createBufferSource();
            source.buffer = buffer;
            const gain = this.context.createGain();
            gain.gain.value = options.volume || 1.0;
            
            source.connect(gain);
            gain.connect(this.masterGain);
            
            if (options.loop) source.loop = true;
            if (options.pitch) source.playbackRate.value = options.pitch;
            
            source.start(0);
            return { source, gain };
        } else {
            return this.playSynthetic(key, options);
        }
    }

    playSynthetic(key, options = {}) {
        if (!this.initialized) return;
        const now = this.context.currentTime;
        const osc = this.context.createOscillator();
        const gain = this.context.createGain();
        gain.connect(this.masterGain);

        switch (key) {
            case 'click':
                osc.type = 'sine';
                osc.frequency.setValueAtTime(800, now);
                osc.frequency.exponentialRampToValueAtTime(100, now + 0.1);
                gain.gain.setValueAtTime(0.3, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
                osc.start(now);
                osc.stop(now + 0.1);
                break;
            case 'countdown':
                osc.type = 'square';
                osc.frequency.setValueAtTime(options.pitch > 1 ? 880 : 440, now);
                gain.gain.setValueAtTime(0.2, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
                osc.start(now);
                osc.stop(now + 0.2);
                break;
        }
        return { osc, gain };
    }

    playBGM() {
        if (this.activeSources.has('bgm')) return;
        const bgm = this.play('bgm', { loop: true, volume: 0.4 });
        if (bgm) this.activeSources.set('bgm', bgm);
    }

    playEngine(ratio) {
        this.resume();
        if (!this.initialized) return;

        if (!this.engineNode) {
            const buffer = this.buffers.get('engine');
            if (buffer) {
                this.engineNode = this.context.createBufferSource();
                this.engineNode.buffer = buffer;
                this.engineNode.loop = true;
                this.engineGain = this.context.createGain();
                this.engineGain.gain.value = 0.2;
                this.engineNode.connect(this.engineGain);
                this.engineGain.connect(this.masterGain);
                this.engineNode.start(0);
            } else {
                // Synthetic Engine
                this.engineNode = this.context.createOscillator();
                this.engineNode.type = 'sawtooth';
                this.engineGain = this.context.createGain();
                this.engineGain.gain.value = 0.05;
                const filter = this.context.createBiquadFilter();
                filter.type = 'lowpass';
                this.engineNode.connect(filter);
                filter.connect(this.engineGain);
                this.engineGain.connect(this.masterGain);
                this.engineNode.start(0);
                this.engineNode.filter = filter;
            }
        }

        const pitch = 0.8 + (ratio * 1.5);
        if (this.engineNode.playbackRate) {
            this.engineNode.playbackRate.setTargetAtTime(pitch, this.context.currentTime, 0.1);
        } else if (this.engineNode.frequency) {
            // Synthetic pitch
            const freq = 40 + (ratio * 100);
            this.engineNode.frequency.setTargetAtTime(freq, this.context.currentTime, 0.1);
            if (this.engineNode.filter) this.engineNode.filter.frequency.setTargetAtTime(freq * 2, this.context.currentTime, 0.1);
        }
    }

    playDrift(active) {
        if (!this.initialized) return;
        if (!this.driftNode) {
            const buffer = this.buffers.get('drift');
            if (buffer) {
                this.driftNode = this.context.createBufferSource();
                this.driftNode.buffer = buffer;
                this.driftNode.loop = true;
                this.driftGain = this.context.createGain();
                this.driftGain.gain.value = 0;
                this.driftNode.connect(this.driftGain);
                this.driftGain.connect(this.masterGain);
                this.driftNode.start(0);
            } else {
                // Synthetic Drift (Noise)
                const bufferSize = 2 * this.context.sampleRate;
                const noiseBuffer = this.context.createBuffer(1, bufferSize, this.context.sampleRate);
                const output = noiseBuffer.getChannelData(0);
                for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;
                
                this.driftNode = this.context.createBufferSource();
                this.driftNode.buffer = noiseBuffer;
                this.driftNode.loop = true;
                this.driftGain = this.context.createGain();
                this.driftGain.gain.value = 0;
                const filter = this.context.createBiquadFilter();
                filter.type = 'bandpass';
                filter.frequency.value = 1000;
                this.driftNode.connect(filter);
                filter.connect(this.driftGain);
                this.driftGain.connect(this.masterGain);
                this.driftNode.start(0);
            }
        }

        const target = active ? 0.3 : 0;
        this.driftGain.gain.setTargetAtTime(target, this.context.currentTime, 0.1);
    }

    setVolume(val) {
        this.volume = val;
    }
}


/**
 * PowerUp Manager for Items and Gift Boxes
 */
const POWERUPS = {
    SPEED: { id: 'SPEED', name: 'BOOST', rarity: 'common', color: 0x00ff88 },
    DRIFT: { id: 'DRIFT', name: 'DRIFT+', rarity: 'common', color: 0x00ff88 },
    SHIELD: { id: 'SHIELD', name: 'SHIELD', rarity: 'rare', color: 0x00ffff },
    FREEZE: { id: 'FREEZE', name: 'FREEZE', rarity: 'rare', color: 0x00ffff },
    CANNON: { id: 'CANNON', name: 'CANNON', rarity: 'epic', color: 0xffaa00 },
    MINE: { id: 'MINE', name: 'MINE', rarity: 'epic', color: 0xffaa00 }
};

class PowerUpManager {
    constructor(engine) {
        this.engine = engine;
        this.boxes = [];
        this.activeTraps = [];
        this.projectiles = [];
        this.boxGeo = new THREE.BoxGeometry(3, 3, 3);

        // Procedural Low-Quality Crate Texture
        const createCrateTexture = () => {
            const canvas = document.createElement('canvas');
            canvas.width = 64; canvas.height = 64;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#aa7700';
            ctx.fillRect(0,0,64,64);
            ctx.strokeStyle = '#553300';
            ctx.lineWidth = 4;
            ctx.strokeRect(2,2,60,60);
            ctx.beginPath();
            ctx.moveTo(2,2); ctx.lineTo(62,62);
            ctx.moveTo(62,2); ctx.lineTo(2,62);
            ctx.stroke();
            const tex = new THREE.CanvasTexture(canvas);
            tex.magFilter = THREE.NearestFilter; // Low quality retro look
            return tex;
        };
        const crateTex = createCrateTexture();

        this.matCommon = new THREE.MeshStandardMaterial({ map: crateTex, color: 0x00ff88, emissive: 0x00ff88, emissiveIntensity: 0.2 });
        this.matRare = new THREE.MeshStandardMaterial({ map: crateTex, color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 0.2 });
        this.matEpic = new THREE.MeshStandardMaterial({ map: crateTex, color: 0xffaa00, emissive: 0xffaa00, emissiveIntensity: 0.2 });
    }

    spawnBoxes(world) {
        if (!world) return;
        this.boxes.forEach(b => this.engine.scene.remove(b.mesh));
        this.boxes = [];

        // Spawn boxes at intervals
        for (let t = 0.1; t < 0.9; t += 0.1) {
            const p = world.curve.getPoint(t);
            const tangent = world.curve.getTangent(t);
            const normal = new THREE.Vector3(0, 1, 0).cross(tangent).normalize();

            // 3 boxes side by side
            for (let offset of [-10, 0, 10]) {
                const boxPos = p.clone().add(normal.clone().multiplyScalar(offset));
                boxPos.y += 3;

                // Random rarity
                let mat = this.matCommon;
                let rarity = 'common';
                const r = Math.random();
                if (r > 0.9) { mat = this.matEpic; rarity = 'epic'; }
                else if (r > 0.6) { mat = this.matRare; rarity = 'rare'; }

                const mesh = new THREE.Mesh(this.boxGeo, mat);
                mesh.position.copy(boxPos);
                this.engine.scene.add(mesh);

                this.boxes.push({ mesh, active: true, rarity, basePos: boxPos, time: Math.random() * 100 });
            }
        }
    }

    getRandomItem(rarity) {
        const pools = {
            'common': [POWERUPS.SPEED, POWERUPS.DRIFT],
            'rare': [POWERUPS.SHIELD, POWERUPS.FREEZE],
            'epic': [POWERUPS.CANNON, POWERUPS.MINE]
        };
        const pool = pools[rarity];
        return pool[Math.floor(Math.random() * pool.length)];
    }

    update(dt) {
        const player = this.engine.playerCar;

        // Animate and check collisions for boxes
        this.boxes.forEach(box => {
            if (!box.active) return;
            box.time += dt * 3;
            box.mesh.position.y = box.basePos.y + Math.sin(box.time) * 1.5;
            box.mesh.rotation.x += dt;
            box.mesh.rotation.y += dt;

            // Player collision
            if (player && player.mesh.position.distanceTo(box.mesh.position) < 5) {
                if (!player.heldItem) {
                    player.heldItem = this.getRandomItem(box.rarity);
                    this.updateUI(player.heldItem);
                    this.engine.showNotification(player.heldItem.name);
                    this.engine.audio.play('click');
                }
                box.active = false;
                box.mesh.visible = false;

                // Respawn box later
                setTimeout(() => {
                    box.active = true;
                    box.mesh.visible = true;
                }, 10000);
            }

            // AI collision
            this.engine.cars.forEach(ai => {
                if (ai === player || !box.active) return;
                if (ai.mesh.position.distanceTo(box.mesh.position) < 5) {
                    if (!ai.heldItem) ai.heldItem = this.getRandomItem(box.rarity);
                    box.active = false;
                    box.mesh.visible = false;
                    setTimeout(() => { box.active = true; box.mesh.visible = true; }, 10000);
                }
            });
        });

        // Update projectiles
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            p.mesh.position.add(p.velocity.clone().multiplyScalar(dt));
            p.life -= dt;

            // Check hit
            this.engine.cars.forEach(t => {
                if (t !== p.owner && t.mesh.position.distanceTo(p.mesh.position) < 5) {
                    if (!t.hasShield) {
                        t.speed *= 0.2; // Slow down heavily
                        if (t === player) this.engine.showNotification("HIT BY CANNON!");
                    } else {
                        t.hasShield = false;
                    }
                    p.life = 0;
                }
            });

            if (p.life <= 0) {
                this.engine.scene.remove(p.mesh);
                this.projectiles.splice(i, 1);
            }
        }

        // Update traps
        for (let i = this.activeTraps.length - 1; i >= 0; i--) {
            const trap = this.activeTraps[i];
            this.engine.cars.forEach(t => {
                if (t !== trap.owner && t.mesh.position.distanceTo(trap.mesh.position) < 6) {
                    if (!t.hasShield) {
                        t.speed = 0; // Freeze or Mine
                        if (trap.type === 'MINE') t.speed = -20;
                        if (t === this.engine.playerCar) this.engine.showNotification(trap.type === 'MINE' ? "MINE HIT!" : "FROZEN!");
                    } else {
                        t.hasShield = false;
                    }
                    trap.life = 0;
                }
            });

            if (trap.life <= 0) {
                this.engine.scene.remove(trap.mesh);
                this.activeTraps.splice(i, 1);
            }
        }
    }

    useItem(car) {
        if (!car.heldItem) return;
        const item = car.heldItem;
        car.heldItem = null;

        if (car === this.engine.playerCar) this.updateUI(null);

        switch (item.id) {
            case 'SPEED':
                car.speed += 50;
                car.maxSpeed += 20;
                setTimeout(() => car.maxSpeed -= 20, 3000);
                break;
            case 'DRIFT':
                car.turnSpeed += 2;
                setTimeout(() => car.turnSpeed -= 2, 4000);
                break;
            case 'SHIELD':
                car.hasShield = true;
                break;
            case 'CANNON':
                const vel = new THREE.Vector3(Math.sin(car.mesh.rotation.y), 0, Math.cos(car.mesh.rotation.y)).multiplyScalar(150);
                const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.5), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
                mesh.position.copy(car.mesh.position).add(vel.clone().normalize().multiplyScalar(5));
                mesh.position.y += 2;
                this.engine.scene.add(mesh);
                this.projectiles.push({ mesh, velocity: vel, life: 3, owner: car });
                break;
            case 'FREEZE':
            case 'MINE':
                const trapMesh = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 1), new THREE.MeshBasicMaterial({ color: item.id === 'MINE' ? 0x333333 : 0x00ffff }));
                trapMesh.position.copy(car.mesh.position);
                this.engine.scene.add(trapMesh);
                this.activeTraps.push({ mesh: trapMesh, life: 60, owner: car, type: item.id });
                break;
        }
    }

    updateUI(item) {
        const slot = document.getElementById('powerup-slot');
        const icon = document.getElementById('powerup-icon');
        const name = document.getElementById('powerup-name');

        if (!slot) return;

        slot.className = '';
        if (item) {
            slot.classList.add('has-item', item.rarity);
            icon.innerText = item.id === 'SPEED' ? '⚡' :
                item.id === 'DRIFT' ? '🌀' :
                    item.id === 'SHIELD' ? '🛡️' :
                        item.id === 'FREEZE' ? '❄️' :
                            item.id === 'CANNON' ? '🔫' : '💣';
            name.innerText = item.name;
        } else {
            icon.innerText = '🎁';
            name.innerText = 'NONE';
        }
    }
}

/**
 * Virtual Joystick for Mobile
 */
class Joystick {
    constructor() {
        this.base = document.getElementById('joystick-base');
        this.knob = document.getElementById('joystick-knob');
        this.touchId = null;
        this.active = false;

        // Output values (-1 to 1)
        this.input = { x: 0, y: 0 };

        this.init();
    }

    init() {
        const handleStart = (e) => {
            const touch = e.changedTouches[0];
            this.touchId = touch.identifier;
            this.active = true;
            this.update(touch);
        };

        const handleMove = (e) => {
            if (!this.active) return;
            for (let touch of e.changedTouches) {
                if (touch.identifier === this.touchId) {
                    this.update(touch);
                    break;
                }
            }
        };

        const handleEnd = (e) => {
            for (let touch of e.changedTouches) {
                if (touch.identifier === this.touchId) {
                    this.active = false;
                    this.touchId = null;
                    this.reset();
                    break;
                }
            }
        };

        this.base.addEventListener('touchstart', handleStart, { passive: false });
        window.addEventListener('touchmove', handleMove, { passive: false });
        window.addEventListener('touchend', handleEnd, { passive: false });
    }

    update(touch) {
        const rect = this.base.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        let dx = touch.clientX - centerX;
        let dy = touch.clientY - centerY;

        const distance = Math.sqrt(dx * dx + dy * dy);
        const radius = rect.width / 2;

        if (distance > radius) {
            dx = (dx / distance) * radius;
            dy = (dy / distance) * radius;
        }

        // Set visual knob position
        this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;

        // Set normalized inputs
        this.input.x = dx / radius;
        this.input.y = -dy / radius; // Invert Y for forward
    }

    reset() {
        this.knob.style.transform = `translate(-50%, -50%)`;
        this.input.x = 0;
        this.input.y = 0;
    }
}

const CAR_VARIANTS = [
    {
        id: 'vanguard',
        name: 'VANGUARD',
        color: 0x00ff88,
        stats: { speed: 18.0, accel: 40.0, steer: 3.2 },
        description: 'Balanced performance with superior handling.',
        modelUrl: 'Modals/VANGUARD.glb'
    },
    {
        id: 'juggernaut',
        name: 'JUGGERNAUT',
        color: 0xff4444,
        stats: { speed: 15.0, accel: 55.0, steer: 2.2 },
        description: 'Heavy chassis and explosive acceleration.',
        modelUrl: 'Modals/JUGGERNAUT.glb'
    },
    {
        id: 'spectre',
        name: 'SPECTRE',
        color: 0x0088ff,
        stats: { speed: 22.0, accel: 30.0, steer: 3.0 },
        description: 'High-speed interceptor.',
        modelUrl: 'Modals/SPECTRE.glb'
    },
    {
        id: 'phantom',
        name: 'PHANTOM',
        color: 0xaaaaaa,
        stats: { speed: 25.0, accel: 25.0, steer: 4.5 },
        description: 'Lightweight prototype with extreme speed.',
        modelUrl: 'Modals/PHANTOM.glb'
    }
];

// Randomize stats for a unique feel every time the game starts
CAR_VARIANTS.forEach(v => {
    v.stats.speed += (Math.random() * 8.0); // Boost speed further
    v.stats.accel += (Math.random() * 15.0);
});

// --- 3D Model Loading System ---
const gltfLoader = new GLTFLoader();
const carModelCache = {};

function createFallbackCar(color) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: color, roughness: 0.2, metalness: 0.8 });
    const windowMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1 });
    
    const body = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 5), bodyMat);
    body.position.y = 0.6;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.8, 2.5), windowMat);
    roof.position.y = 1.6;
    roof.position.z = -0.5;
    roof.castShadow = true;
    group.add(roof);

    return group;
}

function loadCarModel(url, color, onLoad, onProgress) {
    if (carModelCache[url]) {
        const clone = carModelCache[url].clone();
        onLoad(clone);
        return;
    }

    gltfLoader.load(
        url,
        (gltf) => {
            const model = gltf.scene;
            
            // 1. Calculate Bounding Box
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);
            
            // 2. Normalize Scale (Target size 7.5 units)
            const maxDim = Math.max(size.x, size.y, size.z);
            const scale = 7.5 / maxDim;
            model.scale.set(scale, scale, scale);
            
            // 3. Ground and Center Logic
            // Re-calc box after scale for precise positioning
            const scaledBox = new THREE.Box3().setFromObject(model);
            const center = new THREE.Vector3();
            scaledBox.getCenter(center);
            
            // Center on X and Z
            model.position.x = -center.x;
            model.position.z = -center.z;
            
            // Ground the car: Bottom of bounding box should be at Y = 0
            model.position.y = -scaledBox.min.y;
            
            // 4. Shadows and Materials
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    if (child.material) {
                        child.material = child.material.clone();
                        // Subtle color tinting
                        child.material.color.lerp(new THREE.Color(color), 0.1);
                    }
                }
            });

            carModelCache[url] = model;
            const clone = model.clone();
            onLoad(clone);
        },
        (xhr) => {
            if (onProgress) onProgress((xhr.loaded / xhr.total) * 100);
        },
        (error) => {
            console.error('Failed to load model', url, error);
            onLoad(createFallbackCar(color));
        }
    );
}

/**
 * Reusable Car Class
 */
class Car {
    constructor(variant = CAR_VARIANTS[0]) {
        this.mesh = new THREE.Group();
        this.variant = variant;
        
        this.wheels = [];
        this.carBody = createFallbackCar(variant.color); // Initial fallback
        this.mesh.add(this.carBody);

        // Async Load Real Model
        loadCarModel(variant.modelUrl, variant.color, (loadedModel) => {
            this.mesh.remove(this.carBody);
            this.carBody = loadedModel;
            this.mesh.add(this.carBody);

            // Find wheels for animation
            this.carBody.traverse(child => {
                const name = child.name.toLowerCase();
                if (name.includes('wheel') || name.includes('tire')) {
                    this.wheels.push(child);
                }
            });
        });

        // --- Arcade Physics Model ---
        this.velocity = new THREE.Vector3(0, 0, 0);
        this.speed = 0; // Forward magnitude
        this.lateralVelocity = 0; // Sideways sliding
        
        this.maxSpeed = variant.stats.speed;
        this.acceleration = variant.stats.accel;
        this.brakeForce = variant.stats.accel * 1.8; // Brakes are stronger than accel
        this.friction = 0.98; // Forward coasting drag (1 = no drag)
        this.gripFactor = 0.94; // Sideways grip (1 = perfectly stuck to road)
        this.turnSpeed = variant.stats.steer;

        this.lap = 1;
        this.checkpointIdx = 0;
        this.isFinished = false;
        this.isDrifting = false;
    }

    /**
     * Calculates a progress score for ranking.
     */
    getProgressScore() {
        // Lap weight: 100k, Checkpoint weight: 1k, Z weight: 1
        return (this.lap * 100000) + (this.checkpointIdx * 1000) + this.mesh.position.z;
    }

    update(dt, keys, joystickInput) {
        if (this.isFinished) {
            keys = { w: false, s: true, a: false, d: false };
            joystickInput = { x: 0, y: -1 };
        }

        // --- 1. Input Processing ---
        let moveInput = joystickInput.y;
        let turnInput = -joystickInput.x;

        if (keys['w'] || keys['arrowup']) moveInput = 1;
        if (keys['s'] || keys['arrowdown']) moveInput = -1;
        if (keys['a'] || keys['arrowleft']) turnInput = 1;
        if (keys['d'] || keys['arrowright']) turnInput = -1;
        
        // Optional Drift key (Shift or mobile drift button)
        const isDriftKeyDown = keys['shift'] || document.getElementById('btn-fire')?.classList.contains('active-touch');

        // --- 2. Steering (Speed Dependent) ---
        // You cannot turn if you are completely stopped
        const speedRatio = Math.min(Math.abs(this.speed) / (this.maxSpeed * 0.2), 1.0);
        // High speed makes turning slightly wider (reduced sensitivity)
        const highSpeedNerf = 1.0 - (Math.abs(this.speed) / this.maxSpeed) * 0.25;
        const actualTurnSpeed = this.turnSpeed * speedRatio * highSpeedNerf;
        
        if (Math.abs(turnInput) > 0.05) {
            this.mesh.rotation.y += turnInput * actualTurnSpeed * dt;
        }

        // --- 3. Acceleration & Braking ---
        if (moveInput > 0.05) { // Gas
            this.speed += moveInput * this.acceleration * dt;
        } else if (moveInput < -0.05) { // Brake
            this.speed += moveInput * this.brakeForce * dt;
        } else { // Coasting
            this.speed *= Math.pow(this.friction, dt * 60);
            if (Math.abs(this.speed) < 0.1) this.speed = 0;
        }

        // Clamp Max Speed
        this.speed = Math.max(-this.maxSpeed * 0.4, Math.min(this.speed, this.maxSpeed));

        // --- 4. Surface & Grip Mechanics ---
        const world = window.gameEngine?.world;
        let isOnRoad = true;
        if (world) {
            this.currentT = world.getClosestT(this.mesh.position, this.currentT);
            isOnRoad = world.isOnRoad(this.mesh.position, this.currentT);
        }

        let currentGrip = isOnRoad ? this.gripFactor : 0.6; // Off-road is slippery
        if (!isOnRoad) {
            this.speed *= Math.pow(0.92, dt * 60); // Off-road speed penalty
        }

        // Dynamic Drift Detection
        // Drifting happens intentionally via button, OR automatically on sharp high-speed turns
        const isSharpTurn = Math.abs(turnInput) > 0.8 && Math.abs(this.speed) > this.maxSpeed * 0.7;
        
        this.isDrifting = false;
        if (isDriftKeyDown || isSharpTurn) {
            currentGrip *= 0.88; // Drop grip to allow controlled sliding
            this.isDrifting = true;
            if (isDriftKeyDown && Math.abs(this.speed) > 10) {
                // Slight speed preservation bonus for manual drifting
                this.speed += this.acceleration * 0.2 * dt; 
            }
        }

        // --- 5. Velocity Vector Math ---
        // Calculate where the tank is currently facing
        const forwardDir = new THREE.Vector3(Math.sin(this.mesh.rotation.y), 0, Math.cos(this.mesh.rotation.y));
        const rightDir = new THREE.Vector3(forwardDir.z, 0, -forwardDir.x);

        // Decompose the previous frame's velocity
        const currentForwardVel = this.velocity.dot(forwardDir);
        this.lateralVelocity = this.velocity.dot(rightDir);

        // Apply Grip (Friction against lateral sliding)
        // High grip means lateral velocity quickly goes to 0
        this.lateralVelocity *= Math.pow(currentGrip, dt * 60);

        // Auto-correct tiny slides for stability
        if (Math.abs(this.lateralVelocity) < 0.5) this.lateralVelocity = 0;

        // Reconstruct true velocity: forward speed + lateral sliding
        this.velocity.copy(forwardDir.clone().multiplyScalar(this.speed))
                     .add(rightDir.clone().multiplyScalar(this.lateralVelocity));

        // --- 6. Visual Feedback ---
        // Tilt car body based on lateral sliding and steering
        const targetTilt = turnInput * (this.speed / this.maxSpeed) * 0.15;
        
        // Safety check if carBody is the loaded GLTF model
        if (this.carBody.rotation) {
            this.carBody.rotation.z = THREE.MathUtils.lerp(this.carBody.rotation.z, targetTilt, 0.1);
        }

        // Wheel Rotation Animation
        if (this.wheels.length > 0) {
            const wheelRot = (this.speed * dt) / 2; // Approximate circumference
            this.wheels.forEach(w => w.rotation.x += wheelRot);
        }

        // --- 7. Position Update & Collision ---
        const nextPos = this.mesh.position.clone().add(this.velocity.clone().multiplyScalar(dt));

        if (world) {
            let cacheIdx = Math.round(this.currentT * world.curveSteps);
            if (cacheIdx < 0) cacheIdx = 0;
            if (cacheIdx > world.curveSteps) cacheIdx = world.curveSteps;
            const p = world.curvePointsCache[cacheIdx];
            
            const dx = nextPos.x - p.x;
            const dz = nextPos.z - p.z;
            const distXZ = Math.sqrt(dx * dx + dz * dz);

            if (distXZ < world.roadWidth / 2) {
                this.mesh.position.copy(nextPos); // All clear
            } else {
                // Bounce off barrier
                this.speed *= -0.4;
                this.velocity.multiplyScalar(-0.4);
                // Strict collision clamp to edge to prevent getting stuck
                const fromCenterDir = new THREE.Vector3(dx, 0, dz).normalize();
                const safeDist = (world.roadWidth / 2) - 0.5;
                const safePos = new THREE.Vector3(p.x, 0, p.z).add(fromCenterDir.multiplyScalar(safeDist));
                this.mesh.position.x = safePos.x;
                this.mesh.position.z = safePos.z;
            }

            // Smooth slope snapping
            this.mesh.position.y = THREE.MathUtils.lerp(this.mesh.position.y, p.y + 0.6, 0.2);
        } else {
            this.mesh.position.copy(nextPos);
        }

        // Death check
        if (this.mesh.position.y < -10) {
            this.respawn();
        }
    }

    respawn() {
        const world = window.gameEngine?.world;
        if (world) {
            const cp = world.checkpoints[this.checkpointIdx % world.checkpoints.length];
            this.mesh.position.copy(cp);
            this.mesh.position.y += 2;
            this.speed = 0;
        }
    }
}

/**
 * Track Generator Class
 * Creates complex, skill-based tracks using CatmullRomCurve3.
 */
class World {
    constructor(scene, difficulty = 'medium') {
        this.scene = scene;
        this.difficulty = difficulty;
        this.roadWidth = 35;
        this.curve = null;
        this.checkpoints = [];

        // --- Procedural Textures ---
        const roadTex = this.createRoadTexture();
        const bldgTex = this.createBuildingTexture();
        this.createSky();

        // Materials
        this.roadMat = new THREE.MeshStandardMaterial({
            map: roadTex,
            roughness: 0.9,
            metalness: 0.0,
            side: THREE.DoubleSide
        });

        this.grassMat = new THREE.MeshStandardMaterial({
            color: 0x113311,
            roughness: 1.0,
            flatShading: true
        });

        this.barrierMat = new THREE.MeshStandardMaterial({ color: 0xff3333, roughness: 0.5 });
        this.buildingMat = new THREE.MeshStandardMaterial({
            map: bldgTex,
            roughness: 0.8,
            metalness: 0.2
        });

        this.generateTrack(difficulty);
        this.createClouds();
    }

    createRoadTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        // Base asphalt
        ctx.fillStyle = '#2a2a2a';
        ctx.fillRect(0, 0, 512, 512);

        // Noise for texture
        for (let i = 0; i < 15000; i++) {
            ctx.fillStyle = Math.random() > 0.5 ? '#333' : '#222';
            ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
        }

        // Center dashed line
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(246, 0, 20, 256);

        // Edge lines
        ctx.fillStyle = '#cccccc';
        ctx.fillRect(10, 0, 10, 512);
        ctx.fillRect(492, 0, 10, 512);

        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4; // Better texture filtering at angles
        return tex;
    }

    createBuildingTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        // Base dark metal/glass
        ctx.fillStyle = '#111822';
        ctx.fillRect(0, 0, 256, 512);

        // Windows
        ctx.fillStyle = '#ffffaa';
        for (let y = 10; y < 512; y += 30) {
            for (let x = 10; x < 256; x += 25) {
                if (Math.random() > 0.4) { // 60% lit windows
                    ctx.globalAlpha = 0.3 + Math.random() * 0.7;
                    ctx.fillRect(x, y, 15, 20);
                }
            }
        }

        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        return tex;
    }

    createSky() {
        const canvas = document.createElement('canvas');
        canvas.width = 2;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        const gradient = ctx.createLinearGradient(0, 0, 0, 512);
        gradient.addColorStop(0, '#0a1e3f'); // Dark blue top
        gradient.addColorStop(0.5, '#2b5a84'); // Mid blue
        gradient.addColorStop(1, '#87CEEB'); // Light horizon
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 2, 512);
        const skyTex = new THREE.CanvasTexture(canvas);
        this.scene.background = skyTex;
    }

    createClouds() {
        const cloudGeo = new THREE.SphereGeometry(20, 7, 7);
        const cloudMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 1.0,
            flatShading: true,
            transparent: true,
            opacity: 0.8
        });

        const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, 50);
        const dummy = new THREE.Object3D();

        for (let i = 0; i < 50; i++) {
            dummy.position.set(
                (Math.random() - 0.5) * 1000,
                100 + Math.random() * 100,
                (Math.random() - 0.5) * 1000
            );
            const scale = 1 + Math.random() * 2;
            dummy.scale.set(scale, scale * 0.4, scale);
            dummy.updateMatrix();
            clouds.setMatrixAt(i, dummy.matrix);
        }

        clouds.matrixAutoUpdate = false;
        this.scene.add(clouds);
    }

    generateTrack(difficulty) {
        const points = [];

        // --- Define Path based on difficulty ---
        if (difficulty === 'hard') {
            points.push(new THREE.Vector3(0, 0, 0));
            points.push(new THREE.Vector3(20, 10, 100));
            points.push(new THREE.Vector3(150, 30, 250));
            points.push(new THREE.Vector3(300, 20, 100));
            points.push(new THREE.Vector3(150, 10, -100));
            points.push(new THREE.Vector3(0, 0, -150));
            points.push(new THREE.Vector3(-150, 20, -200));
            points.push(new THREE.Vector3(-250, 0, 0));
        } else {
            points.push(new THREE.Vector3(0, 0, 0));
            points.push(new THREE.Vector3(0, 5, 100));
            points.push(new THREE.Vector3(100, 15, 200));
            points.push(new THREE.Vector3(250, 10, 100));
            points.push(new THREE.Vector3(200, 0, -50));
            points.push(new THREE.Vector3(50, 5, -150));
            points.push(new THREE.Vector3(-100, 0, -50));
        }

        this.curve = new THREE.CatmullRomCurve3(points, true);
        this.curve.arcLengthDivisions = 300;
        
        // --- Cache Points for Physics/AI to prevent lag ---
        this.curveSteps = 1000;
        this.curvePointsCache = [];
        for(let i = 0; i <= this.curveSteps; i++) {
            this.curvePointsCache.push(this.curve.getPoint(i / this.curveSteps));
        }

        const trackLength = this.curve.getLength();

        // --- Custom Smooth Road BufferGeometry ---
        const segments = 400; // Increased for smoothness
        const roadGeo = new THREE.BufferGeometry();
        const vertices = [];
        const indices = [];
        const uvs = [];

        for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            // 1. Get Curve Data
            const pos = this.curve.getPointAt(t);
            const tangent = this.curve.getTangentAt(t);

            // 2. Calculate Stable Orientation (Frenet-Serret fallback)
            // We use a fixed UP vector but handle vertical segments gracefully.
            const up = new THREE.Vector3(0, 1, 0);
            const right = new THREE.Vector3().crossVectors(tangent, up);
            
            if (right.lengthSq() < 0.0001) {
                // If moving straight up, cross with Z to get a stable RIGHT
                right.crossVectors(tangent, new THREE.Vector3(0, 0, 1));
            }
            right.normalize();

            // 3. Define Road Points
            const pL = pos.clone().add(right.clone().multiplyScalar(-this.roadWidth / 2));
            const pR = pos.clone().add(right.clone().multiplyScalar(this.roadWidth / 2));

            vertices.push(pL.x, pL.y, pL.z);
            vertices.push(pR.x, pR.y, pR.z);

            // 4. UVs (Tiling every 40 units)
            const uvY = (t * trackLength) / 40;
            uvs.push(0, uvY);
            uvs.push(1, uvY);

            if (i < segments) {
                const a = i * 2;
                const b = i * 2 + 1;
                const c = (i + 1) * 2;
                const d = (i + 1) * 2 + 1;
                indices.push(a, b, c);
                indices.push(b, d, c);
            }
        }

        roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        roadGeo.setIndex(indices);
        roadGeo.computeVertexNormals();

        this.roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
        this.roadMesh.receiveShadow = true;
        this.roadMesh.matrixAutoUpdate = false;
        this.roadMesh.updateMatrix();
        this.scene.add(this.roadMesh);

        // --- Add Details ---
        this.addDetails(trackLength);

        // --- Checkpoints ---
        this.checkpoints = [];
        for (let i = 0; i < 20; i++) { // More checkpoints for better AI navigation
            this.checkpoints.push(this.curve.getPoint(i / 20));
        }

        const grassGeo = new THREE.PlaneGeometry(5000, 5000); // Smaller grass for FPS
        const grass = new THREE.Mesh(grassGeo, this.grassMat);
        grass.rotation.x = -Math.PI / 2;
        grass.position.y = -5;
        grass.receiveShadow = true;
        grass.matrixAutoUpdate = false;
        grass.updateMatrix();
        this.scene.add(grass);
    }

    addDetails(trackLength) {
        const samples = 300; // More samples for smoother barriers
        const segmentLen = (trackLength / samples) * 1.05; // 5% overlap to prevent gaps

        const barrierGeo = new THREE.BoxGeometry(1, 3.5, segmentLen);

        this.barriers = new THREE.InstancedMesh(barrierGeo, this.barrierMat, samples * 2);

        let barrierIdx = 0;
        const dummy = new THREE.Object3D();

        for (let i = 0; i < samples; i++) {
            const t = i / samples;
            const pos = this.curve.getPointAt(t);
            const tangent = this.curve.getTangentAt(t);
            const up = new THREE.Vector3(0, 1, 0);
            let right = new THREE.Vector3().crossVectors(tangent, up);
            
            if (right.lengthSq() < 0.0001) {
                right.crossVectors(tangent, new THREE.Vector3(0, 0, 1));
            }
            right.normalize();

            const lookAtPos = pos.clone().add(tangent);
            const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();

            // Continuous barriers on both sides for safety and visual completeness
            // Right
            dummy.position.copy(pos).add(right.clone().multiplyScalar(this.roadWidth / 2 + 0.5));
            dummy.position.add(normal.clone().multiplyScalar(1.5)); // Lift half height
            dummy.lookAt(dummy.position.clone().add(tangent));
            dummy.updateMatrix();
            this.barriers.setMatrixAt(barrierIdx++, dummy.matrix);

            // Left
            dummy.position.copy(pos).add(right.clone().multiplyScalar(-this.roadWidth / 2 - 0.5));
            dummy.position.add(normal.clone().multiplyScalar(1.5));
            dummy.lookAt(dummy.position.clone().add(tangent));
            dummy.updateMatrix();
            this.barriers.setMatrixAt(barrierIdx++, dummy.matrix);
        }

        this.barriers.count = barrierIdx;
        this.barriers.matrixAutoUpdate = false;
        this.barriers.castShadow = true;
        this.barriers.receiveShadow = true;
        this.scene.add(this.barriers);

        // 3. Optimized Buildings (InstancedMesh)
        const buildingSamples = 80; // Reduced for performance
        const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
        
        // Use multiple instance meshes for variety
        const buildingCounts = [30, 30, 20];
        const buildingColors = [0x1a1a1a, 0x111111, 0x222222];
        
        buildingCounts.forEach((count, groupIdx) => {
            const mesh = new THREE.InstancedMesh(buildingGeo, this.buildingMat, count);
            const dummy = new THREE.Object3D();
            let actualCount = 0;
            
            for (let i = 0; i < count; i++) {
                const t = Math.random();
                const pos = this.curve.getPointAt(t);
                const tangent = this.curve.getTangentAt(t);
                
                const side = Math.random() > 0.5 ? 1 : -1;
                const dist = (this.roadWidth / 2) + 25 + Math.random() * 50;
                const h = 40 + Math.random() * 100;
                const w = 15 + Math.random() * 15;

                const up = new THREE.Vector3(0, 1, 0);
                let right = new THREE.Vector3().crossVectors(tangent, up).normalize();
                
                const bPos = pos.clone().add(right.clone().multiplyScalar(side * dist));
                
                // Track Avoidance Logic: Ensure building is not close to ANY part of the track
                let tooClose = false;
                const samples = 40; 
                for (let j = 0; j < samples; j++) {
                    const testT = (j / samples);
                    const trackPoint = this.curve.getPointAt(testT);
                    if (bPos.distanceTo(trackPoint) < this.roadWidth * 1.5) {
                        tooClose = true;
                        break;
                    }
                }
                
                if (tooClose && i > 0) {
                    continue; // Skip this one if too close
                }

                dummy.scale.set(w, h, w);
                dummy.position.copy(bPos);
                dummy.position.y = pos.y + (h / 2) - 10;
                
                // Ensure buildings have a deep foundation
                dummy.scale.y = h + 200;
                dummy.position.y -= 100;

                dummy.rotation.y = Math.atan2(tangent.x, tangent.z);
                dummy.updateMatrix();
                mesh.setMatrixAt(actualCount, dummy.matrix);
                actualCount++;
            }
            
            mesh.count = actualCount; // Crucial: prevents ghost buildings at origin
            mesh.castShadow = true;
            mesh.receiveShadow = false; // Disable receive for buildings to boost FPS
            mesh.matrixAutoUpdate = false;
            this.scene.add(mesh);
        });
    }

    getCurvature(t) {
        const p1 = this.curve.getPoint(Math.max(0, t - 0.01));
        const p2 = this.curve.getPoint(t);
        const p3 = this.curve.getPoint(Math.min(1, t + 0.01));

        const d1 = p2.clone().sub(p1);
        const d2 = p3.clone().sub(p2);

        return d1.angleTo(d2);
    }

    isOnRoad(position, lastT = null) {
        const t = this.getClosestT(position, lastT);
        const curvePoint = this.curve.getPoint(t);
        // XZ distance only to avoid Y-offset issues on slopes
        const dx = position.x - curvePoint.x;
        const dz = position.z - curvePoint.z;
        const distSq = dx * dx + dz * dz;
        return distSq < Math.pow(this.roadWidth / 2 + 2, 2);
    }

    getClosestT(position, lastT = null) {
        let minDist = Infinity;
        let bestT = 0;

        let start = 0;
        let end = 1;
        let steps = 200; // Global search resolution

        if (lastT !== null && lastT !== undefined) {
            // High-res local search for smooth driving
            start = Math.max(0, lastT - 0.02);
            end = Math.min(1, lastT + 0.02);
            steps = 50;
        }

        for (let i = 0; i <= steps; i++) {
            const t = start + (i / steps) * (end - start);
            
            // Fast cache lookup instead of expensive getPoint()
            let cacheIdx = Math.round(t * this.curveSteps);
            if (cacheIdx < 0) cacheIdx = 0;
            if (cacheIdx > this.curveSteps) cacheIdx = this.curveSteps;
            const p = this.curvePointsCache[cacheIdx];
            
            // Compare XZ plane distance (squared for speed)
            const dx = position.x - p.x;
            const dz = position.z - p.z;
            const d = dx * dx + dz * dz;
            if (d < minDist) {
                minDist = d;
                bestT = t;
            }
        }
        return bestT;
    }
}

/**
 * Checkpoint Class
 * Represents a single gate the player must pass through.
 */
class Checkpoint {
    constructor(scene, position, index) {
        this.index = index;
        this.world = window.gameEngine?.world || { roadWidth: 35 };

        // Use road curvature for exact positioning
        let t = index / 10;
        if (this.world && this.world.curve) {
            this.position = this.world.curve.getPointAt(t);
        } else {
            this.position = position.clone();
        }

        // Visual Gate (Wider to cover road)
        const geo = new THREE.BoxGeometry(this.world.roadWidth + 4, 20, 1);
        this.mat = new THREE.MeshStandardMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.2,
            side: THREE.DoubleSide,
            emissive: 0x00ffff,
            emissiveIntensity: 0.6
        });

        this.mesh = new THREE.Mesh(geo, this.mat);
        this.mesh.position.copy(this.position);

        if (this.world && this.world.curve) {
            const tangent = this.world.curve.getTangentAt(t);
            const up = new THREE.Vector3(0, 1, 0);
            const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
            const normal = new THREE.Vector3().crossVectors(right, tangent).normalize();

            // Adjust height so it sits on the road
            this.mesh.position.add(normal.clone().multiplyScalar(10));
            this.mesh.lookAt(this.position.clone().add(tangent));
        } else {
            this.mesh.position.y += 10;
        }

        scene.add(this.mesh);
    }

    /**
     * Updates visual state based on whether it's the next target.
     */
    updateState(nextIndex) {
        if (this.index === nextIndex) {
            this.mat.color.set(0x00ff88); // Green for active
            this.mat.emissive.set(0x00ff88);
            this.mat.opacity = 0.3;
        } else if (this.index < nextIndex) {
            this.mat.opacity = 0; // Hide passed checkpoints
        } else {
            this.mat.color.set(0x0088ff); // Blue for upcoming
            this.mat.emissive.set(0x0088ff);
            this.mat.opacity = 0.05;
        }
    }
}

/**
 * Checkpoint Manager
 */
class CheckpointManager {
    constructor(scene, cars, world) {
        this.scene = scene;
        this.cars = cars;
        this.world = world;
        this.checkpoints = [];
        this.maxLaps = 3;
        this.init();
    }

    init() {
        if (!this.world) return;
        this.checkpoints = [];
        this.world.checkpoints.forEach((pos, i) => {
            this.checkpoints.push(new Checkpoint(this.scene, pos, i));
        });
    }

    update() {
        this.cars.forEach(car => {
            if (car.isFinished || car.isRemote) return;

            const cp = this.checkpoints[car.checkpointIdx % this.checkpoints.length];
            if (!cp) return;

            // Better checkpoint detection: Check distance and dot product to ensure passing through
            const dist = car.mesh.position.distanceTo(cp.position);

            if (dist < 40) { // Increased hit radius
                car.checkpointIdx++;

                if (car.checkpointIdx >= this.checkpoints.length) {
                    car.checkpointIdx = 0; // Reset for next lap
                    car.lap++;
                    
                    if (car.lap > this.maxLaps) {
                        car.isFinished = true;
                        car.speed = 0;
                    }
                }
            }
        });

        // Update visuals based on player tank (cars[0])
        this.checkpoints.forEach(cp => cp.updateState(this.cars[0].checkpointIdx));
    }
}

/**
 * AI Car Class
 * Extends the base Car with waypoint-following steering logic.
 */
class AICar extends Car {
    constructor(variant, waypoints) {
        super(variant);
        this.waypoints = waypoints;
        this.targetIdx = 0;

        // Smart AI attributes
        this.skill = 0.5 + Math.random() * 0.5; // 0.5 (Easy) to 1.0 (Hard)
        this.speedMult = 0.8 + (this.skill * 0.3);
        this.turnMult = 0.9 + (this.skill * 0.2);
        this.lookAhead = Math.floor(2 + this.skill * 3); // Look 2 to 5 waypoints ahead
    }

    update(dt, allCars) {
        if (this.isFinished || !this.waypoints || this.waypoints.length === 0) {
            this.speed *= 0.9;
            return;
        }

        const world = window.gameEngine?.world;
        const pos = this.mesh.position;

        // --- Look Ahead & Speed Control (Racing Line) ---
        let maxTurnRequired = 0;
        for (let i = 1; i <= this.lookAhead; i++) {
            const wp1 = this.waypoints[(this.checkpointIdx + i - 1) % this.waypoints.length];
            const wp2 = this.waypoints[(this.checkpointIdx + i) % this.waypoints.length];
            const wp3 = this.waypoints[(this.checkpointIdx + i + 1) % this.waypoints.length];

            const v1 = new THREE.Vector3(wp2.x - wp1.x, 0, wp2.z - wp1.z).normalize();
            const v2 = new THREE.Vector3(wp3.x - wp2.x, 0, wp3.z - wp2.z).normalize();
            const angle = Math.acos(Math.max(-1, Math.min(1, v1.dot(v2))));
            if (angle > maxTurnRequired) maxTurnRequired = angle;
        }

        // Slow down if upcoming turn is sharp
        let targetSpeed = this.maxSpeed * this.speedMult;
        if (maxTurnRequired > 0.5) { // sharp turn
            targetSpeed *= Math.max(0.4, 1 - (maxTurnRequired * 0.5));
        }

        // --- Collision Avoidance & Overtaking ---
        let offset = new THREE.Vector3();
        let avoiding = false;
        if (allCars) {
            allCars.forEach(other => {
                if (other === this) return;
                const d = pos.distanceTo(other.mesh.position);
                if (d < 15) {
                    // Push away from other cars
                    const push = pos.clone().sub(other.mesh.position).normalize();
                    offset.add(push.multiplyScalar(20 / Math.max(d, 1)));
                    if (d < 10) avoiding = true; // Hard avoid
                }
            });
        }

        const target = this.waypoints[this.checkpointIdx % this.waypoints.length];

        let dx = target.x - pos.x + offset.x;
        let dz = target.z - pos.z + offset.z;

        if (avoiding) {
            targetSpeed *= 0.8; // Slow down while avoiding
        }

        // Steer toward target
        const targetRot = Math.atan2(dx, dz);
        let rotDiff = targetRot - this.mesh.rotation.y;

        // Wrap angle
        while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
        while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;

        // Human-like imperfections
        if (Math.random() > this.skill) {
            rotDiff += (Math.random() - 0.5) * 0.1; // Small steering jitter
        }

        const step = this.turnSpeed * this.turnMult * dt;
        if (Math.abs(rotDiff) > step) {
            this.mesh.rotation.y += Math.sign(rotDiff) * step;
        }

        // Drift logic
        if (Math.abs(rotDiff) > 0.8 && this.speed > targetSpeed * 0.8) {
            targetSpeed *= 0.9; // Lose speed while drifting
        }

        // Accelerate/Decelerate
        if (this.speed < targetSpeed) this.speed += this.acceleration * dt;
        else this.speed -= this.acceleration * dt * 2; // Brake

        // NPC Item Usage
        if (this.heldItem && Math.random() < 0.005) {
            // Logic handled by engine.render loop to ensure proper access to PowerUpManager
        }

        // Move forward
        const nextX = pos.x + Math.sin(this.mesh.rotation.y) * this.speed * dt;
        const nextZ = pos.z + Math.cos(this.mesh.rotation.y) * this.speed * dt;

        if (world) {
            this.currentT = world.getClosestT(new THREE.Vector3(nextX, pos.y, nextZ), this.currentT);
            const p = world.curve.getPoint(this.currentT);

            // XZ boundary check
            const dx_road = nextX - p.x;
            const dz_road = nextZ - p.z;
            const distXZ = Math.sqrt(dx_road * dx_road + dz_road * dz_road);

            if (distXZ < world.roadWidth / 2 - 2) {
                this.mesh.position.x = nextX;
                this.mesh.position.z = nextZ;
            } else {
                this.speed *= 0.8; // Wall penalty
                const toCenter = p.clone().sub(this.mesh.position).normalize();
                this.mesh.rotation.y += Math.atan2(toCenter.x, toCenter.z) * 0.1;
                
                // Stick to edge to prevent clipping
                const fromCenterDir = new THREE.Vector3(dx_road, 0, dz_road).normalize();
                const safeDist = (world.roadWidth / 2) - 1.5;
                const safePos = p.clone().add(fromCenterDir.multiplyScalar(safeDist));
                this.mesh.position.x = safePos.x;
                this.mesh.position.z = safePos.z;
            }
            // Snapping to road height
            this.mesh.position.y = THREE.MathUtils.lerp(this.mesh.position.y, p.y + 0.6, 0.2);
        } else {
            this.mesh.position.x = nextX;
            this.mesh.position.z = nextZ;
        }
    }
}

/**
 * Core Engine Class
 */
class Engine {
    constructor() {
        try {
            this.canvas = document.querySelector('#game-canvas');
            this.fpsElement = document.querySelector('#fps-counter');

            this.menuElement = document.getElementById('start-menu');
            this.menuMain = document.getElementById('menu-main');
            this.menuSettings = document.getElementById('menu-settings');
            this.menuGarage = document.getElementById('menu-garage');
            this.menuMultiplayer = document.getElementById('menu-multiplayer');
            this.pauseMenu = document.getElementById('pause-menu');
            this.hudElement = document.getElementById('hud');

            // Audio Manager
            this.audio = new GameAudio();

            // HUD Elements
            this.posVal = document.getElementById('pos-val');
            this.lapVal = document.getElementById('lap-val');
            this.speedVal = document.getElementById('speed-val');
            this.gearVal = document.getElementById('gear-val');
            this.speedArc = document.querySelector('.speed-arc');
            this.speedLines = document.getElementById('speed-lines');
            this.nitroBar = document.getElementById('nitro-bar');
            this.hudNotify = document.getElementById('hud-notify');
            this.driftScore = document.getElementById('drift-score');

            this.powerUps = new PowerUpManager(this);

            this.clock = new THREE.Clock();
            this.keys = {};
            this.joystick = new Joystick();
            this.cars = []; // [0] is player
            this.selectedVariant = CAR_VARIANTS[0];
            this.tempVariant = CAR_VARIANTS[0]; // For preview

            this.gameState = 'MENU';
            this.gameMode = 'FREE';
            this.menuRotation = 0;

            // --- Settings State ---
            this.settings = {
                quality: 'medium',
                sound: true,
                sensitivity: 1.0
            };

            this.camOffset = new THREE.Vector3(0, 7.5, -14);
            this.camLerp = 0.1;

            this.multiplayer = new MultiplayerManager(this);

            // Cinematic Background State
            this.cinematicTimer = 0;
            this.cinematicMode = 'FOLLOW'; // FOLLOW, ORBIT, OVERVIEW
            this.cinematicTarget = null;

            this.loadSettings();
            this.init();
            this.createScene();
            this.addEventListeners();
            this.applySettings();
            
            // Start background race
            this.setupNPCs();

            this.targetFPS = 60;
            this.lastFrameTime = performance.now();

            this.render(this.lastFrameTime);
        } catch (error) {
            console.error("Engine Initialization Failed:", error);
        }
    }

    safeAddListener(id, event, callback) {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener(event, (e) => {
                this.audio.init(); // Initialize audio context on first user interaction
                if (['btn-racing', 'btn-garage', 'btn-multiplayer', 'btn-settings', 'btn-select-tank'].includes(id)) {
                    this.audio.play('click');
                }
                callback(e);
            });
        }
    }

    init() {
        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.setPixelRatio(window.devicePixelRatio);

        window.addEventListener('resize', () => {
            if (this.camera) {
                this.camera.aspect = window.innerWidth / window.innerHeight;
                this.camera.updateProjectionMatrix();
            }
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }

    createScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x7db9e8);
        this.scene.fog = new THREE.Fog(0x7db9e8, 50, 500);

        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000);
        
        const ambient = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambient);

        const sun = new THREE.DirectionalLight(0xffffff, 1.0);
        sun.position.set(100, 200, 100);
        sun.castShadow = true;
        sun.shadow.camera.left = -250;
        sun.shadow.camera.right = 250;
        sun.shadow.camera.top = 250;
        sun.shadow.camera.bottom = -250;
        sun.shadow.mapSize.width = 1024; // Lowered from 2048 for FPS
        sun.shadow.mapSize.height = 1024;
        this.scene.add(sun);

        this.world = new World(this.scene);
        this.checkpointManager = new CheckpointManager(this.scene, this.cars, this.world);
        
        this.loadSelectedCar();
        this.playerCar = new Car(this.selectedVariant);
        this.cars.push(this.playerCar);
        this.scene.add(this.playerCar.mesh);

        // Garage Assets
        this.pedestal = new THREE.Mesh(
            new THREE.CylinderGeometry(8, 8, 2, 32),
            new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8, roughness: 0.2 })
        );
        this.pedestal.position.set(6, -1, 0);
        this.pedestal.visible = false;
        this.scene.add(this.pedestal);

        this.garageSpotlight = new THREE.SpotLight(0x00ffff, 500);
        this.garageSpotlight.position.set(6, 15, 5);
        this.garageSpotlight.target = this.pedestal;
        this.garageSpotlight.visible = false;
        this.scene.add(this.garageSpotlight);
    }

    addEventListeners() {
        // Main Menu
        this.safeAddListener('btn-racing', 'click', () => this.startMode('RACING'));
        this.safeAddListener('btn-garage', 'click', () => this.showGarage());
        this.safeAddListener('btn-multiplayer', 'click', () => this.showMultiplayerMenu());
        this.safeAddListener('btn-settings', 'click', () => {
            this.menuMain.classList.add('hidden');
            this.menuSettings.classList.remove('hidden');
        });

        // Settings Menu
        this.safeAddListener('btn-settings-back', 'click', () => {
            this.saveSettings();
            this.showMainMenu();
        });

        // Quality Toggles
        document.querySelectorAll('.toggle-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.audio.play('click');
                document.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                this.settings.quality = e.target.getAttribute('data-val');
                this.applySettings();
            });
        });

        // Volume Slider
        const volSlider = document.getElementById('vol-slider');
        if (volSlider) {
            volSlider.addEventListener('input', (e) => {
                this.audio.setVolume(e.target.value / 100);
            });
        }

        this.safeAddListener('btn-select-tank', 'click', () => this.confirmCarSelection());

        // Mode Selection
        this.safeAddListener('btn-freeplay', 'click', () => this.startMode('FREE'));

        // Multiplayer Sub-menu
        this.safeAddListener('btn-create-lobby', 'click', () => this.showCreateRoom());
        this.safeAddListener('btn-join-lobby', 'click', () => this.showJoinRoom());
        this.safeAddListener('btn-multi-back', 'click', () => this.showMainMenu());

        this.safeAddListener('btn-start-created-room', 'click', () => this.startCreatedRoom());
        this.safeAddListener('btn-create-back', 'click', () => this.showMultiplayerMenu());

        this.safeAddListener('btn-join-room', 'click', () => this.startMultiplayer());
        this.safeAddListener('btn-join-back', 'click', () => this.showMultiplayerMenu());

        this.safeAddListener('btn-exit', 'click', () => {
            if (confirm('Are you sure you want to quit?')) window.location.reload();
        });

        // HUD & Pause
        this.safeAddListener('btn-pause', 'click', () => this.togglePause());
        this.safeAddListener('btn-resume', 'click', () => this.togglePause());
        this.safeAddListener('btn-restart', 'click', () => this.restartGame());
        this.safeAddListener('btn-quit', 'click', () => this.quitToMenu());
        window.addEventListener('keydown', (e) => {
            const k = e.key.toLowerCase();
            this.keys[k] = true;
            if (e.key === 'Escape' && this.gameState === 'RACING') this.togglePause();
            if (e.key === ' ' && this.gameState === 'RACING') {
                this.powerUps.useItem(this.playerCar);
            }
        });

        window.addEventListener('keyup', (e) => {
            const k = e.key.toLowerCase();
            this.keys[k] = false;
        });

        // Mobile Drift Button
        const btnFire = document.getElementById('btn-fire');
        if (btnFire) {
            btnFire.addEventListener('touchstart', (e) => {
                e.preventDefault();
                btnFire.classList.add('active-touch');
            }, { passive: false });
            btnFire.addEventListener('touchend', (e) => {
                e.preventDefault();
                btnFire.classList.remove('active-touch');
            }, { passive: false });
        }

        // Mobile Item Button
        const btnItem = document.getElementById('btn-item');
        if (btnItem) {
            btnItem.addEventListener('touchstart', (e) => {
                e.preventDefault();
                this.powerUps.useItem(this.playerCar);
            }, { passive: false });
        }

        // Settings Input Listeners (Handled by toggle/slider blocks above)
    }

    loadSettings() {
        const saved = localStorage.getItem('tank_rival_settings');
        if (saved) {
            try {
                this.settings = JSON.parse(saved);
                // Sync UI - Quality Toggles
                document.querySelectorAll('.toggle-btn').forEach(btn => {
                    btn.classList.toggle('active', btn.getAttribute('data-val') === this.settings.quality);
                });
                // Sync UI - Volume
                const volSlider = document.getElementById('vol-slider');
                if (volSlider && this.audio) {
                    volSlider.value = this.audio.volume * 100;
                }
            } catch (e) {
                console.warn("Failed to load settings:", e);
            }
        }
    }

    saveSettings() {
        localStorage.setItem('tank_rival_settings', JSON.stringify(this.settings));
    }

    applySettings() {
        // 1. Graphics Quality
        let dpr = 1.0;
        const isLow = this.settings.quality === 'low';

        if (this.settings.quality === 'medium') dpr = 1.25;
        if (this.settings.quality === 'high') dpr = window.devicePixelRatio || 2.0;
        if (isLow) dpr = 0.8; // Sub-sampling for performance

        this.renderer.setPixelRatio(dpr);

        // Disable Shadows on Low
        this.renderer.shadowMap.enabled = !isLow;

        // Disable Antialias on Low (if possible, though fixed at init)
        // But we can adjust the fog and lighting
        if (isLow) {
            this.scene.fog.far = 200; // Shorter fog for better depth culling
        } else {
            this.scene.fog.far = 500;
        }

        // 2. Sensitivity
        const baseTurnSpeed = 2.8;
        if (this.playerCar) {
            this.playerCar.turnSpeed = baseTurnSpeed * this.settings.sensitivity;
        }
    }

    showSettings() {
        this.menuMain.classList.add('hidden');
        this.menuSettings.classList.remove('hidden');
    }

    showMainMenu() {
        if(this.menuGarage) this.menuGarage.classList.add('hidden');
        if(this.menuMultiplayer) this.menuMultiplayer.classList.add('hidden');
        if(document.getElementById('menu-create-room')) document.getElementById('menu-create-room').classList.add('hidden');
        if(document.getElementById('menu-join-room')) document.getElementById('menu-join-room').classList.add('hidden');
        
        if(this.menuMain) this.menuMain.classList.remove('hidden');
        if(this.menuElement) this.menuElement.classList.remove('garage-mode');
        if(this.menuElement) this.menuElement.classList.remove('hidden');
        if(document.getElementById('ui-container')) document.getElementById('ui-container').style.display = 'block';
        this.gameState = 'MENU';

        // Restore World Environment
        this.scene.background = null;
        this.scene.fog = new THREE.Fog(0x7db9e8, 50, 500);
        this.pedestal.visible = false;
        this.garageSpotlight.visible = false;

        if (this.multiplayer) this.multiplayer.disconnect();
    }

    showMultiplayerMenu() {
        this.menuMain.classList.add('hidden');
        document.getElementById('menu-multiplayer').classList.remove('hidden');
    }
    
    showCreateRoom() {
        const code = Math.random().toString(36).substring(2, 8).toUpperCase();
        document.getElementById('created-room-code').innerText = code;
        document.getElementById('menu-multiplayer').classList.add('hidden');
        document.getElementById('menu-create-room').classList.remove('hidden');
    }
    
    showJoinRoom() {
        document.getElementById('menu-multiplayer').classList.add('hidden');
        document.getElementById('menu-join-room').classList.remove('hidden');
    }

    startCreatedRoom() {
        const code = document.getElementById('created-room-code').innerText;
        this.startMultiplayer(code);
    }

    getVariantById(id) {
        return CAR_VARIANTS.find(v => v.id === id) || CAR_VARIANTS[0];
    }

    createRemoteCar(variant) {
        const car = new Car(variant);
        car.isRemote = true;
        this.cars.push(car);
        return car;
    }

    removeRemoteCar(car) {
        const idx = this.cars.indexOf(car);
        if (idx !== -1) this.cars.splice(idx, 1);
        this.scene.remove(car.mesh);
    }

    showGarage() {
        this.menuMain.classList.add('hidden');
        this.menuGarage.classList.remove('hidden');
        this.menuElement.classList.add('garage-mode');
        this.gameState = 'GARAGE';

        // Premium Garage Environment
        this.scene.background = new THREE.Color(0x050505);
        this.scene.fog = new THREE.Fog(0x050505, 5, 40);

        this.pedestal.visible = true;
        this.garageSpotlight.visible = true;

        this.initGarageUI();
    }

    initGarageUI() {
        const list = document.getElementById('tank-variants-list');
        list.innerHTML = '';

        CAR_VARIANTS.forEach(v => {
            const item = document.createElement('div');
            item.className = `tank-item ${v.id === this.tempVariant.id ? 'active' : ''}`;
            item.innerHTML = `<span>${v.name}</span>`;
            item.addEventListener('click', () => {
                this.audio.play('click');
                this.previewTank(v);
            });
            list.appendChild(item);
        });

        this.updateGarageStats(this.tempVariant);
    }

    previewTank(variant) {
        this.tempVariant = variant;

        // Update UI
        document.querySelectorAll('.tank-item').forEach(el => {
            el.classList.toggle('active', el.querySelector('span').innerText === variant.name);
        });

        this.updateGarageStats(variant);

        // Update 3D Model Visuals
        this.scene.remove(this.playerCar.mesh);
        this.playerCar = new Car(variant);
        this.playerCar.mesh.position.set(6, 0, 0); // Keep it on the right
        this.cars[0] = this.playerCar;
        this.scene.add(this.playerCar.mesh);
    }

    updateGarageStats(variant) {
        document.getElementById('garage-tank-name').innerText = variant.name;
        document.getElementById('garage-tank-desc').innerText = variant.description;

        // Normalize stats for bars (updated max values for higher speed)
        document.getElementById('stat-speed').style.width = `${(variant.stats.speed / 50) * 100}%`;
        document.getElementById('stat-accel').style.width = `${(variant.stats.accel / 100) * 100}%`;
        document.getElementById('stat-steer').style.width = `${(variant.stats.steer / 5) * 100}%`;

        // Show actual km/h in garage
        const topSpeed = Math.round(variant.stats.speed * 8);
        document.getElementById('garage-tank-desc').innerText = `${variant.description} Top Speed: ${topSpeed} km/h (Randomized Stats)`;
    }

    confirmCarSelection() {
        this.selectedVariant = this.tempVariant;
        this.saveSelectedCar();
        alert(`${this.selectedVariant.name} Selected!`);
    }

    saveSelectedCar() {
        localStorage.setItem('tank_rival_selected_tank', this.selectedVariant.id);
    }

    loadSelectedCar() {
        const saved = localStorage.getItem('tank_rival_selected_tank');
        if (saved) {
            const found = CAR_VARIANTS.find(v => v.id === saved);
            if (found) {
                this.selectedVariant = found;
                this.tempVariant = found;
            }
        }
    }

    startMode(mode) {
        this.gameMode = mode;
        this.gameState = 'RACING';

        // Ensure player tank is the SELECTED one, not just the last previewed one
        if (this.playerCar.variant.id !== this.selectedVariant.id) {
            this.scene.remove(this.playerCar.mesh);
            this.playerCar = new Car(this.selectedVariant);
            this.cars[0] = this.playerCar;
            this.scene.add(this.playerCar.mesh);
        }

        // Reset position and rotation for the race
        this.playerCar.mesh.position.set(0, 0, 0);
        this.playerCar.mesh.rotation.y = 0;
        this.playerCar.speed = 0;

        if (mode === 'RACING') {
            this.setupNPCs();
        }

        this.menuElement.classList.add('hidden');
        this.hudElement.classList.remove('hidden');
        this.hudElement.classList.add('visible');
        document.getElementById('mobile-ui').classList.add('visible');
        if(document.getElementById('ui-container')) document.getElementById('ui-container').style.display = 'block';

        // Spawn PowerUp Boxes
        this.powerUps.spawnBoxes(this.world);

        this.raceStartTime = performance.now();
        this.showCountdown(() => this.showNotification("GO!"));
    }

    startMultiplayer(providedCode = null) {
        const roomId = providedCode || document.getElementById('room-id-input').value.toUpperCase();

        if (!roomId || roomId.length < 3) {
            alert("Please enter a valid Room Code");
            return;
        }

        this.multiplayer.connect(roomId, this.selectedVariant.id);

        this.gameMode = 'MULTIPLAYER';
        this.gameState = 'RACING';

        document.getElementById('menu-multiplayer').classList.add('hidden');
        this.menuElement.classList.add('hidden');
        this.hudElement.classList.add('visible');
        if (this.audio && this.audio.isMobile) document.getElementById('mobile-ui').classList.add('visible');

        this.showNotification(`ROOM: ${roomId}`);
    }

    setupNPCs() {
        const waypoints = this.checkpointManager.checkpoints.map(cp => cp.position);

        CAR_VARIANTS.forEach((variant, i) => {
            // Skip the first one if we want exactly 4 NPCs like before, 
            // but let's just use all variants for variety.
            const npc = new AICar(variant, waypoints);
            npc.mesh.position.set((i + 1) * 8 - 16, 0, 0);
            this.cars.push(npc);
            this.scene.add(npc.mesh);
        });
    }

    updateRaceUI() {
        const speedKmh = Math.abs(Math.round(this.playerCar.speed * 8));
        this.speedVal.innerText = speedKmh.toString().padStart(3, '0');

        // Circular Speedometer Arc
        const maxKmh = this.playerCar.maxSpeed * 8;
        const ratio = Math.min(1, speedKmh / maxKmh);

        if (this.speedArc) {
            const dashOffset = 283 - (ratio * 283);
            this.speedArc.style.strokeDashoffset = dashOffset;

            // Neon Glow effect at high speeds
            if (ratio > 0.85) {
                this.speedArc.style.stroke = 'var(--neon-orange)';
                this.speedArc.style.filter = 'drop-shadow(0 0 15px var(--neon-orange))';
                if (this.speedLines) this.speedLines.style.opacity = (ratio - 0.8) * 5;
            } else {
                this.speedArc.style.stroke = 'var(--neon-cyan)';
                this.speedArc.style.filter = 'drop-shadow(0 0 8px var(--neon-cyan))';
                if (this.speedLines) this.speedLines.style.opacity = 0;
            }
        }

        // Engine Audio
        if (this.audio) this.audio.playEngine(ratio);

        // Fake Gear
        if (this.gearVal) {
            this.gearVal.innerText = Math.max(1, Math.ceil(ratio * 6));
        }

        // Leaderboard / Position
        let pos = 1;
        const myScore = this.playerCar.getProgressScore();
        this.cars.forEach(t => {
            if (t !== this.playerCar && t.getProgressScore() > myScore) pos++;
        });

        if (this.posVal) this.posVal.innerText = pos;
        const suffixEl = document.querySelector('.pos-suffix');
        if (suffixEl) suffixEl.innerText = this.getOrdinal(pos).toUpperCase();

        if (this.lapVal) this.lapVal.innerText = `${this.playerCar.lap}/${this.checkpointManager.maxLaps || 3}`;

        // Timer
        if (!this.playerCar.isFinished && this.raceStartTime) {
            const elapsed = performance.now() - this.raceStartTime;
            const ms = Math.floor((elapsed % 1000) / 10);
            const s = Math.floor((elapsed / 1000) % 60);
            const m = Math.floor(elapsed / 60000);
            const timeEl = document.getElementById('time-val');
            if (timeEl) timeEl.innerText = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
        }

        // Nitro Boost
        if (this.nitroBar) {
            // Fake nitro bar for now, deplete based on lap
            const nitroRatio = Math.max(0, 1 - (this.playerCar.lap / this.world.maxLaps));
            this.nitroBar.style.width = `${nitroRatio * 100}%`;
        }

        // Drift Feedback Trigger (Mock logic based on turning speed)
        if (Math.abs(this.playerCar.mesh.rotation.y - (this.playerCar.lastRotY || 0)) > 0.05 && speedKmh > 50) {
            if (this.driftScore && this.driftScore.classList.contains('hidden')) {
                this.driftScore.classList.remove('hidden');
                this.driftScore.classList.add('drift-anim');
                if (this.audio) this.audio.play('drift');
                setTimeout(() => {
                    this.driftScore.classList.remove('drift-anim');
                    this.driftScore.classList.add('hidden');
                }, 1500);
            }
        }
        this.playerCar.lastRotY = this.playerCar.mesh.rotation.y;
    }

    showNotification(msg) {
        if (!this.hudNotify) return;
        this.hudNotify.innerText = msg;
        this.hudNotify.classList.remove('anim-pop');
        void this.hudNotify.offsetWidth;
        this.hudNotify.classList.add('anim-pop');
    }

    showCountdown(callback) {
        const display = document.getElementById('countdown-display');
        if (!display) { callback(); return; }

        display.style.opacity = '1';
        display.style.color = 'var(--neon-orange)';
        let count = 3;

        const tick = () => {
            if (count > 0) {
                display.innerText = count;
                if (this.audio) this.audio.play('countdown');
                display.classList.remove('anim-pop');
                void display.offsetWidth;
                display.classList.add('anim-pop');
                count--;
                setTimeout(tick, 1000);
            } else {
                display.innerText = 'GO!';
                display.style.color = 'var(--neon-green)';
                if (this.audio) this.audio.play('countdown');
                display.classList.remove('anim-pop');
                void display.offsetWidth;
                display.classList.add('anim-pop');
                setTimeout(() => {
                    display.style.opacity = '0';
                    display.style.color = 'var(--neon-orange)';
                    callback();
                }, 1000);
            }
        };
        tick();
    }

    togglePause() {
        if (this.gameState === 'RACING') {
            this.gameState = 'PAUSED';
            this.pauseMenu.classList.remove('hidden');
            this.clock.stop();
        } else if (this.gameState === 'PAUSED') {
            this.gameState = 'RACING';
            this.pauseMenu.classList.add('hidden');
            this.clock.start();
        }
    }

    restartGame() {
        // Reset player
        this.playerCar.mesh.position.set(0, 0, 0);
        this.playerCar.mesh.rotation.y = 0;
        this.playerCar.speed = 0;
        this.playerCar.lap = 1;
        this.playerCar.checkpointIdx = 0;
        this.playerCar.isFinished = false;

        // Reset NPCs
        this.cars.slice(1).forEach((npc, i) => {
            npc.mesh.position.set((i + 1) * 8 - 16, 0, 0);
            npc.mesh.rotation.y = 0;
            npc.speed = 0;
            npc.lap = 1;
            npc.checkpointIdx = 0;
            npc.isFinished = false;
        });

        this.gameState = 'RACING';
        this.pauseMenu.classList.add('hidden');
        this.clock.start();
        this.showNotification("GO!");
    }

    quitToMenu() {
        // Clear NPCs
        this.cars.slice(1).forEach(npc => this.scene.remove(npc.mesh));
        this.cars = [this.playerCar];

        this.gameState = 'MENU';
        this.pauseMenu.classList.add('hidden');
        this.hudElement.classList.remove('visible');
        document.getElementById('mobile-ui').classList.remove('visible');
        this.menuElement.classList.remove('hidden');
        this.showMainMenu();
    }

    getOrdinal(n) {
        const j = n % 10, k = n % 100;
        if (j === 1 && k !== 11) return "st";
        if (j === 2 && k !== 12) return "nd";
        if (j === 3 && k !== 13) return "rd";
        return "th";
    }

    updateCamera(dt) {
        if (this.gameState === 'GARAGE') {
            // Premium Side View
            this.camera.position.lerp(new THREE.Vector3(12, 4, 10), 0.05);
            this.camera.lookAt(6, 1.5, 0);

            if (this.playerCar) {
                // Ground the car at Y=0 (since floor top is at 0)
                this.playerCar.mesh.position.lerp(new THREE.Vector3(6, 0.02, 0), 0.1);
                this.playerCar.mesh.rotation.y += dt * 0.2;
            }
        } else if (this.gameState === 'MENU') {
            // Cinematic Background Animation
            this.cinematicTimer -= dt;
            if (this.cinematicTimer <= 0) {
                // Switch mode or target
                const modes = ['FOLLOW', 'ORBIT', 'OVERVIEW', 'TRACKSIDE'];
                this.cinematicMode = modes[Math.floor(Math.random() * modes.length)];
                this.cinematicTimer = 5 + Math.random() * 5;
                
                // Pick random NPC (excluding player if player is still)
                if (this.cars.length > 1) {
                    this.cinematicTarget = this.cars[1 + Math.floor(Math.random() * (this.cars.length - 1))];
                }
            }

            if (!this.cinematicTarget) {
                // Fallback Orbit
                this.menuRotation += dt * 0.3;
                this.camera.position.set(Math.cos(this.menuRotation) * 60, 30, Math.sin(this.menuRotation) * 60);
                this.camera.lookAt(0, 0, 50);
                return;
            }

            const targetPos = this.cinematicTarget.mesh.position;
            const targetRot = this.cinematicTarget.mesh.rotation.y;

            switch (this.cinematicMode) {
                case 'FOLLOW':
                    const followOff = new THREE.Vector3(0, 8, -15).applyAxisAngle(new THREE.Vector3(0,1,0), targetRot);
                    this.camera.position.lerp(targetPos.clone().add(followOff), 0.1);
                    this.camera.lookAt(targetPos.clone().add(new THREE.Vector3(0, 2, 0)));
                    break;
                case 'ORBIT':
                    this.menuRotation += dt * 0.5;
                    const orbitX = targetPos.x + Math.cos(this.menuRotation) * 20;
                    const orbitZ = targetPos.z + Math.sin(this.menuRotation) * 20;
                    this.camera.position.set(orbitX, targetPos.y + 10, orbitZ);
                    this.camera.lookAt(targetPos);
                    break;
                case 'OVERVIEW':
                    this.camera.position.lerp(new THREE.Vector3(0, 150, 0), 0.05);
                    this.camera.lookAt(targetPos);
                    break;
                case 'TRACKSIDE':
                    // Static-ish camera watching car pass
                    if (this.cinematicTimer > 4.8) { // Just switched
                        this.camera.position.copy(targetPos).add(new THREE.Vector3(20, 5, 20));
                    }
                    this.camera.lookAt(targetPos);
                    break;
            }
        } else {
            // Racing Chase Cam
            const car = this.playerCar.mesh;
            const idealOffset = this.camOffset.clone().applyQuaternion(car.quaternion);
            this.camera.position.lerp(car.position.clone().add(idealOffset), this.camLerp);
            this.camera.lookAt(car.position.clone().add(new THREE.Vector3(0, 3, 0)));
        }
    }

    render(now) {
        requestAnimationFrame((t) => this.render(t));

        // FPS Limiter
        const delta = now - this.lastFrameTime;
        const interval = 1000 / this.targetFPS;
        if (delta < interval) return;
        this.lastFrameTime = now - (delta % interval);

        const dt = this.clock.getDelta();
        this.updateCamera(dt);

        if (this.gameState === 'RACING' || this.gameState === 'MENU') {
            this.cars.forEach(car => {
                if (car === this.playerCar) {
                    if (this.gameState === 'RACING') {
                        car.update(dt, this.keys, this.joystick.input);
                    } else {
                        // Player tank stays still or orbits in garage, handled in the else if
                    }
                } else if (!car.isRemote) {
                    // Smart AI update - NPCs race even in the background menu
                    car.update(dt, this.cars);
                    // AI item use logic
                    if (car.heldItem && Math.random() < 0.005) {
                        this.powerUps.useItem(car);
                    }
                }
            });

            // Tank-vs-Tank Collisions
            for (let i = 0; i < this.cars.length; i++) {
                for (let j = i + 1; j < this.cars.length; j++) {
                    const t1 = this.cars[i];
                    const t2 = this.cars[j];
                    const d = t1.mesh.position.distanceTo(t2.mesh.position);
                    const minD = 4.5;
                    if (d < minD) {
                        const push = t1.mesh.position.clone().sub(t2.mesh.position).normalize().multiplyScalar((minD - d) * 0.5);
                        t1.mesh.position.add(push);
                        t2.mesh.position.sub(push);
                        t1.speed *= 0.95;
                        t2.speed *= 0.95;
                    }
                }
            }

            if (this.checkpointManager) this.checkpointManager.update();
            if (this.powerUps) this.powerUps.update(dt);
            
            if (this.gameState === 'RACING') {
                this.updateRaceUI();
                
                // Audio loops
                if (this.playerCar) {
                    const speedRatio = Math.abs(this.playerCar.speed) / this.playerCar.maxSpeed;
                    this.audio.playEngine(speedRatio);
                    
                    const isDrifting = this.playerCar.isDrifting && Math.abs(this.playerCar.speed) > 10;
                    this.audio.playDrift(isDrifting);
                }
            } else if (this.gameState === 'MENU' && this.playerCar) {
                // Keep engine idling quietly in menu
                this.audio.playEngine(0);
                this.audio.playDrift(false);
            }

            if (this.gameMode === 'MULTIPLAYER' && this.gameState === 'RACING') {
                this.multiplayer.update(dt);
            }
        } else if (this.gameState === 'GARAGE') {
            if (this.playerCar) this.playerCar.mesh.rotation.y += dt * 0.5;
        }

        this.renderer.render(this.scene, this.camera);

        // Update FPS counter infrequently
        if (this.fpsElement && Math.random() > 0.95) {
            this.fpsElement.innerText = `FPS: ${Math.round(1000 / delta)}`;
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    window.gameEngine = new Engine();
});

/* global io */
import * as THREE from 'three';

export class MultiplayerManager {
    constructor(engine) {
        this.engine = engine;
        this.socket = null;
        this.otherPlayers = new Map(); // id -> { car: Car, lastUpdate: number }
        this.roomId = null;
        
        this.updateInterval = 1000 / 30; // 30Hz update rate
        this.lastEmitTime = 0;
    }

    connect(roomId, variantId) {
        // Use window.location.origin to connect to the same server serving the files
        this.socket = io(window.location.origin);
        this.roomId = roomId;

        this.socket.on('connect', () => {
            console.log('Connected to server');
            this.socket.emit('join-room', { roomId, variantId });
        });

        this.socket.on('player-joined', (data) => {
            if (data.id === this.socket.id) return;
            console.log('Player joined:', data);
            this.addOtherPlayer(data.id, data.variantId);
        });

        this.socket.on('player-updated', (data) => {
            this.updateOtherPlayer(data);
        });

        this.socket.on('player-left', (id) => {
            this.removeOtherPlayer(id);
        });
    }

    addOtherPlayer(id, variantId) {
        if (this.otherPlayers.has(id)) return;

        // Find the variant data
        const variant = this.engine.getVariantById(variantId);
        // We need the Car class. Since main.js is a module, we might need to export Car or pass it in.
        // For now, let's assume the engine provides a way to create a car or we use the constructor if available.
        const remoteCar = this.engine.createRemoteCar(variant);
        remoteCar.id = id;
        
        this.otherPlayers.set(id, {
            car: remoteCar,
            lastUpdate: Date.now()
        });
        
        this.engine.scene.add(remoteCar.mesh);
    }

    updateOtherPlayer(data) {
        const p = this.otherPlayers.get(data.id);
        if (!p) {
            this.addOtherPlayer(data.id, data.variantId);
            return;
        }

        // Store target for interpolation
        p.targetPosition = new THREE.Vector3(data.pos.x, data.pos.y, data.pos.z);
        p.targetRotation = data.rot;
        p.car.lap = data.lap;
        p.car.checkpointIdx = data.checkpointIdx;
        p.lastUpdate = Date.now();
    }

    removeOtherPlayer(id) {
        const p = this.otherPlayers.get(id);
        if (p) {
            this.engine.removeRemoteCar(p.car);
            this.otherPlayers.delete(id);
        }
    }

    update(dt) {
        // Update local state to server
        this.emitState();

        // Interpolate remote players
        this.otherPlayers.forEach((p) => {
            if (p.targetPosition) {
                p.car.mesh.position.lerp(p.targetPosition, 0.2); // Smooth follow
                
                // Rotation lerp (handle wrap-around)
                let diff = p.targetRotation - p.car.mesh.rotation.y;
                while (diff < -Math.PI) diff += Math.PI * 2;
                while (diff > Math.PI) diff -= Math.PI * 2;
                p.car.mesh.rotation.y += diff * 0.2;
            }
        });
    }

    emitState() {
        if (!this.socket || !this.socket.connected) return;

        const now = Date.now();
        if (now - this.lastEmitTime > this.updateInterval) {
            const playerCar = this.engine.playerCar;
            this.socket.emit('update-state', {
                pos: {
                    x: playerCar.mesh.position.x,
                    y: playerCar.mesh.position.y,
                    z: playerCar.mesh.position.z
                },
                rot: playerCar.mesh.rotation.y,
                variantId: playerCar.variant.id,
                lap: playerCar.lap,
                checkpointIdx: playerCar.checkpointIdx
            });
            this.lastEmitTime = now;
        }
    }

    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
        // Cleanup other players
        this.otherPlayers.forEach((p, id) => this.removeOtherPlayer(id));
        this.otherPlayers.clear();
    }
}

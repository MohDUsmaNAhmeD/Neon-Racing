# 🏎️ Neon Racing: 3D Arcade Tank Combat

![Neon Racing Hero](https://img.shields.io/badge/Neon-Racing-00ff88?style=for-the-badge&logo=retroarch&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-black?style=for-the-badge&logo=three.js&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-black?style=for-the-badge&logo=socket.io&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)

**Neon Racing** is a high-octane, browser-based 3D tank racing game built with Three.js and Socket.io. Experience intense arcade physics, strategic power-ups, and competitive multiplayer in a vibrant, neon-drenched futuristic world.

---

## 🌟 Key Features

*   **🎮 Arcade Physics Engine**: Smooth drifting mechanics, surface-dependent grip (road vs. off-road), and frame-independent movement.
*   **⚔️ Combat Power-ups**: Collect gift boxes to unlock abilities:
    *   🚀 **Boost**: Instant speed injection.
    *   🛡️ **Shield**: Protect yourself from incoming attacks.
    *   🔫 **Cannon**: Fire projectiles at rivals.
    *   💣 **Mine/Freeze**: Trap the track behind you.
*   **👥 Real-time Multiplayer**: Create or join rooms via unique codes for synchronized racing against friends.
*   **🤖 Advanced AI**: Competitive NPC racers with waypoint-based navigation and adaptive driving.
*   **📱 Cross-Platform**: Optimized for both Desktop (Keyboard) and Mobile (Virtual Joystick/Touch).
*   **🔊 Dynamic Audio**: Web Audio API implementation featuring real-time engine pitch-shifting and synthetic sound synthesis.

---

## 🚜 Vehicle Classes

| Class | Specialization | Description |
| :--- | :--- | :--- |
| **VANGUARD** | Balanced | The all-rounder. Superior handling for technical tracks. |
| **JUGGERNAUT** | Power | Heavy chassis with explosive acceleration. |
| **SPECTRE** | Speed | High-speed interceptor designed for long straights. |
| **PHANTOM** | Prototype | Lightweight with extreme top speeds and agile steering. |

*Note: Vehicle stats are dynamically randomized on startup for a fresh experience every session!*

---

## 🕹️ Controls

### Desktop
- **W / Up Arrow**: Accelerate
- **S / Down Arrow**: Brake / Reverse
- **A/D / Left/Right**: Steering
- **Shift**: Manual Drift
- **Space**: Use Power-up
- **P / Esc**: Pause

### Mobile
- **Left Joystick**: Steering & Acceleration
- **Drift Button**: Manual Drift
- **Item Button**: Use Power-up

---

## 🛠️ Tech Stack

- **Engine**: [Three.js](https://threejs.org/) (WebGL)
- **Networking**: [Socket.io](https://socket.io/) & Node.js
- **Frontend**: Vanilla JS (ES6 Modules), HTML5, CSS3
- **Audio**: Web Audio API
- **Fonts**: Orbitron & Rajdhani (Google Fonts)

---

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v14 or higher recommended)

### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/your-username/neon-racing.git
   cd neon-racing
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the server:
   ```bash
   npm start
   ```
4. Open your browser and navigate to `http://localhost:3000`.

---

## 📂 Project Structure

```text
├── Modals/             # 3D Assets (.glb models)
├── audio/              # Sound effects and BGM
├── main.js             # Core game engine and logic
├── multiplayer.js      # Client-side Socket.io manager
├── server.js           # Node.js/Express multiplayer server
├── index.html          # Game entry point and UI HUD
├── style.css           # Neon-themed styling and animations
└── Steps.md            # Development roadmap and prompts
```

---

## 📜 License
Distributed under the **ISC License**. See `LICENSE` for more information.

---

<p align="center">
  Built with 🏎️ by <a href="https://github.com/your-username">Usman</a>
</p>

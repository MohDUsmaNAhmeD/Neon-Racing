20 Detailed Prompts — 3D Multiplayer Tank Racing Game (HTML/CSS/JS)
1. Full Project Boilerplate (STRICT)

Prompt:

Create a complete working starter project for a browser-based 3D game using HTML, CSS, and JavaScript.

Requirements:

Files: index.html, style.css, main.js
Fullscreen canvas (no scrollbars)
Responsive layout for desktop + mobile
FPS counter (top-left)
Clean modular JS structure (no clutter)
Must run by just opening index.html (no build tools)

Output FULL code for all files.

2. Three.js Engine Setup

Prompt:

Modify the existing project to include Three.js via CDN.

Implement:

Scene, PerspectiveCamera, WebGLRenderer
Renderer auto-resizes on window resize
Add ambient + directional light
Add large ground plane
Add sky color or gradient background

Optimize:

Enable antialias only if needed
Use devicePixelRatio cap for performance

Output COMPLETE updated code.

3. Create Low-Poly Tank Model

Prompt:

Create a reusable Tank class using Three.js.

Requirements:

Build tank using BoxGeometry + CylinderGeometry
Separate parts:
Body
Turret
Barrel
Group into one object (THREE.Group)
Add basic material (low-poly style)
Position correctly on ground

Must be lightweight and optimized.

Output full class code.

4. Tank Movement System (Physics-Like)

Prompt:

Add a smooth movement system for the tank.

Requirements:

WASD controls:
W/S = forward/backward
A/D = rotation
Acceleration + deceleration (no instant speed)
Friction when no input
Clamp max speed
Frame-rate independent movement (delta time)

Output complete working implementation.

5. Mobile Touch Controls (Joystick)

Prompt:

Add mobile controls using HTML overlay.

Requirements:

Left side: virtual joystick (movement)
Right side: optional buttons
Touch-friendly UI
Works alongside keyboard (fallback)
Smooth analog movement (not just on/off)

Output full UI + JS logic.

6. Third-Person Camera System

Prompt:

Implement a smooth third-person camera that follows the tank.

Requirements:

Camera stays behind tank
Slight delay (lerp smoothing)
Rotates with tank direction
Adjustable distance and height

Must feel like a racing game camera.

7. Track Generation System

Prompt:

Create a simple racing track system.

Requirements:

Road using Plane or custom geometry
Boundaries (walls or barriers)
Visual contrast (road vs grass)
Modular track segments (so it can expand later)

Optimize geometry count.

8. Checkpoint System

Prompt:

Implement checkpoint-based progression.

Requirements:

Invisible checkpoint zones
Must pass in correct order
Track current checkpoint index
Reset if skipped

Output logic + visualization (debug mode optional).

9. Lap Counter System

Prompt:

Add lap system based on checkpoints.

Requirements:

Total laps configurable
UI display (Lap 1/3)
Only counts lap when all checkpoints passed

Output full working code.

10. Basic NPC AI (Waypoint System)

Prompt:

Create AI-controlled tanks using waypoints.

Requirements:

Follow path using array of positions
Smooth turning toward next waypoint
Variable speed (random slight variation)
Avoid jittering

Output AI system code.

11. Racing Mode (NPC Competition)

Prompt:

Create Racing Mode with NPCs.

Requirements:

Spawn player + 3–5 AI tanks
All follow same track
Determine positions (1st, 2nd, etc.)
Detect race finish

Output complete system.

12. Start Menu UI (Clean Game UI)

Prompt:

Create a full-screen Start Menu UI.

Requirements:

Buttons:
Start Game
Settings
Exit
Modern design (glass/blur or minimal)
Keyboard + mouse + touch support
Smooth transitions

Output HTML + CSS + JS.

13. Mode Selection Screen

Prompt:

Add a Mode Selection screen after clicking Start.

Modes:

Free Play (no AI, free roam)
Racing (NPC)
Multiplayer (placeholder for now)

Each button loads respective mode.

14. Settings Page (Functional)

Prompt:

Create a working Settings page.

Include:

Graphics quality (low/medium/high → affects shadows, resolution)
Sound toggle
Sensitivity slider
etc All features should work respectively
Settings must persist using localStorage.

15. Garage System

Prompt:

Create a Garage system where player selects tank.

Requirements:

Show multiple tank variants (color / stats)
Click to select
Save selection
Preview rotating tank model

Output full system.

16. UI HUD (In-Game)

Prompt:

Create in-game HUD.

Include:

Speed indicator
Lap counter
Position
Pause button

Must be responsive and non-intrusive.And Stylized properly to look like a racing game properly

17. Multiplayer Backend (WebSocket Setup)

Prompt:

Implement basic multiplayer using WebSockets.

Requirements:

Node.js server (simple)
Players connect via room ID
Sync position/rotation of tanks

Keep it simple but real-time.

18. Invite System (Room Code)

Prompt:

Add invite system for multiplayer.

Requirements:

Generate room code
Share code manually
Join via input field
Sync players into same game

Output full flow.

19. Multiplayer Race Logic

Prompt:

Extend multiplayer to support racing.

Requirements:

All players share same checkpoints
Sync lap progress
Show leaderboard

Handle basic desync issues.

20. Optimization Pass

Prompt:

Optimize the entire game.

Requirements:

Reduce draw calls
Limit FPS if needed
Mobile optimization
Disable heavy effects on low settings
Improve loading time

Output improved code + explanation.
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Serve static files from the current directory
app.use(express.static(__dirname));

// Room management
const rooms = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join-room', ({ roomId, variantId }) => {
        socket.join(roomId);
        console.log(`User ${socket.id} joined room: ${roomId}`);

        // Store player info
        socket.roomId = roomId;
        socket.variantId = variantId;

        // Notify others in the room
        socket.to(roomId).emit('player-joined', {
            id: socket.id,
            variantId: variantId
        });

        // Send existing players to the new player
        const clients = io.sockets.adapter.rooms.get(roomId);
        if (clients) {
            clients.forEach(clientId => {
                if (clientId !== socket.id) {
                    const clientSocket = io.sockets.sockets.get(clientId);
                    socket.emit('player-joined', {
                        id: clientId,
                        variantId: clientSocket.variantId
                    });
                }
            });
        }
    });

    socket.on('update-state', (state) => {
        if (socket.roomId) {
            socket.to(socket.roomId).emit('player-updated', {
                id: socket.id,
                ...state
            });
        }
    });

    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        if (socket.roomId) {
            socket.to(socket.roomId).emit('player-left', socket.id);
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});

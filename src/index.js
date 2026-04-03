const http = require('http');
const { Server } = require('socket.io');
const app = require("./app");
const config = require("./config/config");
const connectDB = require('./config/database');

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*", // Allow all for now, refine later if needed
        methods: ["GET", "POST", "PATCH"]
    }
});

// Attach io to app for use in controllers
app.set('io', io);

io.on('connection', (socket) => {
    console.log('[SOCKET] User connected:', socket.id);

    // Join vendor specific room
    socket.on('join_vendor', (vendorId) => {
        socket.join(`vendor_${vendorId}`);
        console.log(`[SOCKET] Socket ${socket.id} joined vendor_${vendorId}`);
    });

    // Join admin room
    socket.on('join_admin', () => {
        socket.join('admin_room');
        console.log(`[SOCKET] Socket ${socket.id} joined admin_room`);
    });

    // Join customer specific room
    socket.on('join_customer', (customerId) => {
        socket.join(`customer_${customerId}`);
        console.log(`[SOCKET] Socket ${socket.id} joined customer_${customerId}`);
    });

    socket.on('disconnect', () => {
        console.log('[SOCKET] User disconnected');
    });
});

const port = config.port;

connectDB();

server.listen(port, () => console.log("Listening at PORT: ", port));

// Store user positions
const userPositions = new Map();

const server = Bun.serve({
    port: 4444,
    fetch(req, server) {
        const url = new URL(req.url);
        
        // upgrade the request to a WebSocket
        if (server.upgrade(req)) {
            return; // do not return a Response
        }
        
        // Serve static files from public directory
        if (url.pathname === '/' || url.pathname === '/index.html') {
            const file = Bun.file('./public/index.html');
            return new Response(file, {
                headers: { 'Content-Type': 'text/html' }
            });
        }
        
        return new Response("Not Found", { status: 404 });
    },
    websocket: {
        open(ws) {
            // Subscribe the client to the "positions" channel
            ws.subscribe("positions");
            console.log("Client connected and subscribed to positions");
        },
        message(ws, message) {
            try {
                const messageStr = typeof message === 'string' ? message : message.toString();
                const data = JSON.parse(messageStr);
                
                // Handle ping request
                if (data.ping) {
                    ws.send(JSON.stringify({ pong: true }));
                    return;
                }
                
                if (data.user && data.position) {
                    // Save user position
                    userPositions.set(data.user, data.position);
                }
            } catch (e) {
                console.log("Received:", message);
            }
        },
        close(ws) {
            console.log("Client disconnected");
        }
    }, // handlers
});

// Send all user positions every 100ms
setInterval(() => {
    const positions = Object.fromEntries(userPositions);
    const message = JSON.stringify(positions);
    console.log("Broadcasting:", message);
    // Publish to all subscribed clients
    server.publish("positions", message);
}, 1);

console.log(`Server running at ${server.url}`);
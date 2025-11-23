import { GameEngine } from "./gameEngine";
import { WSGameManager } from "./wsGameManager";

// Initialize GameEngine
const gameEngine = new GameEngine({ mapWidth: 100, mapHeight: 100, gameTick: 300, proximity: 1 ,areaSize:25});

// Create server first, then pass to WSGameManager
let wsGameManager: WSGameManager;

// Authenticate function: creates crypto ID and maps it to name
function authenticate(name: string): string {
    const cryptoId = crypto.randomUUID();
    console.log(`User authenticated: ${name} -> ${cryptoId}`);
    return cryptoId;
}

const server = Bun.serve({
    port: 4444,
    async fetch(req, server) {
        const url = new URL(req.url);
        
        // CORS headers
        const corsHeaders = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
        };

        // Handle preflight requests
        if (req.method === 'OPTIONS') {
            return new Response(null, {
                status: 204,
                headers: corsHeaders
            });
        }
        
        // Handle login route
        if (url.pathname === '/authenticate' && req.method === 'POST') {
            let body = '';
            return req.text().then(text => {
                try {
                    const data = JSON.parse(text);
                    const cryptoId = authenticate(data.name);
                    return new Response(JSON.stringify({ cryptoId, name: data.name }), {
                        headers: { 
                            'Content-Type': 'application/json',
                            ...corsHeaders
                        }
                    });
                } catch (e) {
                    return new Response(JSON.stringify({ error: "Invalid request" }), {
                        status: 400,
                        headers: { 
                            'Content-Type': 'application/json',
                            ...corsHeaders
                        }
                    });
                }
            });
        }
        
        // Handle WebSocket upgrade only for /socket route
        if (url.pathname === '/socket') {
            const upgraded = server.upgrade(req);
            
            if (upgraded) {
                return; // do not return a Response
            }
        }
        
        // Serve static files from public/frontend directory
        let pathname = url.pathname === '/' ? '/index.html' : url.pathname;
        const filePath = './public/frontend' + pathname;
        const file = Bun.file(filePath);
        
        // Check if file exists
        const exists = await file.exists();
        if (!exists) {
            return new Response("Not Found", { status: 404, headers: corsHeaders });
        }
        
        // Determine content type based on file extension
        const ext = pathname.split('.').pop();
        const contentTypes: Record<string, string> = {
            'html': 'text/html',
            'css': 'text/css',
            'js': 'application/javascript',
            'json': 'application/json',
            'png': 'image/png',
            'jpg': 'image/jpeg',
            'jpeg': 'image/jpeg',
            'gif': 'image/gif',
            'svg': 'image/svg+xml',
            'ico': 'image/x-icon'
        };
        
        return new Response(file, {
            headers: { 
                'Content-Type': contentTypes[ext || ''] || 'application/octet-stream',
                ...corsHeaders
            }
        });  
      },
    websocket: {
        open(ws) {
            // Register client with WSGameManager
            wsGameManager.registerClient(ws);
            ws.subscribe("gameState");
            console.log("Client connected");
        },
        message(ws, message) {
            // Handle all incoming messages through WSGameManager
            wsGameManager.handleMessage(message, ws);
        },
        close(ws) {
            console.log("Client disconnected");
            wsGameManager.removeClient(ws);
        }
    }, // handlers
});

// Initialize WSGameManager with server instance
wsGameManager = new WSGameManager(gameEngine, server);

// Start game loop with callback to broadcast game state
gameEngine.startGame((gameState, deadPlayers) => {
    wsGameManager.broadcastGameState(deadPlayers);
});

console.log(`Server running at ${server.url}`);
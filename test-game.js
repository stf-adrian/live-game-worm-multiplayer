import WebSocket from 'ws';
import fs from 'fs';
import http from 'http';

const LOG_FILE = 'ws-messages.txt';

// Clear the log file
fs.writeFileSync(LOG_FILE, '');

function log(message) {
    const timestamp = new Date().toISOString();
    const logMessage = `[${timestamp}] ${message}\n`;
    console.log(logMessage.trim());
    fs.appendFileSync(LOG_FILE, logMessage);
}

async function authenticate(name) {
    log(`Authenticating as "${name}"...`);
    
    return new Promise((resolve, reject) => {
        const data = JSON.stringify({ name });
        
        const options = {
            hostname: 'localhost',
            port: 4444,
            path: '/authenticate',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': data.length
            }
        };
        
        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                try {
                    const response = JSON.parse(body);
                    log(`✓ Authentication successful. CryptoId: ${response.cryptoId}`);
                    resolve(response.cryptoId);
                } catch (e) {
                    reject(e);
                }
            });
        });
        
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

async function runTest() {
    try {
        // Step 1: Authenticate
        const cryptoId = await authenticate('TestPlayer');
        log(`CryptoId received: ${cryptoId}`);
        
        // Step 2: Connect to WebSocket
        log('Connecting to WebSocket...');
        const ws = new WebSocket('ws://localhost:4444/socket');
        
        ws.on('open', async () => {
            log('✓ WebSocket connected');
            
            // Step 3: Send join message
            const joinMsg = JSON.stringify({
                type: 'join',
                cryptoId: cryptoId,
                name: 'TestPlayer'
            });
            log(`→ SEND: ${joinMsg}`);
            ws.send(joinMsg);
            
            // Wait a moment before starting
            await new Promise(resolve => setTimeout(resolve, 500));
            
            // Step 4: Send start game message
            const startMsg = JSON.stringify({
                type: 'start',
                cryptoId: cryptoId
            });
            log(`→ SEND: ${startMsg}`);
            ws.send(startMsg);
            
            // Wait for game to start
            await new Promise(resolve => setTimeout(resolve, 500));
            
            // Step 5: Move right
            const moveRightMsg = JSON.stringify({
                type: 'move',
                cryptoId: cryptoId,
                direction: 'right'
            });
            log(`→ SEND: ${moveRightMsg}`);
            ws.send(moveRightMsg);
            
            // Wait a moment
            await new Promise(resolve => setTimeout(resolve, 300));
            
            // Step 6: Move down
            const moveDownMsg = JSON.stringify({
                type: 'move',
                cryptoId: cryptoId,
                direction: 'down'
            });
            log(`→ SEND: ${moveDownMsg}`);
            ws.send(moveDownMsg);
            
            // Wait to receive responses
            await new Promise(resolve => setTimeout(resolve, 2000));
            
            log('Closing WebSocket...');
            ws.close();
        });
        
        ws.on('message', (data) => {
            log(`← RECEIVE: ${data}`);
        });
        
        ws.on('close', () => {
            log('✓ WebSocket closed');
            log('\nAll done! Check ws-messages.txt for full log.');
        });
        
        ws.on('error', (error) => {
            log(`✗ WebSocket error: ${error.message}`);
        });
        
    } catch (error) {
        log(`✗ Error: ${error.message}`);
        process.exit(1);
    }
}

log('Starting test...');
log('='.repeat(60));
runTest();

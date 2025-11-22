# Live Game - Snake Multiplayer Server Specification

## Overview
A real-time multiplayer snake game server built with Bun WebSockets. Players authenticate with a username, connect via WebSocket, and start a game. The game engine runs in-memory and manages all player states with tick-based movement.

---

## 1. User Authentication & Login

### Login Flow (HTTP POST)
1. **Client Request**: User sends username via HTTP POST to `/login` endpoint
   ```json
   {
     "username": "playerName"
   }
   ```

2. **Server Response**: Server generates a UUID and returns it
   ```json
   {
     "uuid": "550e8400-e29b-41d4-a716-446655440000"
   }
   ```

3. **Server Storage**: The server maintains a UUID → Player Name mapping
   ```typescript
   const playerMap = new Map<string, string>();
   // Example:
   playerMap.set("550e8400-e29b-41d4-a716-446655440000", "playerName");
   ```

4. **Client Storage**: Client stores the UUID for WebSocket communication
   ```javascript
   localStorage.setItem('uuid', '550e8400-e29b-41d4-a716-446655440000');
   ```

---

## 2. WebSocket Connection

### Connection Handshake
1. **Client connects** to WebSocket endpoint
2. **Server subscribes client** to the "game" channel (or similar)
3. **Client is NOT automatically spawned** - waiting for `start_game` message

### On Successful Connection
- Server logs the client connection
- Awaits `start_game` message from client

### On Disconnect
- Remove player from game engine if currently playing
- Clean up WebSocket references

---

## 3. Game Start

### Start Game Message
After WebSocket connection is established, client sends:
```json
{
  "type": "start_game",
  "uuid": "550e8400-e29b-41d4-a716-446655440000"
}
```

### Server Spawning Logic
When receiving `start_game`:
1. **Validate UUID** exists in playerMap
2. **Spawn player** in game engine:
   - Random position on map: `x = random(0, MAP_WIDTH)`, `y = random(0, MAP_HEIGHT)`
   - Random initial direction: one of `["up", "down", "left", "right"]`
   - Initial snake: head only (no body parts yet)
   - `is_alive = true`
3. **Add to game engine** for tick-based movement
4. **Broadcast** updated game state to all clients

---

## 4. Game Engine Architecture

### Global Configuration
```typescript
// Timing configuration
const TICK_INTERVAL = 1000; // milliseconds between each game tick

// Map boundaries
const MAP_WIDTH = 100;
const MAP_HEIGHT = 100;

// Map size
const map_size = {
  x: MAP_WIDTH,
  y: MAP_HEIGHT
};
```

### Game Engine State
In-memory store managing all active players:
```typescript
type GameEngine = {
  [uuid: string]: {
    uuid: string
    username: string
    snake: {
      head: { x: number; y: number }
      body: Array<{ x: number; y: number }>  // List of body segments
    }
    direction: "up" | "down" | "left" | "right"  // Current direction
    nextDirection: "up" | "down" | "left" | "right"  // Queued direction for next tick
    is_alive: boolean
  }
}

type FoodEngine = Array<{ x: number; y: number }>
```

### Movement System

**Direction Changes**:
- When client sends `change_direction` message, update `nextDirection`
- On next tick, `nextDirection` becomes the active `direction`
- This prevents instant direction changes mid-tick

**Tick-Based Movement** (Every TICK_INTERVAL ms):
1. For each alive player in game engine:
   - Set `direction = nextDirection` (apply queued direction)
   - Calculate next head position based on `direction`:
     - `"up"`: new_head = {x: head.x, y: head.y - 1}
     - `"down"`: new_head = {x: head.x, y: head.y + 1}
     - `"left"`: new_head = {x: head.x - 1, y: head.y}
     - `"right"`: new_head = {x: head.x + 1, y: head.y}
   
2. **Check wall collision**: If new head is outside map bounds
   - Set `is_alive = false`
   - Remove from game engine
   - Continue to next player

3. **Check self collision**: If new head overlaps with own body
   - Set `is_alive = false`
   - Remove from game engine
   - Continue to next player

4. **Check other snake collision**: If new head overlaps with another snake's head or body
   - Set `is_alive = false`
   - Remove from game engine
   - Continue to next player

5. **Check food collision**: If new head overlaps with food
   - **Food eaten!**
   - Add new body segment at OLD food position: `body.push({x: food.x, y: food.y})`
   - Move head to new position: `head = new_head`
   - Remove eaten food from food array
   - Spawn new food at random position (not on snake or other food)
   - Continue

6. **Normal movement** (no collision):
   - Move head: `head = new_head`
   - Remove last body segment: `body.pop()` (snake doesn't grow)
   - Continue

7. **Broadcast** updated game state to all connected clients

---

## 5. Food System

### Food Generation
- **Initial spawn**: 5-10 food items at random positions on startup
- **Respawn on eat**: When food is eaten, spawn 1 new food at random position
- **Random position**: Ensure new food doesn't overlap with snakes or existing food

### Food Storage
```typescript
const foodEngine: Array<{ x: number; y: number }> = [];
```

---

## 6. WebSocket Message Protocol

### Messages Format Structure

#### CLIENT → SERVER

```typescript
type ClientMessage = 
  | StartGameMessage
  | ChangeDirectionMessage

type StartGameMessage = {
  type: "start_game"
  uuid: string
}

type ChangeDirectionMessage = {
  type: "change_direction"
  uuid: string
  direction: "up" | "down" | "left" | "right"
}
```

#### SERVER → CLIENT

```typescript
type ServerMessage = 
  | GameStateMessage

type GameStateMessage = {
  type: "game_state"
  players: {
    [uuid: string]: {
      username: string
      snake: {
        head: { x: number; y: number }
        body: Array<{ x: number; y: number }>
      }
      direction: "up" | "down" | "left" | "right"
      is_alive: boolean
    }
  }
  food: Array<{ x: number; y: number }>
  map_size: {
    x: number
    y: number
  }
}
```

### Message Details

**Start Game Message:**
- Client sends after WebSocket connection
- Server spawns player at random position with random direction
- Server broadcasts updated game state

**Change Direction Message:**
- Client sends to queue a direction change
- Processed at next game tick
- Ignored if invalid direction

**Game State Message:**
- Sent to all clients after every game tick
- Contains all players (alive and dead)
- Contains all current food positions
- Contains map dimensions

### Example Exchange

```
STEP 1: HTTP LOGIN
CLIENT SENDS:
POST /login
{
  "username": "Player1"
}

SERVER RESPONDS:
{
  "uuid": "550e8400-e29b-41d4-a716-446655440000"
}

---

STEP 2: WEBSOCKET CONNECT
CLIENT connects to WebSocket

SERVER acknowledges connection, waits for start_game

---

STEP 3: START GAME
CLIENT SENDS:
{
  "type": "start_game",
  "uuid": "550e8400-e29b-41d4-a716-446655440000"
}

SERVER SPAWNS PLAYER and broadcasts:
{
  "type": "game_state",
  "players": {
    "550e8400-e29b-41d4-a716-446655440000": {
      "username": "Player1",
      "snake": {
        "head": { "x": 50, "y": 50 },
        "body": []
      },
      "direction": "right",
      "is_alive": true
    }
  },
  "food": [
    { "x": 25, "y": 40 },
    { "x": 75, "y": 60 },
    { "x": 15, "y": 15 },
    { "x": 85, "y": 85 },
    { "x": 50, "y": 20 }
  ],
  "map_size": { "x": 100, "y": 100 }
}

---

STEP 4: CHANGE DIRECTION
CLIENT SENDS:
{
  "type": "change_direction",
  "uuid": "550e8400-e29b-41d4-a716-446655440000",
  "direction": "up"
}

SERVER QUEUES direction change

---

STEP 5: GAME TICK (1 second later)
SERVER PROCESSES:
  - Player1 moves right (old direction)
  - Direction change takes effect for next tick
  - Broadcasts new game state

SERVER BROADCASTS:
{
  "type": "game_state",
  "players": {
    "550e8400-e29b-41d4-a716-446655440000": {
      "username": "Player1",
      "snake": {
        "head": { "x": 51, "y": 50 },
        "body": []
      },
      "direction": "up",
      "is_alive": true
    }
  },
  "food": [
    { "x": 25, "y": 40 },
    { "x": 75, "y": 60 },
    { "x": 15, "y": 15 },
    { "x": 85, "y": 85 },
    { "x": 50, "y": 20 }
  ],
  "map_size": { "x": 100, "y": 100 }
}

---

STEP 6: EATING FOOD
CURRENT STATE:
- Player1 head at {x: 50, y: 21}
- Food at {x: 50, y: 20}
- Player1 direction: "up"

GAME TICK:
- Calculate next head: {x: 50, y: 20}
- Check collision with food at {x: 50, y: 20} - MATCH!
- Add body segment at food position: body.push({x: 50, y: 20})
- Move head to new position: head = {x: 50, y: 20}
- Remove eaten food
- Spawn new food at {x: 30, y: 40}
- Snake grows naturally (head moved, body added at old food position)

SERVER BROADCASTS:
{
  "type": "game_state",
  "players": {
    "550e8400-e29b-41d4-a716-446655440000": {
      "username": "Player1",
      "snake": {
        "head": { "x": 50, "y": 20 },
        "body": [{ "x": 50, "y": 20 }]
      },
      "direction": "up",
      "is_alive": true
    }
  },
  "food": [
    { "x": 25, "y": 40 },
    { "x": 75, "y": 60 },
    { "x": 15, "y": 15 },
    { "x": 85, "y": 85 },
    { "x": 30, "y": 40 }
  ],
  "map_size": { "x": 100, "y": 100 }
}

---

STEP 7: WALL COLLISION
- Player1 head at {x: 99, "y": 50}
- Player1 direction: "right"

GAME TICK:
- Calculate next head: {x: 100, y: 50}
- Check wall collision: x = 100 >= MAP_WIDTH (100) - OUT OF BOUNDS!
- Set is_alive = false
- Remove from game engine

SERVER BROADCASTS:
{
  "type": "game_state",
  "players": {
    "550e8400-e29b-41d4-a716-446655440000": {
      "username": "Player1",
      "snake": {
        "head": { "x": 99, "y": 50 },
        "body": [{ "x": 50, "y": 20 }, { "x": 50, "y": 21 }]
      },
      "direction": "right",
      "is_alive": false
    }
  },
  "food": [
    { "x": 25, "y": 40 },
    { "x": 75, "y": 60 },
    { "x": 15, "y": 15 },
    { "x": 85, "y": 85 },
    { "x": 30, "y": 40 }
  ],
  "map_size": { "x": 100, "y": 100 }
}
```

---

## 7. Server Initialization

### Startup Sequence
1. Initialize game engine as empty map: `const gameEngine = {}`
2. Initialize food array: `const foodEngine = []`
3. Initialize player map: `const playerMap = new Map()`
4. Spawn 5-10 initial food items at random positions
5. Start game loop interval: `setInterval(gameTick, TICK_INTERVAL)`
6. Start WebSocket server on port `4444`
7. Log: "Game server started. Tick interval: 1000ms, Map size: 100x100"

### Game Loop (gameTick function)
```typescript
function gameTick() {
  // 1. For each alive player, apply queued direction
  // 2. For each alive player, calculate next head position
  // 3. Check all collisions (walls, self, others, food)
  // 4. Update positions
  // 5. Remove dead players
  // 6. Broadcast game state to all clients
}
```

---

## 8. Error Handling

### Invalid Requests
- Invalid UUID in messages: Log warning, ignore
- Invalid direction value: Log warning, ignore
- Malformed JSON: Log error, ignore message
- `start_game` without valid UUID: Reject, close connection or respond with error

### Connection Errors
- Client disconnects unexpectedly: Mark inactive, remove from game
- WebSocket error: Log and clean up

---

## 9. Summary of Requirements

| Feature | Status | Notes |
|---------|--------|-------|
| User Login (HTTP POST) | ✓ Spec'd | Returns UUID, stores in playerMap |
| WebSocket Connection | ✓ Spec'd | No auto-spawn, awaits start_game |
| Game Start | ✓ Spec'd | start_game message spawns player |
| Spawning | ✓ Spec'd | Random position, random direction, no body |
| Tick-Based Movement | ✓ Spec'd | Global TICK_INTERVAL constant |
| Direction Queue | ✓ Spec'd | nextDirection applied next tick |
| Food System | ✓ Spec'd | Collision detection, respawn on eat |
| Natural Growth | ✓ Spec'd | Body added at food position |
| Collision Detection | ✓ Spec'd | Walls, self, others |
| Death | ✓ Spec'd | is_alive = false, removed from engine |
| Broadcasting | ✓ Spec'd | game_state every tick |
| Message Protocol | ✓ Spec'd | start_game, change_direction, game_state |

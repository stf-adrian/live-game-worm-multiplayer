import { LaidibugMovement } from "./entities/laidybug";
import { readFileSync, writeFileSync, existsSync } from 'fs';

export type PlayerStatus = "idle" | "playing" | "dead";
export type Direction = "up" | "down" | "left" | "right";

export interface Position {
    x: number;
    y: number;
}

interface Snake {
    head: Position;
    body: Position[];
}

export interface CutBodyPart {
    segments: Position[];
    cutTime: number; // Timestamp when body was cut
    playerName: string;
}

export interface Laifybug {
    id: string;
    x: number;
    y: number;
    areaX: number;
    areaY: number;
}

export interface Player {
    cryptoId: string;
    name: string;
    status: PlayerStatus;
    snake?: Snake;
    direction?: Direction;
    lastInstantMove?: number; // Timestamp of last instant move
    deathTime?: number; // Timestamp when player died
    score: number;
}

export class GameEngine {
    private players: Map<string, Player>;
    private foods: Position[] = [];
    private cutBodyParts: CutBodyPart[] = [];
    private laidibugs: LaidibugMovement[] = [];
    private mapWidth: number;
    private mapHeight: number;
    private proximity: number;
    private laidibugAreaSize: number;
    private gameTick: number = 1000; // 1 second in milliseconds
    private gameInterval: NodeJS.Timeout | null = null;
    private lastTickTime: number = 0; // Track when the last tick occurred
    private playersData: Map<string, {name: string; score: number}> = new Map();
    private playersFile = 'players.json';

    constructor(options: { mapWidth?: number; mapHeight?: number; gameTick?: number; proximity?: number; areaSize?: number } = {}) {
        const { mapWidth = 100, mapHeight = 100, gameTick = 1000, proximity = 1, areaSize = 10 } = options;
        this.players = new Map();
        this.mapWidth = mapWidth;
        this.mapHeight = mapHeight;
        this.gameTick = gameTick;
        this.proximity = proximity;
        this.laidibugAreaSize = areaSize;

        // Spawn laidybugs
        const areasX = Math.ceil(this.mapWidth / this.laidibugAreaSize);
        const areasY = Math.ceil(this.mapHeight / this.laidibugAreaSize);
        for (let ax = 0; ax < areasX; ax++) {
            for (let ay = 0; ay < areasY; ay++) {
                const x = ax * this.laidibugAreaSize + Math.floor(Math.random() * this.laidibugAreaSize);
                const y = ay * this.laidibugAreaSize + Math.floor(Math.random() * this.laidibugAreaSize);
                const zone = {x1: ax * this.laidibugAreaSize, y1: ay * this.laidibugAreaSize, x2: ax * this.laidibugAreaSize + this.laidibugAreaSize - 1, y2: ay * this.laidibugAreaSize + this.laidibugAreaSize - 1};
                this.laidibugs.push(new LaidibugMovement(`bug-${ax}-${ay}`, zone, x, y));
            }
        }

        this.loadPlayersData();
    }

    private loadPlayersData(): void {
        if (existsSync(this.playersFile)) {
            try {
                const data = JSON.parse(readFileSync(this.playersFile, 'utf-8'));
                this.playersData = new Map(Object.entries(data));
            } catch (e) {
                console.log('Failed to load players data:', e);
            }
        }
    }

    private savePlayersData(): void {
        try {
            const data = Object.fromEntries(this.playersData);
            writeFileSync(this.playersFile, JSON.stringify(data, null, 2));
        } catch (e) {
            console.log('Failed to save players data:', e);
        }
    }

    private savePlayerScore(cryptoId: string): void {
        const player = this.players.get(cryptoId);
        if (player) {
            this.playersData.set(cryptoId, {name: player.name, score: player.score});
            this.savePlayersData();
        }
    }

    public getMaxScore(): number {
        const scores = Array.from(this.playersData.values()).map(p => p.score);
        return scores.length > 0 ? Math.max(...scores) : 0;
    }

    public getTop10(): {name: string; score: number}[] {
        return Array.from(this.playersData.values())
            .sort((a, b) => b.score - a.score)
            .slice(0, 10);
    }

    /**
     * Add a player to the game in idle state
     */
    addPlayer(cryptoId: string, name: string): void {
        const existing = this.playersData.get(cryptoId);
        const score = existing ? existing.score : 0;
        this.players.set(cryptoId, {
            cryptoId,
            name,
            status: "idle",
            score
        });
        // Save if new
        if (!existing) {
            this.playersData.set(cryptoId, {name, score});
            this.savePlayersData();
        }
        console.log(`Player added: ${name} (${cryptoId}) - Status: idle, Score: ${score}`);
    }

    /**
     * Get player by cryptoId
     */
    getPlayerByCryptoId(cryptoId: string): Player | undefined {
        return this.players.get(cryptoId);
    }

    /**
     * Get all players except the one with specified cryptoId
     */
    getOtherPlayers(cryptoId: string): Player[] {
        return Array.from(this.players.entries())
            .filter(([id]) => id !== cryptoId)
            .map(([_, player]) => player);
    }

    /**
     * Get entities visible within viewport around a player
     */
    getVisibleEntities(cryptoId: string, viewportSize: number = 25) {
        const player = this.players.get(cryptoId);
        if (!player || !player.snake) {
            return {
                otherPlayers: [],
                foods: [],
                cutBodyParts: [],
                viewport: { minX: 0, maxX: viewportSize, minY: 0, maxY: viewportSize }
            };
        }

        const centerX = player.snake.head.x;
        const centerY = player.snake.head.y;
        const halfView = Math.floor(viewportSize / 2);

        const minX = centerX - halfView;
        const maxX = centerX + halfView;
        const minY = centerY - halfView;
        const maxY = centerY + halfView;

        // Helper to check if position is in viewport
        const isInViewport = (x: number, y: number) => 
            x >= minX && x <= maxX && y >= minY && y <= maxY;

        // Helper to check if any part of snake is visible
        const isSnakeVisible = (snake?: { head: Position; body: Position[] }) => {
            if (!snake) return false;
            if (isInViewport(snake.head.x, snake.head.y)) return true;
            return snake.body.some(segment => isInViewport(segment.x, segment.y));
        };

        // Filter other players
        const otherPlayers = this.getOtherPlayers(cryptoId)
            .filter(p => isSnakeVisible(p.snake));

        // Filter foods
        const foods = this.foods.filter(food => isInViewport(food.x, food.y));

        // Filter cut body parts
        const cutBodyParts = this.cutBodyParts.filter(part => 
            part.segments.some(segment => isInViewport(segment.x, segment.y))
        );

        return {
            otherPlayers,
            foods,
            cutBodyParts,
            viewport: { minX, maxX, minY, maxY, centerX, centerY }
        };
    }

    /**
     * Get a random position within the map bounds
     */
    private getRandomPos(): Position {
        return {
            x: Math.floor(Math.random() * this.mapWidth),
            y: Math.floor(Math.random() * this.mapHeight)
        };
    }

    /**
     * Move a position in a given direction
     */
    private move(direction: "up" | "down" | "left" | "right", x: number, y: number): Position {
        const moves = {
            up: { x: 0, y: -1 },
            down: { x: 0, y: 1 },
            left: { x: -1, y: 0 },
            right: { x: 1, y: 0 }
        };

        const delta = moves[direction];
        return {
            x: x + delta.x,
            y: y + delta.y
        };
    }

    /**
     * Get the default snake configuration
     */
    private getDefaultSnake(): Snake {
        const headPos = this.getRandomPos();
        const bodyPart1 = this.move("down", headPos.x, headPos.y);

        return {
            head: headPos,
            body: [bodyPart1]
        };
    }

    /**
     * Spawn a food at a random location, ensuring minimum distance from other foods
     */
    private spawnFood(): Position {
        const minDistance = Math.floor(Math.min(this.mapWidth, this.mapHeight) / 10);
        const maxAttempts = 100;
        let attempts = 0;
        let food: Position;

        do {
            food = this.getRandomPos();
            attempts++;
        } while (attempts < maxAttempts && this.foods.some(existing => 
            Math.abs(existing.x - food.x) + Math.abs(existing.y - food.y) < minDistance
        ));

        this.foods.push(food);
        console.log(`Food spawned at (${food.x}, ${food.y})`);
        return food;
    }

    /**
     * Ensure there are always 10 foods on the map
     */
    private maintainFoodCount(): void {
        const targetFoodCount = 30;
        while (this.foods.length < targetFoodCount) {
            this.spawnFood();
        }
    }

    /**
     * Try to eat food at a specific position
     * Returns true if food was eaten, false otherwise
     */
    private eatFood(x: number, y: number): boolean {
        const foodIndex = this.foods.findIndex(food => food.x === x && food.y === y);
        
        if (foodIndex !== -1) {
            // Remove the eaten food
            this.foods.splice(foodIndex, 1);
            console.log(`Food eaten at (${x}, ${y})`);
            
            // Spawn new food to maintain count
            this.spawnFood();
            
            return true;
        }
        
        return false;
    }

    getFoods(){
        return this.foods;
    }
    /**
     * Start the game for a specific player
     */
    startGameForPlayer(cryptoId: string): void {
        const player = this.players.get(cryptoId);
        if (!player) {
            console.log(`Player not found: ${cryptoId}`);
            return;
        }

        player.status = "playing";
        player.snake = this.getDefaultSnake();
        player.direction="up";
        console.log(`Game started for player ${player.name} (${cryptoId})`);
        console.log(`Snake initialized at head: (${player.snake.head.x}, ${player.snake.head.y})`);
    }

    /**
     * Set the direction for a player's snake and perform instant move if allowed
     * Returns array of cryptoIds of players who died
     */
    setPlayerDirection(cryptoId: string, direction: "up" | "down" | "left" | "right"): string[] {
        const player = this.players.get(cryptoId);
        if (!player) {
            console.log(`Player not found: ${cryptoId}`);
            return [];
        }
        
        // Prevent 180-degree turns (moving into body)
        if (player.direction && player.snake && player.snake.body.length > 0) {
            const oppositeDirections: Record<Direction, Direction> = {
                'up': 'down',
                'down': 'up',
                'left': 'right',
                'right': 'left'
            };
            
            if (direction === oppositeDirections[player.direction]) {
                console.log(`Player ${player.name} tried to move ${direction} but current direction is ${player.direction} - blocked`);
                return [];
            }
        }
        
        player.direction = direction;
        console.log(`Player ${player.name} (${cryptoId}) direction set to: ${direction}`);
        
        // Perform instant move
        return this.instantMovePlayer(cryptoId);
    }

    /**
     * Instantly move a player if they haven't moved yet in this tick
     * Returns array of cryptoIds of players who died
     */
    private instantMovePlayer(cryptoId: string): string[] {
        const player = this.players.get(cryptoId);
        if (!player || player.status !== "playing") {
            return [];
        }

        const now = Date.now();
        
        // Only allow instant move if player hasn't moved during this tick cycle
        const movedDuringThisTick = player.lastInstantMove && 
                                    player.lastInstantMove > this.lastTickTime;
        
        if (movedDuringThisTick) {
            console.log(`Player ${player.name} instant move blocked - already moved this tick`);
            return [];
        }

        // Update last instant move timestamp
        player.lastInstantMove = now;
        console.log(`Player ${player.name} performing instant move`);

        // Move the player
        const deadPlayer = this.movePlayer(player, cryptoId);
        
        // Maintain food count after movement
        this.maintainFoodCount();
        
        return deadPlayer ? [deadPlayer] : [];
    }

    /**
     * Move laidybugs
     */
    private movelaidybugs(): void {
        for (const bug of this.laidibugs) {
            // Find closest body segment within proximity
            let targetSegment: { x: number; y: number } | null = null;
            let minDist = Infinity;
            for (const [id, player] of this.players.entries()) {
                if (player.status !== "playing" || !player.snake) continue;
                // Check head
                let dist = Math.abs(player.snake.head.x - bug.x) + Math.abs(player.snake.head.y - bug.y);
                if (dist <= this.proximity && dist < minDist) {
                    targetSegment = player.snake.head;
                    minDist = dist;
                }
                // Check body segments
                for (const segment of player.snake.body) {
                    dist = Math.abs(segment.x - bug.x) + Math.abs(segment.y - bug.y);
                    if (dist <= this.proximity && dist < minDist) {
                        targetSegment = segment;
                        minDist = dist;
                    }
                }
            }

            if (targetSegment) {
                bug.moveTowards(targetSegment.x, targetSegment.y);
            } else {
                bug.step();
            }

            // Check if bug is on a player's body segment
            for (const [id, player] of this.players.entries()) {
                if (player.status !== "playing" || !player.snake) continue;
                // Check head
                if (player.snake.head.x === bug.x && player.snake.head.y === bug.y) {
                    // If on head, perhaps kill the player or something, but for now, ignore
                    continue;
                }
                // Check body
                const bodyIndex = player.snake.body.findIndex(segment => segment.x === bug.x && segment.y === bug.y);
                if (bodyIndex !== -1) {
                    // Cut the body from that index
                    console.log(`Laifybug cut ${player.name}'s body at index ${bodyIndex}`);
                    const cutSegments = player.snake.body.slice(bodyIndex);
                    this.cutBodyParts.push({
                        segments: cutSegments,
                        cutTime: Date.now(),
                        playerName: player.name
                    });
                    player.snake.body = player.snake.body.slice(0, bodyIndex);
                    // Respawn bug randomly in area
                    bug.x = bug.zone.x1 + Math.floor(Math.random() * (bug.zone.x2 - bug.zone.x1 + 1));
                    bug.y = bug.zone.y1 + Math.floor(Math.random() * (bug.zone.y2 - bug.zone.y1 + 1));
                    break;
                }
            }
        }
    }
    private movePlayer(player: Player, cryptoId: string): string | null {
        if (!player.snake || !player.direction) {
            return null;
        }

        const newHeadPos = this.move(player.direction, player.snake.head.x, player.snake.head.y);
        
        // Check if player went out of bounds
        if (newHeadPos.x < 0 || newHeadPos.x >= this.mapWidth || 
            newHeadPos.y < 0 || newHeadPos.y >= this.mapHeight) {
            console.log(`Player ${player.name} died - out of bounds at (${newHeadPos.x}, ${newHeadPos.y}). Map bounds: (0-${this.mapWidth-1}, 0-${this.mapHeight-1})`);
            player.status = "dead";
            player.deathTime = Date.now();
            this.savePlayerScore(cryptoId);
            console.log(`Player status set to: ${player.status}`);
            return cryptoId;
        }
        
        // Check if snake collides with its own body
        const bodyCollisionIndex = player.snake.body.findIndex(
            segment => segment.x === newHeadPos.x && segment.y === newHeadPos.y
        );
        
        if (bodyCollisionIndex !== -1) {
            // Cut the body from the collision point onwards
            console.log(`Player ${player.name} ate own body at index ${bodyCollisionIndex}, cutting tail from ${player.snake.body.length} to ${bodyCollisionIndex}`);
            
            // Store the cut parts for visual effect
            const cutSegments = player.snake.body.slice(bodyCollisionIndex);
            this.cutBodyParts.push({
                segments: cutSegments,
                cutTime: Date.now(),
                playerName: player.name
            });
            
            // Remove old cut body parts (older than 3 seconds)
            const now = Date.now();
            this.cutBodyParts = this.cutBodyParts.filter(part => now - part.cutTime < 3000);
            
            player.snake.body = player.snake.body.slice(0, bodyCollisionIndex);
        }
        
        // Check collision with other players' bodies
        let ateOtherBody = false;
        for (const [otherId, otherPlayer] of this.players.entries()) {
            if (otherId === cryptoId || !otherPlayer.snake || otherPlayer.status !== "playing") continue;
            
            const bodyIndex = otherPlayer.snake.body.findIndex(
                segment => segment.x === newHeadPos.x && segment.y === newHeadPos.y
            );
            
            if (bodyIndex !== -1) {
                // Collision with other player's body
                console.log(`Player ${player.name} ate body part of ${otherPlayer.name} at index ${bodyIndex}`);
                
                // Cut the eaten player's body from that index
                const cutSegments = otherPlayer.snake.body.slice(bodyIndex);
                this.cutBodyParts.push({
                    segments: cutSegments,
                    cutTime: Date.now(),
                    playerName: otherPlayer.name
                });
                
                // Remove old cut body parts (older than 3 seconds)
                const now = Date.now();
                this.cutBodyParts = this.cutBodyParts.filter(part => now - part.cutTime < 3000);
                
                otherPlayer.snake.body = otherPlayer.snake.body.slice(0, bodyIndex);
                
                ateOtherBody = true;
                break; // Only eat one body part per move
            }
        }
        
        // Check if snake ate food
        const ateFood = this.eatFood(newHeadPos.x, newHeadPos.y);
        if (ateFood) {
            player.score++;
        }
        
        // Update body: always add old head to body
        player.snake.body.unshift(player.snake.head);
        
        // If didn't eat anything, remove tail
        if (!ateFood && !ateOtherBody) {
            player.snake.body.pop();
        } else if (ateOtherBody) {
            player.score++;
        }
        
        // Update head position
        player.snake.head = newHeadPos;
        return null;
    }

    /**
     * Start the game loop
     */
    startGame(onGameStateUpdate?: (gameState: any, deadPlayers?: string[]) => void): void {

        if (this.gameInterval) {
            console.log("Game is already running");
            return;
        }

        this.gameInterval = setInterval(() => {
            const deadPlayers: string[] = [];
            const currentTickTime = Date.now();
            
            // Maintain food count
            this.maintainFoodCount();
            
            // Iterate through all players and move them
            this.players.forEach((player, cryptoId) => {
                if (player.status === "playing") {
                    // Skip if player already did an instant move during this tick interval
                    const movedDuringThisTick = player.lastInstantMove && 
                                                player.lastInstantMove > this.lastTickTime;
                    
                    if (movedDuringThisTick) {
                        console.log(`Skipping tick move for ${player.name} - already moved via instant move`);
                    } else {
                        console.log("moving player to ",player.direction)
                        const died = this.movePlayer(player, cryptoId);
                        if (died) {
                            deadPlayers.push(died);
                        }
                    }
                }
            });

            // Update last tick time
            this.lastTickTime = currentTickTime;

            // Remove dead players after 5 seconds
            this.players.forEach((player, cryptoId) => {
                if (player.status === "dead" && player.deathTime && Date.now() - player.deathTime > 5000) {
                    this.removePlayer(cryptoId);
                }
            });

            // Move laidybugs
            this.movelaidybugs();

            // Call the callback with the updated game state and dead players
            if (onGameStateUpdate) {
                onGameStateUpdate(this.getGameState(), deadPlayers);
            }
        }, this.gameTick);

        console.log(`Game started with tick interval of ${this.gameTick}ms`);
    }

    removePlayer(cryptoId: string): void {
        this.players.delete(cryptoId);
        console.log(`Player removed: ${cryptoId}`);
    }

    getGameState(): any {
        return {
            players: Array.from(this.players.entries()).map(([id, player]) => ({
                ...player
            })),
            foods: this.foods,
            cutBodyParts: this.cutBodyParts,
            laifybugs: this.laidibugs.map(b => ({ id: b.id, x: b.x, y: b.y, areaX: Math.floor(b.zone.x1 / this.laidibugAreaSize), areaY: Math.floor(b.zone.y1 / this.laidibugAreaSize), dir: b.dir }))
        };
    }

    getMapData(): { width: number; height: number } {
        return {
            width: this.mapWidth,
            height: this.mapHeight
        };
    }
}

import { GameEngine } from "./gameEngine";
import type { Player, Direction, Laifybug, Position, CutBodyPart } from "./gameEngine";

// Message types sent FROM client TO server
export type ClientMessage = 
  | { type: "join"; cryptoId: string; name: string }
  | { type: "start"; cryptoId: string }
  | { type: "move"; cryptoId: string; direction: Direction }
  | { type: "leave"; cryptoId: string };

// Message types sent FROM server TO clients
export type ServerMessage =
  | { type: "joined"; cryptoId: string; name: string }
  | { type: "gameState"; me: Player | null; otherPlayers: Player[]; foods: Position[]; allFoods: Position[]; laidybugs: Laifybug[]; cutBodyParts: CutBodyPart[]; viewport: any }
  | { type: "playerJoined"; player: Player }
  | { type: "playerLeft"; cryptoId: string }
  | { type: "gameStarted"; players: Player[] }
  | { type: "error"; message: string }
  | { type: "map_data"; width: number; height: number }
  | { type: "game_started_for_you"; userId: string }
  | { type: "you_died"; message: string }
  | { type: "leaderboard"; maxScore: number; top10: {name: string; score: number}[] };

export interface WSClient {
  ws: any; // WebSocket instance
  cryptoId?: string;
  name?: string;
}

export class WSGameManager {
  private gameEngine: GameEngine;
  private server: any; // Bun server instance for publishing
  private clients: Map<string, any>; // Map cryptoId to WebSocket

  constructor(gameEngine: GameEngine, server: any) {
    this.gameEngine = gameEngine;
    this.server = server;
    this.clients = new Map();
  }

  /**
   * Register a new WebSocket client
   */
  registerClient(ws: any): void {
    console.log(`Client connected`);
  }

  /**
   * Remove a client
   */
  removeClient(ws: any): void {
    console.log(`Client disconnected`);
  }

  broadcastGameState(deadPlayers?: string[]): void {
    const fullGameState = this.gameEngine.getGameState();
    
    // Send personalized game state to each connected client
    this.clients.forEach((ws, cryptoId) => {
      const me = this.gameEngine.getPlayerByCryptoId(cryptoId);
      const visible = this.gameEngine.getVisibleEntities(cryptoId, 25);
      
      console.log(`Sending to ${cryptoId}: me=${me?.name}, otherPlayers=${visible.otherPlayers.length}, foods=${visible.foods.length}`);
      
      ws.send(JSON.stringify({
        type: "gameState",
        me: me || null,
        otherPlayers: visible.otherPlayers,
        foods: this.gameEngine.getFoods(),
        allFoods: fullGameState.foods, // All foods for minimap
        laidibugs: fullGameState.laifybugs,
        cutBodyParts: visible.cutBodyParts,
        viewport: visible.viewport
      }));
    });
    
    // Send death notification to dead players
    if (deadPlayers && deadPlayers.length > 0) {
      deadPlayers.forEach(cryptoId => {
        const ws = this.clients.get(cryptoId);
        if (ws) {
          ws.send(JSON.stringify({
            type: "you_died",
            message: "You died! You went out of bounds."
          }));
          ws.send(JSON.stringify({
            type: "leaderboard",
            maxScore: this.gameEngine.getMaxScore(),
            top10: this.gameEngine.getTop10()
          }));
        }
      });
    }
  }

  /**
   * Handle incoming message from any client
   * Parses message and extracts crypto ID from the message itself
   */
  handleMessage(messageData: any, ws?: any): void {
    try {
      const message: ClientMessage = typeof messageData === 'string' 
        ? JSON.parse(messageData) 
        : messageData;
        console.log("[MESSAGE_RECEIVED]",message)
      switch (message.type) {
        case "join":
          // Handle player join - crypto ID is sent from client
          console.log(`Player ${message.name} (${message.cryptoId}) attempting to join`);
          this.gameEngine.addPlayer(message.cryptoId, message.name);
          
          // Register the WebSocket with cryptoId
          if (ws) {
            this.clients.set(message.cryptoId, ws);
            
            // Send map data to this player
            const mapData = this.gameEngine.getMapData();
            ws.send(JSON.stringify({
              type: "map_data",
              width: mapData.width,
              height: mapData.height
            }));

            // Send leaderboard
            ws.send(JSON.stringify({
              type: "leaderboard",
              maxScore: this.gameEngine.getMaxScore(),
              top10: this.gameEngine.getTop10()
            }));
          }
          
          // Broadcast updated game state immediately
          this.broadcastGameState();
          break;

        case "start":
          // Handle game start for player
          console.log(`Player ${message.cryptoId} starting game`);
          this.gameEngine.startGameForPlayer(message.cryptoId);
          
          // Send personal message to this user
          const clientWs = this.clients.get(message.cryptoId);
          if (clientWs) {
            clientWs.send(JSON.stringify({
              type: "game_started_for_you",
              userId: message.cryptoId
            }));
          }
          
          // Broadcast updated game state immediately
          this.broadcastGameState();
          break;

        case "move":
          // Handle player movement - instant move with cooldown
          const deadPlayers = this.gameEngine.setPlayerDirection(message.cryptoId, message.direction);
          // Broadcast updated game state immediately after instant move
          this.broadcastGameState(deadPlayers.length > 0 ? deadPlayers : undefined);
          break;

        case "leave":
          // Handle player leave
          console.log(`Player ${message.cryptoId} leaving game`);
          this.gameEngine.removePlayer(message.cryptoId);
          break;

        default:
          console.log("Unknown message type:", message);
      }
    } catch (e) {
      console.log("Failed to parse message:", e);
    }
  }
}

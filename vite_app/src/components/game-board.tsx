/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
"use client"

import type React from "react"
import { useState, useEffect, useRef, useCallback } from "react"
import { WS_URL } from "@/lib/config"
import { motion } from "framer-motion"
import { nav } from "framer-motion/client"

interface Player {
  cryptoId: string
  name: string
  status: "idle" | "playing" | "dead"
  snake?: {
    head: { x: number; y: number }
    body: { x: number; y: number }[]
  }
  direction?: "up" | "down" | "left" | "right"
  deathTime?: number
}

interface CutBodyPart {
  segments: { x: number; y: number }[]
  cutTime: number
  playerName: string
}

interface GameMessage {
  type: string
  me?: Player
  otherPlayers?: Player[]
  foods?: { x: number; y: number }[]
  allFoods?: { x: number; y: number }[]
  cutBodyParts?: CutBodyPart[]
  laidibugs?: { id: string; x: number; y: number; areaX: number; areaY: number; dir: number }[]
  viewport?: { minX: number; maxX: number; minY: number; maxY: number; centerX: number; centerY: number }
  player?: Player
  cryptoId?: string
  width?: number
  height?: number
  maxScore?: number
  top10?: {name: string; score: number}[]
  [key: string]: unknown
}

interface GameBoardProps {
  cryptoId: string
  playerName: string
  onLogout: () => void
  isMobile: boolean
}

export const GameBoard: React.FC<GameBoardProps> = ({ cryptoId, playerName, onLogout, isMobile }) => {
  const [me, setMe] = useState<Player | null>(null)
  const [otherPlayers, setOtherPlayers] = useState<Player[]>([])
  const [foods, setFoods] = useState<{ x: number; y: number }[]>([])
  const [allFoods, setAllFoods] = useState<{ x: number; y: number }[]>([])
  const [cutBodyParts, setCutBodyParts] = useState<CutBodyPart[]>([])
  const [laidibugs, setLaidibugs] = useState<{ id: string; x: number; y: number; areaX: number; areaY: number; dir: number }[]>([])
  const [connected, setConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const [gameStarted, setGameStarted] = useState(false)
  const [isDead, setIsDead] = useState(false)
  const [notifications, setNotifications] = useState<string[]>([])
  const [mapWidth, setMapWidth] = useState(100)
  const [mapHeight, setMapHeight] = useState(100)
  const [currentTime, setCurrentTime] = useState(() => Date.now())
  const [viewport, setViewport] = useState({ minX: 0, maxX: 25, minY: 0, maxY: 25, centerX: 12.5, centerY: 12.5 })
  const [prevBodyLength, setPrevBodyLength] = useState(0)
  const [eatAnimationKey, setEatAnimationKey] = useState(0)
  const [leaderboard, setLeaderboard] = useState<{maxScore: number; top10: {name: string; score: number}[]} | null>(null)
  const wsRef = useRef<WebSocket | null>(null)
  const cryptoIdRef = useRef(cryptoId)
  const playerNameRef = useRef(playerName)
  const containerRef = useRef<HTMLDivElement>(null)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    cryptoIdRef.current = cryptoId
    playerNameRef.current = playerName
  }, [cryptoId, playerName])


  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(Date.now())
    }, 50)

    return () => clearInterval(interval)
  }, [])

  const connect = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      console.log("WebSocket already connected")
      return
    }

    if (wsRef.current && wsRef.current.readyState === WebSocket.CONNECTING) {
      console.log("WebSocket already connecting")
      return
    }

    console.log("Creating new WebSocket connection to", `${WS_URL}/socket`)
    const ws = new WebSocket(`${WS_URL}/socket`)
    wsRef.current = ws

    ws.onopen = () => {
      console.log("Connected to game server")
      setConnected(true)
      setLoading(false)
      ws.send(JSON.stringify({ type: "join", cryptoId: cryptoIdRef.current, name: playerNameRef.current }))
    }

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as GameMessage

        switch (message.type) {
          case "map_data":
            setMapWidth(message.width || 100)
            setMapHeight(message.height || 100)
            break
          case "gameState":
            setMe(message.me || null)
            setOtherPlayers(message.otherPlayers || [])
            setFoods(message.foods || [])
            setAllFoods(message.allFoods || [])
            setCutBodyParts(message.cutBodyParts || [])
            setLaidibugs(message.laidibugs || [])
            if (message.viewport) {
              setViewport(message.viewport)
            }
            break
          case "game_started_for_you":
            setGameStarted(true)
            setIsDead(false)
            setNotifications((prev) => [...prev, "Game started!"])
            setTimeout(() => {
              setNotifications((prev) => prev.slice(1))
            }, 3000)
            break
          case "you_died":
            setIsDead(true)
            setGameStarted(false)
            break
          case "leaderboard":
            setLeaderboard({maxScore: message.maxScore || 0, top10: message.top10 || []})
            break
          case "playerJoined":
            if (message.player?.name) {
              setNotifications((prev) => [...prev, `${message?.player?.name} joined!`])
              setTimeout(() => {
                setNotifications((prev) => prev.slice(1))
              }, 3000)
            }
            break
          case "playerLeft":
            setNotifications((prev) => [...prev, "A player left"])
            setTimeout(() => {
              setNotifications((prev) => prev.slice(1))
            }, 3000)
            break
        }
      } catch (e) {
        console.log("Failed to parse message:", e)
      }
    }

    ws.onerror = (error) => {
      console.error("WebSocket error:", error)
      setLoading(false)
    }

    ws.onclose = () => {
      console.log("Disconnected from server")
      setConnected(false)
      wsRef.current = null
    }
  }, [])

  useEffect(() => {
    connect()
  }, [connect])

  const handleStartGame = () => {
    if (!connected) {
      setLoading(true)
      connect()
    } else {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        setIsDead(false)
        wsRef.current.send(
          JSON.stringify({
            type: "start",
            cryptoId,
          }),
        )
      }
    }
  }

  const handleRestartGame = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      setIsDead(false)
      wsRef.current.send(
        JSON.stringify({
          type: "start",
          cryptoId,
        }),
      )
    }
  }

  const handleDirectionPress = (direction: "up" | "down" | "left" | "right") => {
    if (connected && gameStarted) {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: "move",
          cryptoId,
          direction,
        }))
      }
    }
  }

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (!gameStarted || !connected) return

      const key = e.key.toLowerCase()

      switch (key) {
        case "arrowup":
        case "w":
          e.preventDefault()
          handleDirectionPress("up")
          break
        case "arrowdown":
        case "s":
          e.preventDefault()
          handleDirectionPress("down")
          break
        case "arrowleft":
        case "a":
          e.preventDefault()
          handleDirectionPress("left")
          break
        case "arrowright":
        case "d":
          e.preventDefault()
          handleDirectionPress("right")
          break
      }
    }

    window.addEventListener("keydown", handleKeyPress)
    return () => window.removeEventListener("keydown", handleKeyPress)
  }, [connected, gameStarted, cryptoId])

  useEffect(() => {
    const handleTouchStart = (e: TouchEvent) => {
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      }
    }

    const handleTouchEnd = (e: TouchEvent) => {
      if (!touchStartRef.current || !gameStarted || !connected) return

      const touchEnd = {
        x: e.changedTouches[0].clientX,
        y: e.changedTouches[0].clientY,
      }

      const dx = touchEnd.x - touchStartRef.current.x
      const dy = touchEnd.y - touchStartRef.current.y
      const threshold = 30

      if (Math.abs(dx) > Math.abs(dy)) {
        if (dx > threshold) handleDirectionPress("right")
        else if (dx < -threshold) handleDirectionPress("left")
      } else {
        if (dy > threshold) handleDirectionPress("down")
        else if (dy < -threshold) handleDirectionPress("up")
      }

      touchStartRef.current = null
    }

    if (isMobile) {
      containerRef.current?.addEventListener("touchstart", handleTouchStart)
      containerRef.current?.addEventListener("touchend", handleTouchEnd)

      return () => {
        containerRef.current?.removeEventListener("touchstart", handleTouchStart)
        containerRef.current?.removeEventListener("touchend", handleTouchEnd)
      }
    }
  }, [gameStarted, connected, isMobile])

  const handleLogout = () => {
    localStorage.removeItem("playerCryptoId")
    localStorage.removeItem("playerName")
    if (wsRef.current) {
      wsRef.current.close()
    }
    onLogout()
  }

  const snakeLength = me?.snake ? me.snake.body.length + 1 : 0

  if (loading) {
    return (
      <motion.div className="w-full h-full flex items-center justify-center bg-black" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>
        <motion.div className="text-center" initial={{ y: 20 }} animate={{ y: 0 }} transition={{ duration: 0.5, delay: 0.2 }}>
          <motion.div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.5, delay: 0.4 }}></motion.div>
          <motion.p className="text-primary font-mono" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.6 }}>Connecting to game server...</motion.p>
        </motion.div>
      </motion.div>
    )
  }

  return (
    <motion.div className="w-full h-dvh flex flex-col bg-black text-primary font-mono overflow-hidden" ref={containerRef} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>
      {/* Header */}
      <motion.div
        className="flex items-center justify-between gap-2 p-2 md:p-4 border-b-2 border-primary flex-shrink-0"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        <motion.h1 className="text-xl md:text-2xl font-bold" initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.5, delay: 0.1 }}>🐍 SNAKE BATTLE</motion.h1>
        <motion.div className="flex items-center gap-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.2 }}>
          <motion.div className="flex items-center gap-2" initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.5, delay: 0.3 }}>
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.5, delay: 0.4 }}>👥</motion.span>
            <motion.span className="font-bold" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.5 }}>{(me ? 1 : 0) + otherPlayers.length}</motion.span>
          </motion.div>
          <motion.div className="flex items-center gap-2" initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.5, delay: 0.6 }}>
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.5, delay: 0.7 }}>📏</motion.span>
            <motion.span className="font-bold" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.8 }}>{snakeLength}</motion.span>
          </motion.div>
          <motion.button
            onClick={handleLogout}
            className="px-3 py-1 bg-accent text-accent-foreground hover:bg-primary transition-colors border border-primary"
            title="Logout"
            initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.5, delay: 0.9 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            EXIT
          </motion.button>
        </motion.div>
      </motion.div>

      {/* Game Area */}
      <motion.div
        className="flex-1 flex items-center justify-center p-2 md:p-4 min-h-0 relative overflow-hidden"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        {(!gameStarted || isDead) && leaderboard && (
          <motion.div
            className="absolute top-4 left-4 bg-black bg-opacity-75 text-white p-4 rounded z-10"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <h3 className="text-lg font-bold mb-2">Leaderboard</h3>
            <p className="mb-2">Max Score: {leaderboard.maxScore}</p>
            <ol className="list-decimal list-inside">
              {leaderboard.top10.map((p, i) => (
                <li key={i} className="mb-1">{p.name}: {p.score}</li>
              ))}
            </ol>
          </motion.div>
        )}
        <motion.svg
          viewBox="0 0 25 25"
          className="w-full h-full max-w-full max-h-full"
          style={{ aspectRatio: "1" }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 1 }}
        >
          <defs>
            <radialGradient id="motionGradient" cx={50} cy={50} r={70} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3d2b5e" stopOpacity="0.4" />
              <stop offset="30%" stopColor="#2d1b4e" stopOpacity="0.6" />
              <stop offset="60%" stopColor="#1e1e2e" stopOpacity="0.8" />
              <stop offset="80%" stopColor="#3e1e1e" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#5e1e1e" stopOpacity="0.95" />
            </radialGradient>
            <pattern id="movingPattern" x="0" y="0" width="10" height="10" patternUnits="userSpaceOnUse">
              <circle cx="5" cy="5" r="4" fill="#2d1b4e" opacity="0.15" />
              <circle cx="5" cy="5" r="2" fill="#3d2b5e" opacity="0.25" />
            </pattern>
          </defs>
          <motion.g animate={{ x: -viewport.minX, y: -viewport.minY }} transition={{ type: "spring", stiffness: 100, damping: 25 }}>

            {/* Background */}
            <motion.rect x={0} y={0} width={mapWidth} height={mapHeight} fill="url(#motionGradient)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }} />
            <motion.rect x={0} y={0} width={mapWidth} height={mapHeight} fill="url(#movingPattern)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 0.2 }} />

            {/* Food */}
            {foods.map((food, idx) => (
              <motion.g key={`food-${idx}`} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.3, delay: idx * 0.01 }}>
                <motion.rect x={food.x} y={food.y} width="1" height="1" fill="#ffd43b" rx="0.2" />
                <motion.circle cx={food.x + 0.5} cy={food.y + 0.5} r="0.15" fill="#fff" opacity="0.6" />
              </motion.g>
            ))}

            {/* laidybugs */}
            {laidibugs.map((bug) => {
              const angle = bug.dir * 90
              return (
                <text
                  key={bug.id}
                  x={bug.x + 0.5}
                  y={bug.y + 0.5}
                  fontSize="1"
                  textAnchor="middle"
                  dominantBaseline="middle"
                  transform={`rotate(${angle}, ${bug.x + 0.5}, ${bug.y + 0.5})`}
                >
                  🐞
                </text>
              )
            })}

            {/* Player Snake */}
            {me?.snake &&
              (() => {
                const FADE_DURATION = 2000
                let opacity = 1

                if (me.status === "dead" && me.deathTime) {
                  const elapsed = currentTime - me.deathTime
                  opacity = Math.max(0, 1 - elapsed / FADE_DURATION)
                  if (opacity <= 0) return null
                }

                return (
                  <motion.g opacity={opacity}>
                    <motion.rect
                      x={me.snake.head.x}
                      y={me.snake.head.y}
                      width="1"
                      height="1"
                      fill={me.status === "dead" ? "#ff6b6b" : "#51cf66"}
                      rx="0.3"
                      animate={{ scale: eatAnimationKey ? [1, 1.3, 1] : [1, 1.02, 1] }}
                      transition={{
                        scale: eatAnimationKey
                          ? { duration: 0.5, ease: "easeIn" }
                          : { duration: 2, repeat: Infinity, ease: "easeInOut" }
                      }}
                    />
                    <motion.circle cx={me.snake.head.x + 0.3} cy={me.snake.head.y + 0.3} r="0.12" fill="#000" opacity="0.8" />
                    <motion.circle cx={me.snake.head.x + 0.7} cy={me.snake.head.y + 0.3} r="0.12" fill="#000" opacity="0.8" />
                    {me.snake.body.map((segment, idx) => (
                      <motion.rect
                        key={`me-body-${idx}`}
                        x={segment.x}
                        y={segment.y}
                        width="1"
                        height="1"
                        fill={me.status === "dead" ? "#ffa8a8" : "#8ce99a"}
                        rx="0.2"
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{
                          scale: eatAnimationKey ? [1, 1.3, 1] : 1,
                          opacity: 1
                        }}
                        transition={{
                          scale: eatAnimationKey ? { duration: 0.5, ease: "easeIn", delay: idx * 0.05 } : {},
                          opacity: { duration: 0.3, delay: idx * 0.05 }
                        }}
                      />
                    ))}
                    <motion.text
                      x={me.snake.head.x + 0.5}
                      y={me.snake.head.y - 0.2}
                      textAnchor="middle"
                      fontSize="0.75"
                      fill="#fff"
                      fontWeight="bold"
                      stroke="#000"
                      strokeWidth="0.03"
                    >
                      {me.name}
                    </motion.text>
                  </motion.g>
                )
              })()}

            {/* Other Players */}
            {otherPlayers.map((player, pIdx) => {
              const FADE_DURATION = 2000
              let opacity = 1

              if (player.status === "dead" && player.deathTime) {
                const elapsed = currentTime - player.deathTime
                opacity = Math.max(0, 1 - elapsed / FADE_DURATION)
                if (opacity <= 0) return null
              }

              return (
                <motion.g key={`player-${pIdx}`} opacity={opacity}>
                  {player.snake && (
                    <>
                      <motion.rect
                        x={player.snake.head.x}
                        y={player.snake.head.y}
                        width="1"
                        height="1"
                        fill={player.status === "dead" ? "#868e96" : "#fa5252"}
                        rx="0.3"
                        animate={{ scale: [1, 1.02, 1] }}
                        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                      />
                      <motion.circle
                        cx={player.snake.head.x + 0.3}
                        cy={player.snake.head.y + 0.3}
                        r="0.12"
                        fill="#000"
                        opacity="0.8"
                      />
                      <motion.circle
                        cx={player.snake.head.x + 0.7}
                        cy={player.snake.head.y + 0.3}
                        r="0.12"
                        fill="#000"
                        opacity="0.8"
                      />
                      {player.snake.body.map((segment, idx) => (
                        <motion.rect
                          key={`player-${pIdx}-body-${idx}`}
                          x={segment.x}
                          y={segment.y}
                          width="1"
                          height="1"
                          fill={player.status === "dead" ? "#adb5bd" : "#ff8787"}
                          rx="0.2"
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ duration: 0.3, delay: idx * 0.05 }}
                        />
                      ))}
                      <motion.text
                        x={player.snake.head.x + 0.5}
                        y={player.snake.head.y - 0.2}
                        textAnchor="middle"
                        fontSize="0.75"
                        fill="#fff"
                        fontWeight="bold"
                        stroke="#000"
                        strokeWidth="0.03"
                      >
                        {player.name}
                      </motion.text>
                    </>
                  )}
                </motion.g>
              )
            })}

            {/* Cut Body Parts */}
            {cutBodyParts.map((cutPart, cIdx) => {
              const FADE_DURATION = 3000
              const elapsed = currentTime - cutPart.cutTime
              const opacity = Math.max(0, 1 - elapsed / FADE_DURATION)
              if (opacity <= 0) return null

              return (
                <motion.g key={`cut-${cIdx}`} opacity={opacity}>
                  {cutPart.segments.map((segment, sIdx) => (
                    <motion.rect
                      key={`cut-${cIdx}-segment-${sIdx}`}
                      x={segment.x}
                      y={segment.y}
                      width="1"
                      height="1"
                      fill="#ff6b6b"
                      rx="0.2"
                      initial={{ scale: 1 }}
                      animate={{ scale: [1, 1.2, 0] }}
                      transition={{ duration: 3, ease: "easeOut" }}
                    />
                  ))}
                </motion.g>
              )
            })}
          </motion.g>
        </motion.svg>

        {/* Game Overlays */}
        {!gameStarted && !isDead && (
          <motion.div
            className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-75"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
          >
            <motion.div className="text-center" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5 }}>
              <motion.h2 className="text-3xl md:text-4xl font-bold mb-4" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.5, delay: 0.2 }}>🎮 READY TO PLAY?</motion.h2>
              <motion.p className="text-lg mb-6 text-accent" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.4 }}>{isMobile ? "SWIPE TO MOVE" : "USE ARROW KEYS"}</motion.p>
              <motion.button
                onClick={handleStartGame}
                className="px-6 py-3 bg-primary text-black font-bold text-lg border-2 border-accent hover:bg-accent hover:text-black transition-all"
                initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.5, delay: 0.6 }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                START GAME
              </motion.button>
       
            </motion.div>
          </motion.div>
        )}

        {isDead && (
          <motion.div
            className="absolute inset-0 flex items-center justify-center bg-black bg-opacity-75"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
          >
            <motion.div className="text-center" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.5 }}>
              <motion.h2 className="text-3xl md:text-4xl font-bold mb-4 text-accent" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.5, delay: 0.2 }}>💀 GAME OVER!</motion.h2>
              <motion.p className="text-lg mb-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.4 }}>Final Length: {snakeLength}</motion.p>
              <motion.button
                onClick={handleRestartGame}
                className="px-6 py-3 bg-primary text-black font-bold text-lg border-2 border-accent hover:bg-accent hover:text-black transition-all"
                initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.5, delay: 0.6 }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                PLAY AGAIN
              </motion.button>
            </motion.div>
          </motion.div>
        )}

        {gameStarted && me && (
          <motion.div
            className="absolute top-4 right-4 w-32 h-32 md:w-48 md:h-48 border-2 border-primary bg-black bg-opacity-50 p-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: .5 }}
        
            transition={{ duration: 0.5 }}
          >
            <motion.svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="xMidYMid slice">
              <defs>
                <radialGradient id="radarGradient">
                  <stop offset="0%" stopColor="#51cf66" stopOpacity="0.3" />
                  <stop offset="50%" stopColor="#51cf66" stopOpacity="0.1" />
                  <stop offset="100%" stopColor="#51cf66" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Background */}
              <motion.rect width="100" height="100" fill="#0a0a1e" opacity="0.5" rx="2" initial={{ opacity: 0 }} animate={{ opacity: 0.5 }} transition={{ duration: 0.5 }} />

              {/* Grid lines */}
              <motion.line x1="50" y1="0" x2="50" y2="100" stroke="#51cf66" strokeWidth="0.3" opacity="0.3" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.2 }} />
              <motion.line x1="0" y1="50" x2="100" y2="50" stroke="#51cf66" strokeWidth="0.3" opacity="0.3" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.3 }} />
              <motion.circle cx="50" cy="50" r="25" fill="none" stroke="#51cf66" strokeWidth="0.3" opacity="0.3" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.5, delay: 0.4 }} />
              <motion.circle cx="50" cy="50" r="40" fill="none" stroke="#51cf66" strokeWidth="0.3" opacity="0.2" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.5, delay: 0.5 }} />

              {/* Food dots - all food on map */}
              {allFoods.map((food, idx) => (
                <motion.g key={`minimap-food-${idx}`} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.3, delay: idx * 0.01 }}>
                  <motion.circle
                    cx={(food.x / mapWidth) * 100}
                    cy={(food.y / mapHeight) * 100}
                    r="2.5"
                    fill="#ffd43b"
                    opacity="1"
                    animate={{ opacity: [1, 0.5, 1] }}
                    transition={{ duration: 2, repeat: Infinity }}
                  />
                </motion.g>
              ))}

              {/* Other players */}
              {otherPlayers.map((player, idx) =>
                player.snake ? (
                  <motion.g key={`minimap-player-${idx}`}>
                    <motion.circle
                      cx={(player.snake.head.x / mapWidth) * 100}
                      cy={(player.snake.head.y / mapHeight) * 100}
                      r="2.5"
                      fill="#fa5252"
                      opacity="1"
                      initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.3 }}
                    />
                    {player.snake.body.map((segment, bidx) => (
                      <motion.circle
                        key={`minimap-player-${idx}-body-${bidx}`}
                        cx={(segment.x / mapWidth) * 100}
                        cy={(segment.y / mapHeight) * 100}
                        r="1.5"
                        fill="#fa5252"
                        opacity="0.7"
                      />
                    ))}
                  </motion.g>
                ) : null,
              )}

              {/* Player position (center) */}
              {me.snake && (
                <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>

                  {/* Player dot */}
                  <motion.circle
                    cx={(me.snake.head.x / mapWidth) * 100}
                    cy={(me.snake.head.y / mapHeight) * 100}
                    r={2.5}
                    fill="#00FF00"
                    animate={{
                      opacity: [0.6, 1, 0.6],
                    }}
                    transition={{
                      duration: 2,
                      repeat: Number.POSITIVE_INFINITY,
                      ease: "easeInOut",
                    }}
                  />
                  {me.snake.body.map((segment, idx) => (
                    <motion.circle
                      key={`minimap-me-body-${idx}`}
                      cx={(segment.x / mapWidth) * 100}
                      cy={(segment.y / mapHeight) * 100}
                      r="1.5"
                      fill="#00FF00"
                      opacity="0.7"
                    />
                  ))}
                  {/* Viewport rectangle showing player's visible area */}
                  <motion.rect
                    x={(viewport.minX / mapWidth) * 100}
                    y={(viewport.minY / mapHeight) * 100}
                    width={((viewport.maxX - viewport.minX) / mapWidth) * 100}
                    height={((viewport.maxY - viewport.minY) / mapHeight) * 100}
                    fill="none"
                    stroke="#00FF00"
                    strokeWidth="0.5"
                    strokeDasharray="2,2"
                    opacity="0.5"
                    initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, delay: 0.2 }}
                  />
                </motion.g>
              )}
            </motion.svg>
          </motion.div>
        )}
      </motion.div>

      {/* Notifications */}
      <motion.div
        className="fixed top-24 right-4 space-y-2 pointer-events-none"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
      >
        {notifications.map((notif, idx) => (
          <motion.div key={idx} className="bg-accent text-black px-4 py-2 border-2 border-primary font-bold" initial={{ x: 100, opacity: 0 }} animate={{ x: 0, opacity: [1, 0.5, 1] }} transition={{ duration: 0.5, opacity: { duration: 2, repeat: Infinity } }} exit={{ x: 100, opacity: 0 }}>
            {notif}
          </motion.div>
        ))}
      </motion.div>

      {/* Mobile Controls */}
      {isMobile && gameStarted && (
        <motion.div
          className="grid grid-cols-3 gap-2 p-2 bg-black border-t-2 border-primary flex-shrink-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
        >
          <motion.div />
          <motion.button
            onClick={() => handleDirectionPress("up")}
            className="px-4 py-2 bg-primary text-black font-bold border-2 border-accent hover:bg-accent"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
          >
            ↑
          </motion.button>
          <motion.div />
          <motion.button
            onClick={() => handleDirectionPress("left")}
            className="px-4 py-2 bg-primary text-black font-bold border-2 border-accent hover:bg-accent"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
          >
            ←
          </motion.button>
          <motion.button
            onClick={() => handleDirectionPress("down")}
            className="px-4 py-2 bg-primary text-black font-bold border-2 border-accent hover:bg-accent"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
          >
            ↓
          </motion.button>
          <motion.button
            onClick={() => handleDirectionPress("right")}
            className="px-4 py-2 bg-primary text-black font-bold border-2 border-accent hover:bg-accent"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
          >
            →
          </motion.button>
        </motion.div>
      )}
    </motion.div>
  )
}

export default GameBoard

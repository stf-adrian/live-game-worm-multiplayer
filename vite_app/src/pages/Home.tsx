"use client"

import { useState, useEffect } from "react"
import LoginForm from "@/components/login-form"
import GameBoard from "@/components/game-board"

export default function Home() {
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [playerCryptoId, setPlayerCryptoId] = useState<string>("")
  const [playerName, setPlayerName] = useState<string>("")
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768)
    }

    checkMobile()
    window.addEventListener("resize", checkMobile)

    return () => window.removeEventListener("resize", checkMobile)
  }, [])

  const handleLoginSuccess = (cryptoId: string, name: string) => {
    setPlayerCryptoId(cryptoId)
    setPlayerName(name)
    setIsAuthenticated(true)
  }

  const handleLogout = () => {
    setIsAuthenticated(false)
    setPlayerCryptoId("")
    setPlayerName("")
  }

  if (!isAuthenticated) {
    return (
      <main className="w-screen h-screen bg-black text-primary flex flex-col overflow-hidden">
        <LoginForm onLoginSuccess={handleLoginSuccess} />
      </main>
    )
  }

  return (
    <main className="w-screen h-screen bg-black overflow-hidden">
      <GameBoard cryptoId={playerCryptoId} playerName={playerName} onLogout={handleLogout} isMobile={isMobile} />
    </main>
  )
}

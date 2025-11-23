"use client"

import type React from "react"
import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { SERVER_URL } from "@/lib/config"

interface LoginFormProps {
  onLoginSuccess: (cryptoId: string, playerName: string) => void
}

export default function LoginForm({ onLoginSuccess }: LoginFormProps) {
  const [username, setUsername] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const response = await fetch(`${SERVER_URL}/authenticate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: username }),
      })

      if (!response.ok) {
        throw new Error("Authentication failed")
      }

      const data = await response.json()

      // Save to localStorage for reference
      localStorage.setItem("playerCryptoId", data.cryptoId)
      localStorage.setItem("playerName", data.name)

      onLoginSuccess(data.cryptoId, data.name)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to authenticate")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full h-full flex items-center justify-center p-4">
      <div className="w-full max-w-md border-4 border-primary bg-card p-8">
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-5xl font-bold mb-2 tracking-widest">▓▓▓ SNAKE ▓▓▓</h1>
          <p className="text-sm md:text-base text-muted-foreground">Enter your username to join</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Choose your username"
            className="border-2 border-primary bg-input text-foreground placeholder:text-muted-foreground"
            required
            disabled={loading}
            autoFocus
          />

          {error && <p className="text-destructive text-sm font-mono text-center">{error}</p>}

          <Button
            type="submit"
            className="w-full px-4 py-3 text-lg font-bold bg-primary text-primary-foreground hover:bg-accent hover:text-accent-foreground border-2 border-primary transition-all"
            disabled={loading}
          >
            {loading ? "JOINING..." : "ENTER GAME"}
          </Button>
        </form>

        <p className="text-xs text-muted-foreground text-center mt-6 font-mono">Classic Arcade Experience</p>
      </div>
    </div>
  )
}

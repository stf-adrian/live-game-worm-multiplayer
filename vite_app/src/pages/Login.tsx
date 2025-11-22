import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import './Login.css';

export const Login: React.FC = () => {
  const [username, setUsername] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log('Game entry attempt:', { username });
    // Add game entry logic here
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <h1 className="title">Grid Game</h1>
        <p className="subtitle">Enter your username to join the arena</p>
        <form onSubmit={handleSubmit} className="login-form">
          <Input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Choose your username"
            className="username-input"
            required
          />
          <Button type="submit" className="enter-button">
            Enter Game
          </Button>
        </form>
      </div>
    </div>
  );
};

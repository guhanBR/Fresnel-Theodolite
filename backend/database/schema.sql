-- MySQL Schema for FRESNEL THEODOLITE – Beacon Prism Simulation
CREATE DATABASE IF NOT EXISTS fresnel_theodolite
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE fresnel_theodolite;

CREATE TABLE IF NOT EXISTS players (
  player_id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS level_progress (
  progress_id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  level_id INT NOT NULL,
  completion_status ENUM('in_progress', 'completed') NOT NULL DEFAULT 'in_progress',
  best_score INT NOT NULL DEFAULT 0,
  completion_time INT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_player_level (player_id, level_id),
  CONSTRAINT fk_progress_player
    FOREIGN KEY (player_id) REFERENCES players(player_id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS game_scores (
  score_id INT AUTO_INCREMENT PRIMARY KEY,
  player_id INT NOT NULL,
  level_id INT NOT NULL,
  score INT NOT NULL,
  played_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_scores_level_score (level_id, score DESC),
  CONSTRAINT fk_scores_player
    FOREIGN KEY (player_id) REFERENCES players(player_id)
    ON DELETE CASCADE
);

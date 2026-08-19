import React, { useState, useCallback, useEffect, useRef } from "react";
import { Flag, Bomb, RotateCcw, Timer as TimerIcon, Radar } from "lucide-react";

const DIFFICULTIES = {
  facil: { rows: 8, cols: 8, mines: 10, label: "FÁCIL" },
  media: { rows: 10, cols: 10, mines: 18, label: "MEDIA" },
  dificil: { rows: 12, cols: 10, mines: 28, label: "DIFÍCIL" },
};

const NUMBER_COLORS = {
  1: "#4FD1FF",
  2: "#3CFF7A",
  3: "#FF6B6B",
  4: "#B98CFF",
  5: "#FFB000",
  6: "#4FE0D0",
  7: "#F5F5F5",
  8: "#8A8F87",
};

function makeEmptyBoard(rows, cols) {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      adjacent: 0,
    }))
  );
}

function placeMines(board, rows, cols, mines, safeR, safeC) {
  const next = board.map((row) => row.map((cell) => ({ ...cell })));
  let placed = 0;
  const forbidden = new Set();
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      forbidden.add(`${safeR + dr},${safeC + dc}`);
    }
  }
  while (placed < mines) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    if (forbidden.has(`${r},${c}`) || next[r][c].mine) continue;
    next[r][c].mine = true;
    placed++;
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (next[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && next[nr][nc].mine) count++;
        }
      }
      next[r][c].adjacent = count;
    }
  }
  return next;
}

function floodReveal(board, rows, cols, r, c) {
  const next = board.map((row) => row.map((cell) => ({ ...cell })));
  const stack = [[r, c]];
  while (stack.length) {
    const [cr, cc] = stack.pop();
    const cell = next[cr][cc];
    if (cell.revealed || cell.flagged) continue;
    cell.revealed = true;
    if (cell.adjacent === 0 && !cell.mine) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = cr + dr, nc = cc + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !(dr === 0 && dc === 0)) {
            if (!next[nr][nc].revealed) stack.push([nr, nc]);
          }
        }
      }
    }
  }
  return next;
}

export default function Minesweeper() {
  const [screen, setScreen] = useState("menu"); // menu | game
  const [difficulty, setDifficulty] = useState("facil");
  const cfg = DIFFICULTIES[difficulty];
  const [board, setBoard] = useState(() => makeEmptyBoard(cfg.rows, cfg.cols));
  const [started, setStarted] = useState(false);
  const [status, setStatus] = useState("playing"); // playing | won | lost
  const [flagMode, setFlagMode] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [sweepKey, setSweepKey] = useState(0);
  const timerRef = useRef(null);
  const longPressRef = useRef(null);

  const resetGame = useCallback((diffKey = difficulty) => {
    const c = DIFFICULTIES[diffKey];
    setBoard(makeEmptyBoard(c.rows, c.cols));
    setStarted(false);
    setStatus("playing");
    setElapsed(0);
    setSweepKey((k) => k + 1);
    clearInterval(timerRef.current);
  }, [difficulty]);

  useEffect(() => {
    resetGame(difficulty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficulty]);

  useEffect(() => {
    if (started && status === "playing") {
      timerRef.current = setInterval(() => setElapsed((e) => Math.min(e + 1, 999)), 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [started, status]);

  const flagsUsed = board.flat().filter((c) => c.flagged).length;
  const minesRemaining = cfg.mines - flagsUsed;

  const checkWin = (b) => {
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const cell = b[r][c];
        if (!cell.mine && !cell.revealed) return false;
      }
    }
    return true;
  };

  const revealAllMines = (b, hitR, hitC) =>
    b.map((row, r) =>
      row.map((cell, c) => {
        if (cell.mine) return { ...cell, revealed: true };
        if (r === hitR && c === hitC) return { ...cell, revealed: true };
        return cell;
      })
    );

  const handleReveal = (r, c) => {
    if (status !== "playing") return;
    const cell = board[r][c];
    if (cell.revealed || cell.flagged) return;

    let working = board;
    if (!started) {
      working = placeMines(board, cfg.rows, cfg.cols, cfg.mines, r, c);
      setStarted(true);
    }

    if (working[r][c].mine) {
      const finalBoard = revealAllMines(working, r, c);
      setBoard(finalBoard);
      setStatus("lost");
      clearInterval(timerRef.current);
      return;
    }

    const revealedBoard = floodReveal(working, cfg.rows, cfg.cols, r, c);
    setBoard(revealedBoard);
    if (checkWin(revealedBoard)) {
      setStatus("won");
      clearInterval(timerRef.current);
    }
  };

  const handleFlag = (r, c) => {
    if (status !== "playing") return;
    const cell = board[r][c];
    if (cell.revealed) return;
    const next = board.map((row) => row.map((cc) => ({ ...cc })));
    next[r][c].flagged = !next[r][c].flagged;
    setBoard(next);
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate(next[r][c].flagged ? 80 : 50);
    }
  };

  const handleChord = (r, c) => {
    if (status !== "playing") return;
    const cell = board[r][c];
    if (!cell.revealed || cell.adjacent === 0) return;

    const neighbors = [];
    let flaggedCount = 0;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < cfg.rows && nc >= 0 && nc < cfg.cols) {
          neighbors.push([nr, nc]);
          if (board[nr][nc].flagged) flaggedCount++;
        }
      }
    }
    if (flaggedCount !== cell.adjacent) return;

    let working = board.map((row) => row.map((cc) => ({ ...cc })));
    let hitMine = null;
    for (const [nr, nc] of neighbors) {
      const n = working[nr][nc];
      if (n.revealed || n.flagged) continue;
      if (n.mine) hitMine = [nr, nc];
    }

    if (hitMine) {
      const finalBoard = revealAllMines(working, hitMine[0], hitMine[1]);
      setBoard(finalBoard);
      setStatus("lost");
      clearInterval(timerRef.current);
      if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate([120, 50, 120, 50, 150]);
      return;
    }

    for (const [nr, nc] of neighbors) {
      if (!working[nr][nc].revealed && !working[nr][nc].flagged) {
        working = floodReveal(working, cfg.rows, cfg.cols, nr, nc);
      }
    }
    setBoard(working);
    if (checkWin(working)) {
      setStatus("won");
      clearInterval(timerRef.current);
    }
  };

  const handleCellClick = (r, c) => {
    const cell = board[r][c];
    if (cell.revealed) {
      handleChord(r, c);
      return;
    }
    if (flagMode) handleFlag(r, c);
    else handleReveal(r, c);
  };

  const handleContextMenu = (e, r, c) => {
    e.preventDefault();
    handleFlag(r, c);
  };

  const handleTouchStart = (r, c) => {
    longPressRef.current = { fired: false };
    const ref = longPressRef.current;
    const timeout = setTimeout(() => {
      ref.fired = true;
      handleFlag(r, c);
    }, 420);
    ref.timeout = timeout;
  };

  const handleTouchEnd = (r, c) => {
    const ref = longPressRef.current;
    if (ref) {
      clearTimeout(ref.timeout);
      if (!ref.fired) handleCellClick(r, c);
    }
  };

  const statusIcon = status === "won" ? "◎" : status === "lost" ? "✕" : "●";
  const statusColor = status === "won" ? "#3CFF7A" : status === "lost" ? "#FF6B6B" : "#FFB000";

  const cellSize = cfg.cols >= 12 ? 30 : 34;

  const sharedStyle = {
    minHeight: "100%",
    background: "radial-gradient(circle at 50% 0%, #10160F 0%, #06080A 70%)",
    fontFamily: "'JetBrains Mono', 'SF Mono', 'Consolas', monospace",
    color: "#D8E5D3",
    padding: "20px 14px 32px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
  };

  const sharedStyles = (
    <style>{`
      @keyframes sweepline {
        0% { transform: translateX(-100%); opacity: 0; }
        10% { opacity: 1; }
        90% { opacity: 1; }
        100% { transform: translateX(100%); opacity: 0; }
      }
      @keyframes popIn {
        0% { transform: scale(0.6); opacity: 0; }
        100% { transform: scale(1); opacity: 1; }
      }
      @keyframes pulseWarn {
        0%, 100% { box-shadow: 0 0 0 rgba(255,107,107,0); }
        50% { box-shadow: 0 0 14px rgba(255,107,107,0.55); }
      }
      @keyframes titleFlicker {
        0%, 100% { opacity: 1; }
        92% { opacity: 1; }
        93% { opacity: 0.4; }
        94% { opacity: 1; }
        96% { opacity: 0.6; }
        97% { opacity: 1; }
      }
      @keyframes blinkCursor {
        0%, 49% { opacity: 1; }
        50%, 100% { opacity: 0; }
      }
      .ms-cell {
        transition: background-color 120ms ease, transform 80ms ease;
      }
      .ms-cell:active {
        transform: scale(0.94);
      }
      .ms-revealed {
        animation: popIn 140ms ease;
      }
      .ms-title {
        animation: titleFlicker 5s ease-in-out infinite;
      }
      .ms-cursor {
        animation: blinkCursor 1s step-end infinite;
      }
      @media (prefers-reduced-motion: reduce) {
        .ms-revealed, .sweep-line, .ms-title, .ms-cursor { animation: none !important; }
      }
    `}</style>
  );

  if (screen === "menu") {
    return (
      <div style={{ ...sharedStyle, justifyContent: "center", minHeight: "100vh" }}>
        {sharedStyles}

        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <Radar size={16} color="#3CFF7A" strokeWidth={2} />
          <span style={{ fontSize: 11, letterSpacing: "0.32em", color: "#5C6B57", fontWeight: 600 }}>
            SISTEMA DE DESACTIVACIÓN v1.0
          </span>
        </div>

        <h1
          className="ms-title"
          style={{
            fontSize: 42,
            fontWeight: 800,
            letterSpacing: "0.04em",
            margin: "6px 0 2px",
            color: "#3CFF7A",
            textShadow: "0 0 18px rgba(60,255,122,0.45), 0 0 2px rgba(60,255,122,0.8)",
            textAlign: "center",
          }}
        >
          MINESWEEPER
          <span className="ms-cursor" style={{ color: "#3CFF7A" }}>▌</span>
        </h1>
        <p style={{ fontSize: 12, letterSpacing: "0.1em", color: "#6B7A65", marginBottom: 34 }}>
          localiza. marca. desactiva.
        </p>

        <div
          style={{
            width: "100%",
            maxWidth: 340,
            background: "#0D130D",
            border: "1px solid #223022",
            borderRadius: 12,
            padding: 20,
            boxShadow: "inset 0 0 24px rgba(0,0,0,0.5)",
          }}
        >
          <div style={{ fontSize: 10.5, letterSpacing: "0.18em", color: "#5C6B57", marginBottom: 12, fontWeight: 700 }}>
            NIVEL DE RIESGO
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
            {Object.entries(DIFFICULTIES).map(([key, d]) => (
              <button
                key={key}
                onClick={() => setDifficulty(key)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: difficulty === key ? "#3CFF7A" : "transparent",
                  color: difficulty === key ? "#06140A" : "#8A9A83",
                  border: `1px solid ${difficulty === key ? "#3CFF7A" : "#2A362A"}`,
                  borderRadius: 8,
                  padding: "10px 14px",
                  fontSize: 12.5,
                  letterSpacing: "0.06em",
                  fontFamily: "inherit",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <span>{d.label}</span>
                <span style={{ fontSize: 11, fontWeight: 600, opacity: 0.85 }}>
                  {d.rows}×{d.cols} · {d.mines} minas
                </span>
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              resetGame(difficulty);
              setScreen("game");
            }}
            style={{
              width: "100%",
              background: "#FFB000",
              color: "#1A1200",
              border: "none",
              borderRadius: 8,
              padding: "13px 0",
              fontSize: 13.5,
              letterSpacing: "0.1em",
              fontFamily: "inherit",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            INICIAR MISIÓN
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={sharedStyle}>
      {sharedStyles}

      {/* Header / HUD */}
      <div style={{ width: "100%", maxWidth: 420, marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 4 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <Radar size={18} color="#3CFF7A" strokeWidth={2} />
            <span style={{ fontSize: 12, letterSpacing: "0.28em", color: "#6B7A65", fontWeight: 600 }}>
              PROTOCOLO DE DESACTIVACIÓN
            </span>
          </div>
          <button
            onClick={() => setScreen("menu")}
            style={{
              background: "transparent",
              border: "1px solid #2A362A",
              color: "#8A9A83",
              borderRadius: 6,
              padding: "4px 10px",
              fontSize: 10.5,
              letterSpacing: "0.08em",
              fontFamily: "inherit",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            MENÚ
          </button>
        </div>
        <div style={{ position: "relative", overflow: "hidden", height: 2, background: "#1A241A", borderRadius: 2 }}>
          <div
            key={sweepKey}
            className="sweep-line"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "40%",
              height: "100%",
              background: "linear-gradient(90deg, transparent, #3CFF7A, transparent)",
              animation: "sweepline 1.8s ease-out",
            }}
          />
        </div>
      </div>

      {/* Console panel: counters + reset */}
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "#0D130D",
          border: "1px solid #223022",
          borderRadius: 10,
          padding: "10px 14px",
          marginBottom: 14,
          ...(status === "lost" ? { animation: "pulseWarn 1.2s ease-in-out 2" } : {}),
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <Bomb size={16} color="#FF8A8A" />
          <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 18, fontWeight: 700, color: "#FF8A8A" }}>
            {String(Math.max(minesRemaining, 0)).padStart(2, "0")}
          </span>
        </div>

        <button
          onClick={() => resetGame(difficulty)}
          aria-label="Reiniciar"
          style={{
            width: 40,
            height: 40,
            borderRadius: 8,
            background: "#161F16",
            border: `1px solid ${statusColor}55`,
            color: statusColor,
            fontSize: 18,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          {status === "playing" ? statusIcon : status === "won" ? "★" : <RotateCcw size={17} />}
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <TimerIcon size={16} color="#4FD1FF" />
          <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 18, fontWeight: 700, color: "#4FD1FF" }}>
            {String(elapsed).padStart(3, "0")}
          </span>
        </div>
      </div>

      {/* Status banner */}
      <div style={{ height: 22, marginBottom: 8, fontSize: 12, letterSpacing: "0.12em", fontWeight: 700 }}>
        {status === "won" && <span style={{ color: "#3CFF7A" }}>CAMPO ASEGURADO — SIN DETONACIONES</span>}
        {status === "lost" && <span style={{ color: "#FF6B6B" }}>DETONACIÓN — MISIÓN FALLIDA</span>}
        {status === "playing" && (
          <span style={{ color: "#6B7A65" }}>
            {flagMode ? "MODO: MARCAR BANDERA" : "MODO: DESACTIVAR CASILLA"}
          </span>
        )}
      </div>

      {/* Board */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${cfg.cols}, ${cellSize}px)`,
          gap: 3,
          background: "#0D130D",
          padding: 8,
          borderRadius: 10,
          border: "1px solid #223022",
          boxShadow: "inset 0 0 24px rgba(0,0,0,0.5)",
        }}
      >
        {board.map((row, r) =>
          row.map((cell, c) => {
            let bg = "#182418";
            let content = null;
            let color = "#D8E5D3";

            if (cell.revealed) {
              bg = cell.mine ? "#3A1414" : "#0F1A0F";
              if (cell.mine) {
                content = <Bomb size={cellSize * 0.5} color="#FF6B6B" strokeWidth={2.2} />;
              } else if (cell.adjacent > 0) {
                content = cell.adjacent;
                color = NUMBER_COLORS[cell.adjacent];
              }
            } else if (cell.flagged) {
              content = <Flag size={cellSize * 0.46} color="#FFB000" strokeWidth={2.4} fill="#FFB000" />;
            }

            return (
              <button
                key={`${r}-${c}`}
                className={`ms-cell ${cell.revealed ? "ms-revealed" : ""}`}
                onClick={() => handleCellClick(r, c)}
                onContextMenu={(e) => handleContextMenu(e, r, c)}
                onTouchStart={() => handleTouchStart(r, c)}
                onTouchEnd={(e) => {
                  e.preventDefault();
                  handleTouchEnd(r, c);
                }}
                disabled={status !== "playing" && !cell.revealed && !cell.mine}
                style={{
                  width: cellSize,
                  height: cellSize,
                  background: bg,
                  border: cell.revealed ? "1px solid #1D2A1D" : "1px solid #2A3A2A",
                  borderRadius: 5,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: cellSize * 0.46,
                  fontWeight: 800,
                  fontFamily: "inherit",
                  color,
                  cursor: status === "playing" ? "pointer" : "default",
                  padding: 0,
                }}
              >
                {content}
              </button>
            );
          })
        )}
      </div>

      {/* Mode toggle for touch devices */}
      <button
        onClick={() => setFlagMode((f) => !f)}
        style={{
          marginTop: 18,
          display: "flex",
          alignItems: "center",
          gap: 8,
          background: flagMode ? "#FFB000" : "transparent",
          color: flagMode ? "#1A1200" : "#8A9A83",
          border: `1px solid ${flagMode ? "#FFB000" : "#2A362A"}`,
          borderRadius: 8,
          padding: "9px 16px",
          fontSize: 12,
          letterSpacing: "0.08em",
          fontWeight: 700,
          fontFamily: "inherit",
          cursor: "pointer",
        }}
      >
        <Flag size={14} />
        {flagMode ? "TOCA PARA DESACTIVAR" : "TOCA PARA MARCAR"}
      </button>
      <span style={{ marginTop: 8, fontSize: 10.5, color: "#4A5A46", letterSpacing: "0.04em" }}>
        mantén pulsado una casilla para alternar bandera
      </span>
    </div>
  );
}

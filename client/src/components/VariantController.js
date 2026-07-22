// File: client/src/components/VariantController.js
// Composition root and state manager for the UNO X CHESS game mode.

import React, { useState, useEffect, useRef, useCallback } from 'react';
import GameScreen from './GameScreen';
import CardHand from './CardHand';
import ActiveEffectsDisplay from './ActiveEffectsDisplay';
import { registerAllEffects } from '../variant/cardEffects';
import { generateDeck, drawCard } from '../variant/deck';
import { createTurnState, applyCardOnPlay, getEffect } from '../variant/effectEngine';
import { saveSnapshot, loadSnapshot, clearSnapshot, buildSnapshot } from '../variant/persistence';
import { INITIAL_GAME_STATE } from '../utils/chessLogic';

const VariantController = ({ config, onBack }) => {
  // ---------------------------------------------------------------------------
  // Card & Game Variant State
  // ---------------------------------------------------------------------------
  const [deck, setDeck] = useState([]);
  const [discard, setDiscard] = useState([]);
  const [whiteHand, setWhiteHand] = useState([]);
  const [blackHand, setBlackHand] = useState([]);
  const [activeEffects, setActiveEffects] = useState([]); // List of active rule cards
  const [currentPlayer, setCurrentPlayer] = useState('white');
  const [turnState, setTurnState] = useState(null);
  const [skips, setSkips] = useState({ white: 0, black: 0 });

  // Control alignment & flipping (Reverse card swaps human/AI colors)
  const [humanColor, setHumanColor] = useState('white');
  const [aiColor, setAiColor] = useState('black');
  const [boardFlipped, setBoardFlipped] = useState(false);
  const [pendingImmediateMoves, setPendingImmediateMoves] = useState(null);

  // Card catalog is fetched from the server (single source of truth). While it
  // loads we show a spinner; if it fails we surface an error rather than deal an
  // empty deck silently.
  const [catalogState, setCatalogState] = useState({ status: 'loading', cards: [] });

  // Ref system to avoid stale closures in GameScreen's asynchronous callbacks
  const deckRef = useRef([]);
  const whiteHandRef = useRef([]);
  const blackHandRef = useRef([]);
  const currentPlayerRef = useRef('white');
  const turnStateRef = useRef(null);
  const skipsRef = useRef({ white: 0, black: 0 });
  const humanColorRef = useRef('white');
  const aiColorRef = useRef('black');
  const lastGameStateRef = useRef(INITIAL_GAME_STATE);
  // Reverse: control swap is armed on play, applied at the turn boundary (Fix #3).
  const pendingSwapControlRef = useRef(false);

  // Persistence (M8): the latest chess state reported up by GameScreen, the catalog
  // (so the snapshot effect can read it without a dep), and the chess state to
  // restore into GameScreen when resuming a saved game.
  const chessStateRef = useRef({ gameState: INITIAL_GAME_STATE, moveHistory: [] });
  const catalogRef = useRef([]);
  const [restored, setRestored] = useState(null); // { gameState, moveHistory } | null
  const gameOverRef = useRef(false);
  // Bumped whenever GameScreen reports a chess-state change, so the snapshot effect
  // (which reads chess state from a ref) re-runs on every board move too.
  const [chessTick, setChessTick] = useState(0);

  useEffect(() => { deckRef.current = deck; }, [deck]);
  useEffect(() => { whiteHandRef.current = whiteHand; }, [whiteHand]);
  useEffect(() => { blackHandRef.current = blackHand; }, [blackHand]);
  useEffect(() => { currentPlayerRef.current = currentPlayer; }, [currentPlayer]);
  useEffect(() => { turnStateRef.current = turnState; }, [turnState]);
  useEffect(() => { skipsRef.current = skips; }, [skips]);
  useEffect(() => { humanColorRef.current = humanColor; }, [humanColor]);
  useEffect(() => { aiColorRef.current = aiColor; }, [aiColor]);

  // ---------------------------------------------------------------------------
  // Initialization — fetch the card catalog from the server, then build the deck.
  // ---------------------------------------------------------------------------
  useEffect(() => {
    // Register effect handlers up front (idempotent).
    registerAllEffects();

    let cancelled = false;

    const setup = async () => {
      // 1. Try to resume a saved in-progress game (local/AI only). A snapshot for a
      //    different opponent type or an invalid/corrupt one is ignored (returns null).
      const snap = loadSnapshot(config);
      if (snap && !cancelled) {
        setDeck(snap.deck);
        setDiscard(snap.discard || []);
        setWhiteHand(snap.whiteHand);
        setBlackHand(snap.blackHand);
        setCurrentPlayer(snap.currentPlayer);
        setTurnState(snap.turnState || createTurnState(snap.currentPlayer));
        setSkips(snap.skips || { white: 0, black: 0 });
        setHumanColor(snap.humanColor || 'white');
        setAiColor(snap.aiColor || 'black');
        setBoardFlipped(!!snap.boardFlipped);
        setRestored({ gameState: snap.gameState, moveHistory: snap.moveHistory || [] });
        catalogRef.current = snap.catalog;
        setCatalogState({ status: 'ready', cards: snap.catalog });
        return;
      }

      // 2. No resumable game — fetch the catalog and deal a fresh deck.
      let catalog = [];
      try {
        const res = await fetch('/api/games/cards');
        if (!res.ok) throw new Error(`catalog fetch failed: ${res.status}`);
        catalog = await res.json();
      } catch (err) {
        if (!cancelled) setCatalogState({ status: 'error', cards: [] });
        console.error('UNO X CHESS: failed to load card catalog:', err.message);
        return;
      }
      if (cancelled) return;

      if (!Array.isArray(catalog) || catalog.length === 0) {
        setCatalogState({ status: 'error', cards: [] });
        return;
      }

      // Deterministic deck from a random per-game seed (kept for replay/debug).
      const seed = Math.floor(Math.random() * 1000000);
      let currentDeck = generateDeck(seed, catalog);

      // Deal starting hands of 3 cards to White and Black.
      let wHand = [];
      let bHand = [];
      for (let i = 0; i < 3; i++) {
        const wDraw = drawCard(currentDeck, wHand, 5);
        currentDeck = wDraw.deck;
        wHand = wDraw.hand;

        const bDraw = drawCard(currentDeck, bHand, 5);
        currentDeck = bDraw.deck;
        bHand = bDraw.hand;
      }

      catalogRef.current = catalog;
      setDeck(currentDeck);
      setWhiteHand(wHand);
      setBlackHand(bHand);
      setCurrentPlayer('white');
      setTurnState(createTurnState('white'));
      setCatalogState({ status: 'ready', cards: catalog });
    };

    setup();
    return () => { cancelled = true; };
  }, []);

  // ---------------------------------------------------------------------------
  // Persistence: stable callback GameScreen uses to report chess state, plus a
  // snapshot effect that saves the combined state on every relevant change.
  // ---------------------------------------------------------------------------
  const handleChessStateChange = useCallback(({ gameState, moveHistory }) => {
    chessStateRef.current = { gameState, moveHistory };
    lastGameStateRef.current = gameState;
    setChessTick(t => t + 1); // trigger the snapshot effect for board-only changes
  }, []);

  // Game over: a finished game is not resumable, so drop the snapshot.
  const handleGameOver = useCallback(() => {
    gameOverRef.current = true;
    clearSnapshot();
  }, []);

  // Back to menu: clear the in-progress snapshot so it doesn't silently resume next
  // time the player opens UNO X CHESS. (If we later want "resume from menu", this is
  // where that decision would change.)
  const handleBack = useCallback(() => {
    clearSnapshot();
    if (onBack) onBack();
  }, [onBack]);

  // Save a snapshot whenever variant OR chess state changes (once ready, not over).
  // Reads chess state from the ref so it always captures the latest board.
  useEffect(() => {
    if (catalogState.status !== 'ready' || gameOverRef.current) return;
    const snapshot = buildSnapshot({
      config,
      gameState: chessStateRef.current.gameState,
      moveHistory: chessStateRef.current.moveHistory,
      deck,
      discard,
      whiteHand,
      blackHand,
      currentPlayer,
      turnState,
      skips,
      humanColor,
      aiColor,
      boardFlipped,
      catalog: catalogRef.current,
    });
    saveSnapshot(snapshot);
  }, [config, deck, discard, whiteHand, blackHand, currentPlayer, turnState,
      skips, humanColor, aiColor, boardFlipped, catalogState.status, chessTick]);

  // ---------------------------------------------------------------------------
  // Card Play Handling
  // ---------------------------------------------------------------------------
  const handlePlayCard = (card) => {
    if (!turnState || turnState.cardPlayed) return;

    const opponentColor = currentPlayer === 'white' ? 'black' : 'white';
    const ctx = {
      gameState: lastGameStateRef.current,
      playerColor: currentPlayer,
      opponentColor,
    };

    const { directive, turnState: nextTurnState } = applyCardOnPlay(card, ctx, turnState);

    // 1. Remove card from player's hand
    if (currentPlayer === 'white') {
      setWhiteHand(prev => prev.filter(c => c.instance_id !== card.instance_id));
    } else {
      setBlackHand(prev => prev.filter(c => c.instance_id !== card.instance_id));
    }

    // 2. Place in discard pile
    setDiscard(prev => [...prev, card]);

    // 3. Handle specific play directives
    if (directive.swapControl) {
      // Reverse: control swaps sides. We DEFER the actual humanColor/aiColor swap
      // to the turn boundary (applied in afterMove when the turn ends) rather than
      // applying it mid-turn. Applying it immediately would make aiColor equal the
      // color the human is currently moving as, locking the human out and letting
      // the AI effect fire on the human's own turn (Fix #3). The board flip is
      // purely visual, so it's safe to toggle now.
      pendingSwapControlRef.current = true;
      setBoardFlipped(prev => !prev);
    }

    if (directive.tradeHands) {
      // Swap hands between players. Read both current hands from refs and set each
      // explicitly — no nested setState / stale-ref (Fix #4). Note: the card just
      // played was already removed from the current player's hand above, so the
      // opponent receives the post-play hand, which is the intended behaviour.
      const currentWhite = whiteHandRef.current;
      const currentBlack = blackHandRef.current;
      setWhiteHand(currentBlack);
      setBlackHand(currentWhite);
    }

    if (directive.skipOpponentTurns > 0) {
      setSkips(prev => ({
        ...prev,
        [opponentColor]: prev[opponentColor] + directive.skipOpponentTurns,
      }));
    }

    if (directive.immediateMoves && directive.immediateMoves.length > 0) {
      setPendingImmediateMoves(directive.immediateMoves);
    }
    setTurnState(nextTurnState);

    // Save active effects list to state for display
    setActiveEffects(prev => [...prev, { name: card.name, kind: card.effect_json.kind }]);
  };

  // ---------------------------------------------------------------------------
  // Move Middleware Hooks (passed to GameScreen)
  // ---------------------------------------------------------------------------
  const moveMiddleware = {
    /**
     * Veto moves before they are executed.
     */
    beforeMove(gameState, from, to) {
      const currentTurnState = turnStateRef.current;
      if (!currentTurnState) return { allow: true };

      // Ensure "noSamePieceTwice" is verified
      const bonusEffect = getEffect('bonus_moves');
      const veto = bonusEffect.beforeMove({
        turnState: currentTurnState,
        from: [from.row, from.col],
        lastMovedPieceKey: currentTurnState.lastMovedPieceKey,
      });

      if (veto && !veto.allow) {
        return veto;
      }
      return { allow: true };
    },

    /**
     * Handle turn transitions and draw cards.
     */
    afterMove(newState, from, to) {
      // Record the latest board state
      lastGameStateRef.current = newState;

      const currentTurnState = { ...turnStateRef.current };
      currentTurnState.movesMade += 1;
      currentTurnState.lastMovedPieceKey = `${to.row},${to.col}`;

      const activeColor = currentPlayerRef.current;
      const opponentColor = activeColor === 'white' ? 'black' : 'white';

      // Has this turn's move count been completed?
      if (currentTurnState.movesMade >= currentTurnState.movesAllowed) {
        // Yes, turn ends! Start the transition.
        let nextDeck = deckRef.current;
        let nextWhiteHand = whiteHandRef.current;
        let nextBlackHand = blackHandRef.current;

        // 1. Current player draws a card at the end of their turn (if they have hand space)
        if (activeColor === 'white') {
          const draw = drawCard(nextDeck, nextWhiteHand, 5);
          nextDeck = draw.deck;
          nextWhiteHand = draw.hand;
        } else {
          const draw = drawCard(nextDeck, nextBlackHand, 5);
          nextDeck = draw.deck;
          nextBlackHand = draw.hand;
        }

        // Clean up visual active effects
        setActiveEffects([]);

        // 2. Check if opponent is skipped
        const currentSkips = { ...skipsRef.current };
        if (currentSkips[opponentColor] > 0) {
          // Decrement the skip count
          currentSkips[opponentColor] -= 1;

          // Start a new turn for the CURRENT player immediately
          const newTS = createTurnState(activeColor);

          // Draw an additional card for the current player for their new turn
          if (activeColor === 'white') {
            const draw = drawCard(nextDeck, nextWhiteHand, 5);
            nextDeck = draw.deck;
            nextWhiteHand = draw.hand;
          } else {
            const draw = drawCard(nextDeck, nextBlackHand, 5);
            nextDeck = draw.deck;
            nextBlackHand = draw.hand;
          }

          // Commit states
          setDeck(nextDeck);
          setWhiteHand(nextWhiteHand);
          setBlackHand(nextBlackHand);
          setSkips(currentSkips);
          setTurnState(newTS);

          // Return false so GameScreen does NOT flip its internal chess turn
          return { turnEnded: false };
        } else {
          // Normal flip to the opponent
          const newTS = createTurnState(opponentColor);

          setDeck(nextDeck);
          setWhiteHand(nextWhiteHand);
          setBlackHand(nextBlackHand);
          setTurnState(newTS);
          setCurrentPlayer(opponentColor);

          // Apply a deferred Reverse control swap now that control passes to the
          // other side (Fix #3). Doing it here keeps aiColor/humanColor consistent
          // with gameState.turn throughout the turn that played the card.
          if (pendingSwapControlRef.current) {
            pendingSwapControlRef.current = false;
            setHumanColor(prev => (prev === 'white' ? 'black' : 'white'));
            setAiColor(prev => (prev === 'white' ? 'black' : 'white'));
          }

          return { turnEnded: true };
        }
      } else {
        // More moves allowed this turn (e.g. bonus moves)
        setTurnState(currentTurnState);
        return { turnEnded: false };
      }
    },

    transformLegalMoves(gameState, fromSquare, engineMoves) {
      const currentTurnState = turnStateRef.current;
      if (!currentTurnState || !currentTurnState.rules) return engineMoves;

      let moves = [...engineMoves];
      const rules = currentTurnState.rules;

      if (rules.movementOverride === 'knight') {
        const overrideEffect = getEffect('movement_override');
        if (typeof overrideEffect.transformLegalMoves === 'function') {
          moves = overrideEffect.transformLegalMoves({
            gameState,
            from: fromSquare,
            engineMoves: moves,
            rules,
          });
        }
      }

      if (rules.movementLimit) {
        const limitEffect = getEffect('movement_limit');
        if (typeof limitEffect.transformLegalMoves === 'function') {
          moves = limitEffect.transformLegalMoves({
            gameState,
            from: fromSquare,
            engineMoves: moves,
            rules,
          });
        }
      }

      return moves;
    },
  };

  // Translate config to base GameScreen config
  const baseConfig = {
    ...config,
    mode: config.opponent === 'ai' ? 'ai' : 'local',
  };

  // In Local vs Friend, show the active player's hand.
  // In VS AI, only show the human player's hand (which is humanColor).
  const isVsAI = config.opponent === 'ai';
  const showHandColor = isVsAI ? humanColor : currentPlayer;
  const isHandInteractive = isVsAI ? currentPlayer === humanColor : true;
  const currentHand = showHandColor === 'white' ? whiteHand : blackHand;

  // Gate the game on the catalog: spinner while loading, a clear message on error
  // (so we never silently deal an empty deck).
  if (catalogState.status === 'loading') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-white">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-fuchsia-500 border-t-transparent" />
        <p className="text-slate-300">🃏 Shuffling the UNO X CHESS deck…</p>
      </div>
    );
  }
  if (catalogState.status === 'error') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4 text-center">
        <p className="text-white text-lg font-semibold">Couldn’t load the card deck</p>
        <p className="text-slate-400 text-sm max-w-md">
          The card catalog is unavailable, so UNO X CHESS can’t start. Classic chess
          still works from the menu.
        </p>
        <button
          onClick={handleBack}
          className="px-4 py-2 bg-slate-600 text-white rounded-lg hover:bg-slate-700 transition"
        >
          Back to Menu
        </button>
      </div>
    );
  }

  return (
    <div className="variant-controller min-h-screen flex flex-col items-center justify-between pb-8">
      {/* Active card rules tracking bar */}
      <ActiveEffectsDisplay activeEffects={activeEffects} turnState={turnState} />

      {/* Main Chessboard Screen with Dynamic Props */}
      <div className="flex-1 w-full flex items-center justify-center">
        <GameScreen
          config={baseConfig}
          onBack={handleBack}
          moveMiddleware={moveMiddleware}
          flipped={boardFlipped}
          aiColor={aiColor}
          pendingMoves={pendingImmediateMoves}
          onMovesApplied={() => setPendingImmediateMoves(null)}
          initialGameState={restored ? restored.gameState : null}
          initialMoveHistory={restored ? restored.moveHistory : null}
          onStateChange={handleChessStateChange}
          onGameOver={handleGameOver}
        />
      </div>

      {/* UI card hand overlay */}
      <CardHand
        hand={currentHand}
        activeEffects={activeEffects}
        turnState={turnState}
        isActiveTurn={isHandInteractive}
        onPlayCard={handlePlayCard}
        playerColor={showHandColor}
      />
    </div>
  );
};

export default VariantController;

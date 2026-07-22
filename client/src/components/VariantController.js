// File: client/src/components/VariantController.js
// Composition root and state manager for the UNO X CHESS game mode.

import React, { useState, useEffect, useRef } from 'react';
import GameScreen from './GameScreen';
import CardHand from './CardHand';
import ActiveEffectsDisplay from './ActiveEffectsDisplay';
import { registerAllEffects } from '../variant/cardEffects';
import { generateDeck, drawCard } from '../variant/deck';
import { createTurnState, applyCardOnPlay, getEffect } from '../variant/effectEngine';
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

  useEffect(() => { deckRef.current = deck; }, [deck]);
  useEffect(() => { whiteHandRef.current = whiteHand; }, [whiteHand]);
  useEffect(() => { blackHandRef.current = blackHand; }, [blackHand]);
  useEffect(() => { currentPlayerRef.current = currentPlayer; }, [currentPlayer]);
  useEffect(() => { turnStateRef.current = turnState; }, [turnState]);
  useEffect(() => { skipsRef.current = skips; }, [skips]);
  useEffect(() => { humanColorRef.current = humanColor; }, [humanColor]);
  useEffect(() => { aiColorRef.current = aiColor; }, [aiColor]);

  // ---------------------------------------------------------------------------
  // Initialization
  // ---------------------------------------------------------------------------
  useEffect(() => {
    // 1. Ensure all card effect handlers are registered
    registerAllEffects();

    // 2. Generate a fresh, shuffled deck
    const seed = Math.floor(Math.random() * 1000000);
    const initialDeck = generateDeck(seed);

    // 3. Deal starting hands of 3 cards to White and Black
    let currentDeck = initialDeck;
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

    setDeck(currentDeck);
    setWhiteHand(wHand);
    setBlackHand(bHand);
    setCurrentPlayer('white');
    setTurnState(createTurnState('white'));
  }, []);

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
      // Reverse: Swap sides of board
      setHumanColor(prev => (prev === 'white' ? 'black' : 'white'));
      setAiColor(prev => (prev === 'white' ? 'black' : 'white'));
      setBoardFlipped(prev => !prev);
    }

    if (directive.tradeHands) {
      // Swap Hands between players
      setWhiteHand(prevWhite => {
        setBlackHand(prevBlack => prevWhite);
        return blackHandRef.current;
      });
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

  return (
    <div className="variant-controller min-h-screen flex flex-col items-center justify-between pb-8">
      {/* Active card rules tracking bar */}
      <ActiveEffectsDisplay activeEffects={activeEffects} turnState={turnState} />

      {/* Main Chessboard Screen with Dynamic Props */}
      <div className="flex-1 w-full flex items-center justify-center">
        <GameScreen
          config={baseConfig}
          onBack={onBack}
          moveMiddleware={moveMiddleware}
          flipped={boardFlipped}
          aiColor={aiColor}
          pendingMoves={pendingImmediateMoves}
          onMovesApplied={() => setPendingImmediateMoves(null)}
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

// File: client/src/components/VariantController.js
//
// VariantController is the composition root for UNO X CHESS (DESIGN PRINCIPLE #2:
// compose, do not fork). It wraps the existing <GameScreen> rather than replacing
// it. Over the coming milestones it will:
//   - own deck / hand / active-effect state,
//   - render the card-hand UI as a SIBLING of the chess board,
//   - pass a `moveMiddleware` object into GameScreen so cards can hook the single
//     move funnel (executeMove / finishMove) without GameScreen knowing about cards.
//
// For Milestone 1 it is a transparent pass-through: it renders GameScreen with the
// incoming config and NO middleware, so UNO mode currently plays exactly like
// classic chess. This proves the App-level routing works before any card logic
// exists, keeping each milestone shippable.
//
// The incoming `config` for UNO mode looks like:
//   { mode: 'uno', opponent: 'ai' | 'local', difficulty: 'easy'|'medium'|'hard'|null, timeControl }
// We translate `opponent` into the base GameScreen `mode` ('ai' | 'local') so the
// underlying chess game behaves normally; the 'uno' marker stays at this layer.

import React from 'react';
import GameScreen from './GameScreen';

const VariantController = ({ config, onBack }) => {
  // Map the UNO config onto a base GameScreen config. The opponent type decides
  // whether the underlying game is vs-AI or local hotseat; everything else passes
  // through unchanged.
  const baseConfig = {
    ...config,
    mode: config.opponent === 'ai' ? 'ai' : 'local',
    // Preserve the variant marker so future milestones (and GameScreen, once it
    // takes middleware) can tell this is an UNO game.
    variant: 'uno',
  };

  return (
    <div className="variant-controller">
      {/* Card-hand UI will mount here as a sibling of the board in Milestone 4. */}
      <GameScreen config={baseConfig} onBack={onBack} />
    </div>
  );
};

export default VariantController;

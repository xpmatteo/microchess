// ABOUTME: AI evaluation engine for microchess with position scoring and material counting
// ABOUTME: Implements evaluation function for piece values, mobility, pawn structure, and king safety

import { BOARD_RANKS, BOARD_FILES, COLORS, GAME_STATUS } from './constants.js';

/**
 * Piece values for evaluation
 */
export const PIECE_VALUES = {
    K: 20000, // King
    Q: 9,     // Queen
    R: 5,     // Rook
    B: 3,     // Bishop
    N: 3,     // Knight
    P: 1      // Pawn
};

/**
 * Piece-Square Tables for positional evaluation
 * These tables are for white. For black, the ranks are reversed.
 * The board is 4 files x 5 ranks.
 */
const pieceSquareTables = {
    P: [ // Pawn
        [0.0, 0.0, 0.0, 0.0],
        [0.5, 1.0, 1.0, 0.5],
        [1.0, 1.5, 1.5, 1.0],
        [2.0, 2.5, 2.5, 2.0],
        [3.0, 3.5, 3.5, 3.0]
    ],
    N: [ // Knight
        [-0.5, -0.2, -0.2, -0.5],
        [-0.2, 0.0, 0.0, -0.2],
        [-0.2, 0.5, 0.5, -0.2],
        [-0.2, 0.0, 0.0, -0.2],
        [-0.5, -0.2, -0.2, -0.5]
    ],
    B: [ // Bishop
        [-0.1, -0.05, -0.05, -0.1],
        [-0.05, 0.0, 0.0, -0.05],
        [-0.05, 0.1, 0.1, -0.05],
        [-0.05, 0.0, 0.0, -0.05],
        [-0.1, -0.05, -0.05, -0.1]
    ],
    R: [ // Rook
        [0.0, 0.0, 0.0, 0.0],
        [0.05, 0.1, 0.1, 0.05],
        [-0.05, 0.0, 0.0, -0.05],
        [-0.05, 0.0, 0.0, -0.05],
        [0.0, 0.0, 0.0, 0.0]
    ],
    K: [ // King
        [ -3.0, -4.0, -4.0, -3.0],
        [ -3.0, -4.0, -4.0, -3.0],
        [ -1.0, -2.0, -2.0, -1.0],
        [ -1.0, -2.0, -2.0, -1.0],
        [  2.0,  0.0,  0.0,  2.0]
    ]
};

/**
 * Count material value for a given color
 */
export function countMaterial(board, color) {
    let materialValue = 0;
    
    for (let rank = 0; rank < BOARD_RANKS; rank++) {
        for (let file = 0; file < BOARD_FILES; file++) {
            const piece = board[rank][file];
            if (piece && piece.color === color && piece.piece !== 'K') {
                materialValue += PIECE_VALUES[piece.piece];
            }
        }
    }
    
    return materialValue;
}

/**
 * Evaluate the position based on piece-square tables
 */
function evaluatePositional(board, color) {
    let positionalScore = 0;
    for (let rank = 0; rank < BOARD_RANKS; rank++) {
        for (let file = 0; file < BOARD_FILES; file++) {
            const piece = board[rank][file];
            if (piece && piece.color === color) {
                const pieceType = piece.piece;
                if (pieceSquareTables[pieceType]) {
                    if (color === 'white') {
                        positionalScore += pieceSquareTables[pieceType][rank][file];
                    } else {
                        // For black, reverse the rank
                        positionalScore += pieceSquareTables[pieceType][BOARD_RANKS - 1 - rank][file];
                    }
                }
            }
        }
    }
    return positionalScore * 0.1; // Scale the positional bonus
}


/**
 * Evaluate a position from the perspective of the given color
 * Returns positive values for advantage, negative for disadvantage
 */
export function evaluatePosition(gameState, color) {
    const board = gameState.getBoard();
    const opponentColor = color === 'white' ? 'black' : 'white';
    
    // Material difference (most important factor)
    const ourMaterial = countMaterial(board, color);
    const opponentMaterial = countMaterial(board, opponentColor);
    const materialDifference = ourMaterial - opponentMaterial;
    
    // Positional score from piece-square tables
    const ourPositionalScore = evaluatePositional(board, color);
    const opponentPositionalScore = evaluatePositional(board, opponentColor);
    const positionalDifference = ourPositionalScore - opponentPositionalScore;

    // Mobility (number of legal moves)
    const ourMobility = getAllLegalMoves(gameState, color).length;
    const opponentMobility = getAllLegalMoves(gameState, opponentColor).length;
    const mobilityDifference = 0.1 * (ourMobility - opponentMobility);
    
    // Combine all factors
    return materialDifference + positionalDifference + mobilityDifference;
}

/**
 * Get all legal moves for a color
 */
function getAllLegalMoves(gameState, color) {
    const moves = [];
    
    for (let rank = 0; rank < BOARD_RANKS; rank++) {
        for (let file = 0; file < BOARD_FILES; file++) {
            const piece = gameState.getPieceAt(rank, file);
            if (piece && piece.color === color) {
                const validMoves = gameState.getValidMovesForPiece(rank, file);
                moves.push(...validMoves);
            }
        }
    }
    
    return moves;
}

/**
 * Order moves to improve alpha-beta pruning efficiency
 * Prioritizes captures and checks
 */
function orderMoves(gameState, moves) {
    return moves.sort((a, b) => {
        // Prioritize captures (moves to squares with enemy pieces)
        const targetA = gameState.getPieceAt(a.toRank, a.toFile);
        const targetB = gameState.getPieceAt(b.toRank, b.toFile);
        
        if (targetA && !targetB) return -1; // A is capture, B is not
        if (!targetA && targetB) return 1;  // B is capture, A is not
        
        // If both are captures, prioritize higher-value captures
        if (targetA && targetB) {
            const valueA = PIECE_VALUES[targetA.piece];
            const valueB = PIECE_VALUES[targetB.piece];
            return valueB - valueA;
        }
        
        // No special ordering for non-captures
        return 0;
    });
}

/**
 * Minimax algorithm with alpha-beta pruning
 * @param {GameState} gameState - Current game state
 * @param {number} depth - Search depth remaining
 * @param {number} alpha - Alpha value for pruning
 * @param {number} beta - Beta value for pruning
 * @param {boolean} maximizingPlayer - True if maximizing player's turn
 * @returns {number} - Evaluation score
 */
export function minimax(gameState, depth, alpha, beta, maximizingPlayer) {
    const currentColor = gameState.getCurrentTurn();
    const gameStatus = gameState.getGameStatus();
    
    // Terminal cases
    if (gameStatus === GAME_STATUS.CHECKMATE) {
        // If it's checkmate, the current player has lost
        // Return a score that depends on depth to prefer quicker mates
        return maximizingPlayer ? (-50000 + depth) : (50000 - depth);
    }
    
    if (gameStatus === GAME_STATUS.STALEMATE) {
        return 0; // Draw
    }
    
    // Depth limit reached - evaluate position
    if (depth === 0) {
        // Evaluate from the perspective of the maximizing player
        const evalColor = maximizingPlayer ? COLORS.WHITE : COLORS.BLACK;
        return evaluatePosition(gameState, evalColor);
    }
    
    const moves = getAllLegalMoves(gameState, currentColor);
    
    // No moves available (shouldn't happen with game status check above)
    if (moves.length === 0) {
        return 0;
    }
    
    // Order moves for better pruning
    const orderedMoves = orderMoves(gameState, moves);
    
    if (maximizingPlayer) {
        let maxEval = -Infinity;
        
        for (const move of orderedMoves) {
            // Make move
            const success = gameState.executeMove(move);
            if (!success) continue;
            
            // Recursive call
            const eval_ = minimax(gameState, depth - 1, alpha, beta, false);
            
            // Undo move
            gameState.undoLastMove();
            
            maxEval = Math.max(maxEval, eval_);
            alpha = Math.max(alpha, eval_);
            
            // Beta cutoff
            if (beta <= alpha) {
                break;
            }
        }
        
        return maxEval;
    } else { // Minimizing player
        let minEval = Infinity;
        
        for (const move of orderedMoves) {
            // Make move
            const success = gameState.executeMove(move);
            if (!success) continue;
            
            // Recursive call
            const eval_ = minimax(gameState, depth - 1, alpha, beta, true);
            
            // Undo move
            gameState.undoLastMove();
            
            minEval = Math.min(minEval, eval_);
            beta = Math.min(beta, eval_);
            
            // Alpha cutoff
            if (beta <= alpha) {
                break;
            }
        }
        
        return minEval;
    }
}

/**
 * Get the best move for the current player
 * @param {GameState} gameState - Current game state
 * @param {number} depth - Search depth
 * @returns {Object|null} - Best move or null if no moves available
 */
export function getBestMove(gameState, depth, enableLogging = false) {
    const currentColor = gameState.getCurrentTurn();
    const moves = getAllLegalMoves(gameState, currentColor);

    if (moves.length === 0) {
        return null;
    }

    const orderedMoves = orderMoves(gameState, moves);
    let bestMove = null;
    let bestEval;

    // Check for immediate checkmate
    for (const move of orderedMoves) {
        const success = gameState.executeMove(move);
        if (!success) continue;
        if (gameState.getGameStatus() === 'checkmate') {
            gameState.undoLastMove();
            return move; // Immediate return on finding a checkmate
        }
        gameState.undoLastMove();
    }

    if (currentColor === 'white') { // Maximizing player
        bestEval = -Infinity;
        for (const move of orderedMoves) {
            const success = gameState.executeMove(move);
            if (!success) continue;

            const eval_ = minimax(gameState, depth - 1, -Infinity, Infinity, false);
            if (enableLogging) console.log(`White Move: ${JSON.stringify(move)}, Eval: ${eval_}`);
            gameState.undoLastMove();

            if (eval_ > bestEval) {
                bestEval = eval_;
                bestMove = move;
            }
        }
    } else { // Minimizing player
        bestEval = Infinity;
        for (const move of orderedMoves) {
            const success = gameState.executeMove(move);
            if (!success) continue;

            const eval_ = minimax(gameState, depth - 1, -Infinity, Infinity, true);
            gameState.undoLastMove();

            if (eval_ < bestEval) {
                bestEval = eval_;
                bestMove = move;
            }
        }
    }

    return bestMove;
}
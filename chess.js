const boardElement = document.getElementById("board");
const moveListElement = document.getElementById("move-list");
const turnLabel = document.getElementById("turn-label");
const turnName = document.getElementById("turn-name");
const turnDot = document.getElementById("turn-dot");
const gameStatus = document.getElementById("game-status");
const blackStatus = document.getElementById("black-status");
const whiteStatus = document.getElementById("white-status");
const topCaptured = document.getElementById("top-clock");
const bottomCaptured = document.getElementById("bottom-clock");
const promotionModal = document.getElementById("promotion");
const promotionOptions = document.getElementById("promotion-options");
const createGameButton = document.getElementById("create-game");
const joinGameButton = document.getElementById("join-game");
const joinCodeInput = document.getElementById("join-code");
const connectionStatus = document.getElementById("connection-status");
const onlineMessage = document.getElementById("online-message");
const roomInfo = document.getElementById("room-info");
const roomCodeLabel = document.getElementById("room-code");
let dragState = null;
let dragGhost = null;
let suppressClick = false;
const online = {
  auth: null,
  user: null,
  roomRef: null,
  roomCode: null,
  color: null,
  revision: 0,
  listener: null,
  syncing: false
};
let firebaseSdkPromise = null;

const glyphs = {
  w: { k: "♔", q: "♕", r: "♖", b: "♗", n: "♘", p: "♙" },
  b: { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" }
};
const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
let board;
let turn = "w";
let selected = null;
let validMoves = [];
let moveHistory = [];
let lastMove = null;
let enPassant = null;
let gameOver = false;
let castling = { w: { k: true, q: true }, b: { k: true, q: true } };

function initialBoard() {
  return [
    ["bR","bN","bB","bQ","bK","bB","bN","bR"],
    ["bP","bP","bP","bP","bP","bP","bP","bP"],
    [null,null,null,null,null,null,null,null],
    [null,null,null,null,null,null,null,null],
    [null,null,null,null,null,null,null,null],
    [null,null,null,null,null,null,null,null],
    ["wP","wP","wP","wP","wP","wP","wP","wP"],
    ["wR","wN","wB","wQ","wK","wB","wN","wR"]
  ];
}

function newGame() {
  board = initialBoard();
  turn = "w";
  selected = null;
  validMoves = [];
  moveHistory = [];
  lastMove = null;
  enPassant = null;
  gameOver = false;
  castling = { w: { k: true, q: true }, b: { k: true, q: true } };
  pendingPromotion = null;
  gameStatus.textContent = "Game in progress";
  promotionModal.hidden = true;
  render();
}

function colorOf(piece) { return piece ? piece[0] : null; }
function typeOf(piece) { return piece ? piece[1].toLowerCase() : null; }
function inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }

function pieceArtwork(piece, extraClass = "") {
  const color = colorOf(piece) === "w" ? "white" : "black";
  const type = typeOf(piece);
  const art = {
    p: '<circle cx="50" cy="27" r="13"/><path d="M39 44h22l5 23H34z"/><path d="M30 70h40l7 12H23z"/><path d="M19 84h62v7H19z"/>',
    r: '<path d="M25 18h13v13h10V18h13v13h10V18h10v22H20V18z"/><path d="M26 43h48l-5 29H31z"/><path d="M25 74h50l7 9H18z"/><path d="M16 85h68v7H16z"/>',
    n: '<path d="M24 81c0-12 5-23 13-31l-6-12 4-17 10 11 8-13 13 3 6 14-7 12c12 7 17 18 17 33H24z"/><path d="M34 77c5-14 17-22 34-24l8 24H34z" class="cutout"/><circle cx="61" cy="35" r="2.7" class="detail"/><path d="M32 84h54v7H32z"/>',
    b: '<path d="M50 14c13 10 19 18 13 29l-4 5c12 9 17 19 17 28H24c0-9 5-19 17-28l-4-5c-6-11 0-19 13-29z"/><path d="M38 43l24-17" class="slash"/><path d="M28 78h44l8 8H20z"/><path d="M17 87h66v6H17z"/>',
    q: '<path d="M21 25a5 5 0 1 1-10 0 5 5 0 0 1 10 0zm22-12a5 5 0 1 1-10 0 5 5 0 0 1 10 0zm24 0a5 5 0 1 1-10 0 5 5 0 0 1 10 0zm22 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0z"/><path d="M17 30l15 18 15-27 6 27 15-18 5 42H23z"/><path d="M25 75h50l7 10H18z"/><path d="M16 87h68v6H16z"/>',
    k: '<path d="M45 10h10v12h12v9H55v10h-10V31H33v-9h12z"/><path d="M28 45c0-9 9-14 22-14s22 5 22 14l-6 7 9 22H25l9-22z"/><path d="M25 77h50l8 9H17z"/><path d="M15 87h70v6H15z"/>'
  }[type];
  return `<svg class="piece ${color} ${extraClass}" viewBox="0 0 100 100" aria-hidden="true">${art}</svg>`;
}

function showDragGhost(piece, x, y) {
  if (!dragGhost) {
    dragGhost = document.createElement("div");
    dragGhost.className = "drag-ghost";
    document.body.appendChild(dragGhost);
  }
  dragGhost.innerHTML = pieceArtwork(piece, "ghost-piece");
  dragGhost.style.left = `${x}px`;
  dragGhost.style.top = `${y}px`;
}

function clearDrag() {
  if (dragGhost) {
    dragGhost.remove();
    dragGhost = null;
  }
  dragState = null;
  boardElement.classList.remove("is-dragging");
}

function cloneCastling() {
  return { w: { ...castling.w }, b: { ...castling.b } };
}

function isSquareAttacked(r, c, byColor) {
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const piece = board[row][col];
      if (colorOf(piece) !== byColor) continue;
      if (pseudoMoves(row, col, true).some(move => move.r === r && move.c === c)) return true;
    }
  }
  return false;
}

function kingPosition(color) {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === `${color}K`) return { r, c };
    }
  }
  return null;
}

function isInCheck(color) {
  const king = kingPosition(color);
  return king ? isSquareAttacked(king.r, king.c, color === "w" ? "b" : "w") : true;
}

function pseudoMoves(r, c, attackOnly = false) {
  const piece = board[r][c];
  if (!piece) return [];
  const color = colorOf(piece);
  const type = typeOf(piece);
  const moves = [];

  function add(r2, c2, extra = {}) {
    if (!inBounds(r2, c2)) return false;
    const target = board[r2][c2];
    if (!target) { moves.push({ r: r2, c: c2, ...extra }); return true; }
    if (colorOf(target) !== color) moves.push({ r: r2, c: c2, capture: true, ...extra });
    return false;
  }

  if (type === "p") {
    const direction = color === "w" ? -1 : 1;
    const startRow = color === "w" ? 6 : 1;
    if (inBounds(r + direction, c) && !board[r + direction][c] && !attackOnly) {
      moves.push({ r: r + direction, c });
      if (r === startRow && !board[r + 2 * direction][c]) moves.push({ r: r + 2 * direction, c, double: true });
    }
    for (const dc of [-1, 1]) {
      const r2 = r + direction, c2 = c + dc;
      if (!inBounds(r2, c2)) continue;
      if (attackOnly) {
        moves.push({ r: r2, c: c2, capture: true });
      } else {
        const target = board[r2][c2];
        if (target && colorOf(target) !== color) moves.push({ r: r2, c: c2, capture: true });
        if (enPassant && enPassant.r === r2 && enPassant.c === c2) moves.push({ r: r2, c: c2, capture: true, enPassant: true });
      }
    }
  } else if (type === "n") {
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) add(r+dr,c+dc);
  } else if (type === "b" || type === "r" || type === "q") {
    const directions = type === "b" ? [[-1,-1],[-1,1],[1,-1],[1,1]]
      : type === "r" ? [[-1,0],[1,0],[0,-1],[0,1]]
      : [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];
    for (const [dr, dc] of directions) {
      let r2 = r + dr, c2 = c + dc;
      while (inBounds(r2, c2)) {
        if (!add(r2, c2)) break;
        r2 += dr; c2 += dc;
      }
    }
  } else if (type === "k") {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr || dc) add(r+dr,c+dc);
      }
    }
    if (!attackOnly && !isInCheck(color)) {
      if (castling[color].k && board[r][7] === `${color}R` &&
          !board[r][5] && !board[r][6] &&
          !isSquareAttacked(r,5,color==="w"?"b":"w") &&
          !isSquareAttacked(r,6,color==="w"?"b":"w")) moves.push({ r, c: 6, castle: "k" });
      if (castling[color].q && board[r][0] === `${color}R` &&
          !board[r][1] && !board[r][2] && !board[r][3] &&
          !isSquareAttacked(r,3,color==="w"?"b":"w") &&
          !isSquareAttacked(r,2,color==="w"?"b":"w")) moves.push({ r, c: 2, castle: "q" });
    }
  }
  return moves;
}

function legalMoves(r, c) {
  const piece = board[r][c];
  if (!piece || colorOf(piece) !== turn) return [];
  const moves = pseudoMoves(r,c);
  return moves.filter(move => {
    const snapshot = board.map(row => row.slice());
    const snapshotEnPassant = enPassant ? { ...enPassant } : null;
    applyMoveToBoard(r,c,move,true);
    const safe = !isInCheck(turn);
    board = snapshot;
    enPassant = snapshotEnPassant;
    return safe;
  });
}

function applyMoveToBoard(fromR, fromC, move, simulation = false) {
  const piece = board[fromR][fromC];
  board[fromR][fromC] = null;
  if (move.enPassant) board[fromR][move.c] = null;
  if (move.castle) {
    if (move.castle === "k") {
      board[move.r][5] = board[move.r][7];
      board[move.r][7] = null;
    } else {
      board[move.r][3] = board[move.r][0];
      board[move.r][0] = null;
    }
  }
  board[move.r][move.c] = piece;
}

function executeMove(fromR, fromC, move) {
  const piece = board[fromR][fromC];
  const pieceColor = colorOf(piece);
  const notationFrom = files[fromC] + (8 - fromR);
  const notationTo = files[move.c] + (8 - move.r);
  const captured = move.enPassant ? board[fromR][move.c] : board[move.r][move.c];

  moveHistory.push({
    board: board.map(row => row.slice()),
    turn,
    enPassant: enPassant ? { ...enPassant } : null,
    castling: cloneCastling(),
    lastMove,
    fromR, fromC, move,
    piece, captured,
    notation: ""
  });

  applyMoveToBoard(fromR, fromC, move);
  let promoted = false;
  if (typeOf(piece) === "p" && (move.r === 0 || move.r === 7)) {
    promoted = true;
  }

  if (typeOf(piece) === "k") {
    castling[pieceColor].k = false;
    castling[pieceColor].q = false;
  }
  if (typeOf(piece) === "r") {
    if (fromC === 0) castling[pieceColor].q = false;
    if (fromC === 7) castling[pieceColor].k = false;
  }

  enPassant = move.double ? { r: (fromR + move.r) / 2, c: fromC } : null;
  lastMove = { fromR, fromC, toR: move.r, toC: move.c };

  if (promoted) {
    pendingPromotion = { r: move.r, c: move.c, color: pieceColor };
    showPromotion(pieceColor);
  } else {
    finishMove();
  }
}

let pendingPromotion = null;

function showPromotion(color) {
  promotionOptions.innerHTML = "";
  for (const type of ["q","r","b","n"]) {
    const button = document.createElement("button");
    button.innerHTML = pieceArtwork(`${color}${type.toUpperCase()}`);
    button.addEventListener("click", () => {
      board[pendingPromotion.r][pendingPromotion.c] = color + type.toUpperCase();
      pendingPromotion = null;
      promotionModal.hidden = true;
      finishMove();
    });
    promotionOptions.appendChild(button);
  }
  promotionModal.hidden = false;
}

function finishMove() {
  const state = moveHistory[moveHistory.length - 1];
  const piece = state.piece;
  const pieceName = typeOf(piece) === "p" ? "" : typeOf(piece).toUpperCase();
  const captureMark = state.captured ? "x" : "";
  let notation = pieceName + captureMark + files[state.move.c] + (8 - state.move.r);
  if (state.move.castle === "k") notation = "O-O";
  if (state.move.castle === "q") notation = "O-O-O";
  if (typeOf(piece) === "p" && state.captured) notation = files[state.fromC] + "x" + files[state.move.c] + (8 - state.move.r);
  state.notation = notation;

  turn = turn === "w" ? "b" : "w";
  selected = null;
  validMoves = [];
  updateGameStatus(notation);
  render();
  if (online.roomRef) syncOnlineState("move");
}

function updateGameStatus(notation) {
  const inCheck = isInCheck(turn);
  const hasMove = hasAnyLegalMove(turn);
  if (!hasMove) {
    gameOver = true;
    if (inCheck) {
      const winner = turn === "w" ? "Black" : "White";
      gameStatus.textContent = `Checkmate — ${winner} wins`;
    } else {
      gameStatus.textContent = "Stalemate";
    }
  } else if (inCheck) {
    gameStatus.textContent = "Check";
  } else {
    gameStatus.textContent = "Game in progress";
  }
  if (notation && moveHistory.length) moveHistory[moveHistory.length - 1].notation = notation + (gameOver && inCheck ? "#" : inCheck ? "+" : "");
}

function hasAnyLegalMove(color) {
  const originalTurn = turn;
  turn = color;
  for (let r=0;r<8;r++) for (let c=0;c<8;c++) {
    if (colorOf(board[r][c]) === color && legalMoves(r,c).length) {
      turn = originalTurn;
      return true;
    }
  }
  turn = originalTurn;
  return false;
}

function canAct() {
  return !online.roomRef || (online.color === turn && !online.syncing);
}

function handleSquareClick(r,c) {
  if (suppressClick) {
    suppressClick = false;
    return;
  }
  if (gameOver || pendingPromotion || !canAct()) return;
  const piece = board[r][c];
  if (selected) {
    const move = validMoves.find(m => m.r === r && m.c === c);
    if (move) {
      executeMove(selected.r, selected.c, move);
      return;
    }
  }
  if (colorOf(piece) === turn) {
    selected = { r,c };
    validMoves = legalMoves(r,c);
  } else {
    selected = null;
    validMoves = [];
  }
  render();
}

function render() {
  boardElement.innerHTML = "";
  const blackPerspective = online.roomRef && online.color === "b";
  for (let viewR=0;viewR<8;viewR++) {
    for (let viewC=0;viewC<8;viewC++) {
      const { r, c } = displayCoordinatesToBoard(viewR, viewC);
      const square = document.createElement("button");
      square.className = `square ${(viewR+viewC)%2 ? "dark":"light"}`;
      square.setAttribute("role","gridcell");
      square.setAttribute("aria-label", `${files[c]}${8-r}`);
      if (selected && selected.r === r && selected.c === c) square.classList.add("selected");
      const move = validMoves.find(m => m.r===r && m.c===c);
      if (move) square.classList.add(move.capture ? "capture":"valid");
      if (lastMove && ((lastMove.fromR===r&&lastMove.fromC===c)||(lastMove.toR===r&&lastMove.toC===c))) square.classList.add("last");

      if (viewC === (blackPerspective ? 7 : 0)) {
        const rank = document.createElement("span");
        rank.className = `coord rank${blackPerspective ? " flipped" : ""}`;
        rank.textContent = 8-r;
        square.appendChild(rank);
      }
      if (viewR === (blackPerspective ? 0 : 7)) {
        const file = document.createElement("span");
        file.className = `coord file${blackPerspective ? " flipped" : ""}`;
        file.textContent = files[c];
        square.appendChild(file);
      }
      const piece = board[r][c];
      if (piece) {
        square.insertAdjacentHTML("beforeend", pieceArtwork(piece));
      }
      square.addEventListener("click", () => handleSquareClick(r,c));
      boardElement.appendChild(square);
    }
  }

  const displayTurn = turn === "w" ? "White" : "Black";
  turnLabel.textContent = gameOver ? "Game over" : `${displayTurn} to move`;
  turnName.textContent = displayTurn;
  turnDot.className = `turn-dot ${turn==="w"?"white":"black"}`;
  blackStatus.textContent = turn==="b" && !gameOver ? "To move" : "Waiting";
  whiteStatus.textContent = turn==="w" && !gameOver ? "To move" : "Waiting";
  document.getElementById("new-game").disabled = online.syncing;
  document.getElementById("resign").disabled = gameOver || !canAct();

  renderCaptured();
  renderMoves();
}

function displayCoordinatesToBoard(viewR, viewC) {
  return online.roomRef && online.color === "b"
    ? { r: 7-viewR, c: 7-viewC }
    : { r: viewR, c: viewC };
}

function displayIndexToBoardCoordinates(index) {
  return displayCoordinatesToBoard(Math.floor(index / 8), index % 8);
}

boardElement.addEventListener("pointerdown", event => {
  const square = event.target.closest(".square");
  if (!square || gameOver || pendingPromotion || !canAct()) return;
  const index = Array.prototype.indexOf.call(boardElement.children, square);
  const { r, c } = displayIndexToBoardCoordinates(index);
  const piece = board[r][c];
  if (colorOf(piece) !== turn) return;

  event.preventDefault();
  selected = { r, c };
  validMoves = legalMoves(r, c);
  dragState = {
    pointerId: event.pointerId,
    fromR: r,
    fromC: c,
    piece,
    startX: event.clientX,
    startY: event.clientY,
    moved: false
  };
  render();
});

document.addEventListener("pointermove", event => {
  if (!dragState || event.pointerId !== dragState.pointerId) return;
  const distance = Math.hypot(event.clientX - dragState.startX, event.clientY - dragState.startY);
  if (distance > 5) {
    dragState.moved = true;
    boardElement.classList.add("is-dragging");
    showDragGhost(dragState.piece, event.clientX, event.clientY);
  }
});

document.addEventListener("pointerup", event => {
  if (!dragState || event.pointerId !== dragState.pointerId) return;
  const state = dragState;
  const target = state.moved ? document.elementFromPoint(event.clientX, event.clientY)?.closest(".square") : null;
  const index = target && boardElement.contains(target)
    ? Array.prototype.indexOf.call(boardElement.children, target)
    : -1;
  const move = index >= 0
    ? displayIndexToBoardCoordinates(index)
    : null;
  const legalMove = move && validMoves.find(candidate => candidate.r === move.r && candidate.c === move.c);
  clearDrag();

  if (state.moved) {
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    if (legalMove && canAct() && !gameOver) {
      executeMove(state.fromR, state.fromC, legalMove);
    } else {
      selected = null;
      validMoves = [];
      render();
    }
  }
});

document.addEventListener("pointercancel", clearDrag);

function renderCaptured() {
  const starting = { w:{p:8,n:2,b:2,r:2,q:1,k:1}, b:{p:8,n:2,b:2,r:2,q:1,k:1} };
  const remaining = { w:{}, b:{} };
  for (let r=0;r<8;r++) for (let c=0;c<8;c++) {
    const piece=board[r][c];
    if (piece) { const co=colorOf(piece), ty=typeOf(piece); remaining[co][ty]=(remaining[co][ty]||0)+1; }
  }
  for (const co of ["w","b"]) for (const ty of Object.keys(starting[co])) remaining[co][ty]=(starting[co][ty]-(remaining[co][ty]||0));
  const blackCaptured = ["q","r","b","n","p"].map(ty => remaining.w[ty] ? glyphs.w[ty].repeat(remaining.w[ty]) : "").join("");
  const whiteCaptured = ["q","r","b","n","p"].map(ty => remaining.b[ty] ? glyphs.b[ty].repeat(remaining.b[ty]) : "").join("");
  topCaptured.textContent = blackCaptured;
  bottomCaptured.textContent = whiteCaptured;
}

function renderMoves() {
  document.getElementById("undo").disabled = moveHistory.length===0 || Boolean(online.roomRef);
  if (!moveHistory.length) {
    moveListElement.innerHTML = '<p class="empty-moves">No moves yet</p>';
    return;
  }
  let html = "";
  for (let i=0;i<moveHistory.length;i+=2) {
    const whiteMove = moveHistory[i]?.notation || "";
    const blackMove = moveHistory[i+1]?.notation || "";
    html += `<div class="move-row"><span class="move-number">${i/2+1}.</span><span>${whiteMove}</span><span>${blackMove}</span></div>`;
  }
  moveListElement.innerHTML = html;
  moveListElement.scrollTop = moveListElement.scrollHeight;
}

function undo() {
  if (!moveHistory.length) return;
  const state = moveHistory.pop();
  board = state.board;
  turn = state.turn;
  enPassant = state.enPassant;
  castling = state.castling;
  lastMove = state.lastMove;
  selected = null;
  validMoves = [];
  gameOver = false;
  pendingPromotion = null;
  promotionModal.hidden = true;
  gameStatus.textContent = "Game in progress";
  render();
}

function setOnlineMessage(message, isError = false) {
  onlineMessage.textContent = message;
  onlineMessage.classList.toggle("error", isError);
  if (isError) console.error(message);
}

function leaveOnlineRoom() {
  if (online.roomRef && online.listener) online.roomRef.off("value", online.listener);
  online.roomRef = null;
  online.roomCode = null;
  online.color = null;
  online.listener = null;
  online.revision = 0;
  roomInfo.hidden = true;
  connectionStatus.textContent = "Ready";
  render();
}

function serializedGameState(revision = online.revision) {
  return {
    board: board.map(row => row.map(piece => {
      if (!piece) return "-";
      return colorOf(piece) === "w" ? piece[1] : piece[1].toLowerCase();
    }).join("")),
    turn,
    history: moveHistory.map(move => move.notation || ""),
    lastMove: lastMove || false,
    enPassant: enPassant || false,
    castling,
    gameOver,
    statusMessage: gameStatus.textContent,
    revision
  };
}

function restoreOnlineGame(state) {
  if (!state || !Array.isArray(state.board) || state.board.length !== 8 ||
      state.board.some(row => typeof row !== "string" || !/^[KQRBNPkqrbnp-]{8}$/.test(row)) ||
      (state.turn !== "w" && state.turn !== "b")) {
    throw new Error("The room contains invalid game data.");
  }
  board = state.board.map(row => Array.from(row, piece =>
    piece === "-" ? null : `${piece === piece.toUpperCase() ? "w" : "b"}${piece.toUpperCase()}`
  ));
  turn = state.turn;
  moveHistory = Array.isArray(state.history)
    ? state.history.map(notation => ({ notation: String(notation || "") }))
    : [];
  lastMove = state.lastMove || null;
  enPassant = state.enPassant || null;
  castling = state.castling;
  gameOver = Boolean(state.gameOver);
  gameStatus.textContent = state.statusMessage || "Game in progress";
  online.revision = Number.isInteger(state.revision) ? state.revision : 0;
  selected = null;
  validMoves = [];
  pendingPromotion = null;
  promotionModal.hidden = true;
  render();
}

async function ensureOnlineUser() {
  if (!window.FIREBASE_CONFIG || !window.FIREBASE_CONFIG.apiKey) {
    throw new Error("Add your Firebase web app settings to firebase-config.js to enable online play.");
  }
  if (typeof firebase === "undefined") {
    await loadFirebaseSdk();
  }
  if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
  online.auth = online.auth || firebase.auth();
  if (!online.auth.currentUser) await online.auth.signInAnonymously();
  online.user = online.auth.currentUser;
  if (!online.user) throw new Error("Firebase sign-in did not return a user.");
}

async function loadFirebaseSdk() {
  if (!firebaseSdkPromise) {
    firebaseSdkPromise = (async () => {
      const base = "https://www.gstatic.com/firebasejs/10.12.2";
      for (const file of ["firebase-app-compat.js", "firebase-auth-compat.js", "firebase-database-compat.js"]) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = `${base}/${file}`;
          script.onload = resolve;
          script.onerror = () => reject(new Error("Firebase could not load. Check your internet connection and reload."));
          document.head.appendChild(script);
        });
      }
    })().catch(error => {
      firebaseSdkPromise = null;
      throw error;
    });
  }
  await firebaseSdkPromise;
}

function makeRoomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const values = new Uint8Array(6);
  if (!window.crypto || !window.crypto.getRandomValues) {
    throw new Error("Secure random room codes are unavailable in this browser.");
  }
  window.crypto.getRandomValues(values);
  return Array.from(values, value => alphabet[value % alphabet.length]).join("");
}

function randomPlayerColor() {
  const value = new Uint8Array(1);
  if (!window.crypto || !window.crypto.getRandomValues) {
    throw new Error("Secure random color assignment is unavailable in this browser.");
  }
  window.crypto.getRandomValues(value);
  return value[0] % 2 === 0 ? "w" : "b";
}

async function createOnlineGame() {
  try {
    await ensureOnlineUser();
    leaveOnlineRoom();
    newGame();
    const creatorColor = randomPlayerColor();
    let createdRoom = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makeRoomCode();
      const ref = firebase.database().ref(`games/${code}`);
      const result = await ref.transaction(current => {
        if (current !== null) return;
        const players = { white: null, black: null };
        players[creatorColor === "w" ? "white" : "black"] = online.user.uid;
        return {
          players,
          state: serializedGameState(0)
        };
      });
      if (result.committed) {
        createdRoom = { code, ref };
        break;
      }
    }
    if (!createdRoom) throw new Error("Could not reserve a room code. Please try again.");
    await enterOnlineRoom(createdRoom.code, createdRoom.ref);
  } catch (error) {
    setOnlineMessage(`Could not create game: ${error.message}`, true);
  }
}

async function joinOnlineGame(rawCode) {
  try {
    await ensureOnlineUser();
    const code = rawCode.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
      throw new Error("Enter a valid six-character room code.");
    }
    const ref = firebase.database().ref(`games/${code}`);
    const existingRoom = (await ref.once("value")).val();
    if (!existingRoom) throw new Error("Room not found or both player seats are taken.");
    const players = existingRoom.players || {};
    const playerUid = online.user.uid;
    const currentSeat = players.white === playerUid ? "white"
      : players.black === playerUid ? "black" : null;
    if (!currentSeat) {
      const seat = !players.white ? "white" : !players.black ? "black" : null;
      if (!seat) throw new Error("Room not found or both player seats are taken.");
      const result = await ref.child(`players/${seat}`).transaction(current => {
        if (current === playerUid) return current;
        if (current !== null) return;
        return playerUid;
      });
      if (!result.committed) throw new Error("Room not found or both player seats are taken.");
    }
    await enterOnlineRoom(code, ref);
  } catch (error) {
    setOnlineMessage(`Could not join game: ${error.message}`, true);
  }
}

async function enterOnlineRoom(code, ref) {
  if (online.roomRef && online.listener) online.roomRef.off("value", online.listener);
  const room = (await ref.once("value")).val();
  if (!room || !room.players) throw new Error("The room is no longer available.");
  online.roomRef = ref;
  online.roomCode = code;
  online.color = room.players.white === online.user.uid ? "w"
    : room.players.black === online.user.uid ? "b" : null;
  if (!online.color) throw new Error("You are not a player in this room.");
  joinCodeInput.value = code;
  roomCodeLabel.textContent = code;
  roomInfo.hidden = false;
  online.listener = snapshot => {
    const currentRoom = snapshot.val();
    if (!currentRoom || !currentRoom.players) {
      setOnlineMessage("This room is no longer available.", true);
      return;
    }
    online.color = currentRoom.players.white === online.user.uid ? "w"
      : currentRoom.players.black === online.user.uid ? "b" : null;
    if (!online.color) {
      setOnlineMessage("Your player seat is no longer assigned to this account.", true);
      return;
    }
    try {
      restoreOnlineGame(currentRoom.state);
      const otherColor = online.color === "w" ? "black" : "white";
      const opponentJoined = Boolean(currentRoom.players[otherColor]);
      connectionStatus.textContent = opponentJoined ? "In game" : "Waiting";
      setOnlineMessage(
        `You are ${online.color === "w" ? "White" : "Black"}. ` +
        (opponentJoined ? "Your opponent is connected." : "Share the invite link with your opponent.")
      );
    } catch (error) {
      setOnlineMessage(`Could not sync game: ${error.message}`, true);
    }
  };
  ref.on("value", online.listener, error => {
    setOnlineMessage(`Room connection failed: ${error.message}`, true);
  });
  connectionStatus.textContent = "Connecting";
  window.history.replaceState(null, "", `${window.location.pathname}?game=${code}`);
}

async function syncOnlineState(action) {
  if (!online.roomRef || !online.user || online.syncing) return;
  const ref = online.roomRef;
  const playerColor = online.color;
  const expectedRevision = online.revision;
  const nextState = serializedGameState(expectedRevision + 1);
  online.syncing = true;
  render();
  try {
    const result = await ref.transaction(room => {
      if (!room || !room.players ||
          (room.players.white !== online.user.uid && room.players.black !== online.user.uid)) return;
      if (action !== "restart" &&
          (room.players[playerColor === "w" ? "white" : "black"] !== online.user.uid ||
           room.state.turn !== playerColor || room.state.revision !== expectedRevision)) return;
      nextState.revision = (Number.isInteger(room.state.revision) ? room.state.revision : 0) + 1;
      room.state = nextState;
      return room;
    });
    if (!result.committed) {
      const latest = result.snapshot.val();
      if (latest && latest.state) restoreOnlineGame(latest.state);
      setOnlineMessage("The game changed elsewhere; the latest position has been loaded.");
      return;
    }
    online.revision = nextState.revision;
  } catch (error) {
    setOnlineMessage(`Could not sync move: ${error.message}`, true);
    try {
      const latest = (await ref.once("value")).val();
      if (latest && latest.state) restoreOnlineGame(latest.state);
    } catch (readError) {
      setOnlineMessage(`Could not reload the room: ${readError.message}`, true);
    }
  } finally {
    online.syncing = false;
    render();
  }
}

async function restartOnlineGame() {
  newGame();
  await syncOnlineState("restart");
}

async function copyInviteLink() {
  if (!online.roomCode) return;
  const invite = new URL(window.location.href);
  invite.searchParams.set("game", online.roomCode);
  try {
    await navigator.clipboard.writeText(invite.toString());
    setOnlineMessage("Invite link copied. Send it to the other player.");
  } catch (error) {
    setOnlineMessage(`Could not copy the invite link: ${error.message}`, true);
  }
}

async function setupOnlinePlay() {
  if (!window.FIREBASE_CONFIG || !window.FIREBASE_CONFIG.apiKey) {
    connectionStatus.textContent = "Setup needed";
    setOnlineMessage("Add your Firebase web app settings to firebase-config.js to enable online play.");
    return;
  }
  connectionStatus.textContent = "Connecting";
  try {
    await ensureOnlineUser();
    connectionStatus.textContent = "Ready";
    const code = new URLSearchParams(window.location.search).get("game");
    if (code) await joinOnlineGame(code);
    else setOnlineMessage("Create a room or join with a code to play remotely.");
  } catch (error) {
    connectionStatus.textContent = "Offline";
    setOnlineMessage(`Firebase connection failed: ${error.message}`, true);
  }
}

document.getElementById("new-game").addEventListener("click", () => {
  if (online.roomRef) restartOnlineGame();
  else newGame();
});
document.getElementById("undo").addEventListener("click", undo);
document.getElementById("resign").addEventListener("click", () => {
  if (gameOver || !canAct()) return;
  gameOver = true;
  selected = null;
  validMoves = [];
  const winner = turn === "w" ? "Black" : "White";
  gameStatus.textContent = `${winner} wins by resignation`;
  render();
  if (online.roomRef) syncOnlineState("resign");
});
createGameButton.addEventListener("click", createOnlineGame);
joinGameButton.addEventListener("click", () => joinOnlineGame(joinCodeInput.value));
joinCodeInput.addEventListener("keydown", event => {
  if (event.key === "Enter") joinOnlineGame(joinCodeInput.value);
});
document.getElementById("copy-invite").addEventListener("click", copyInviteLink);

newGame();
setupOnlinePlay();

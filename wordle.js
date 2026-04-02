/*----- Wordle Game Logic -----*/
/*  Reuses dict/5-letter-words.json from word-finder project  */

/*----- constants -----*/
const MAX_GUESSES = 6;
const WORD_LENGTH = 5;

/*----- state -----*/
let secretWord = "";
let currentGuess = "";
let currentRow = 0;
let gameOver = false;
let validWords = []; // full dictionary for validation
let answerPool = []; // filtered pool for answers

/*----- load dictionary -----*/
function loadDictionary(callback) {
  const xhr = new XMLHttpRequest();
  xhr.overrideMimeType("application/json");
  xhr.open("GET", "dict/5-letter-words.json", true);
  xhr.responseType = "json";
  xhr.onreadystatechange = function () {
    if (xhr.readyState === 4 && xhr.status === 200) {
      const data = xhr.response;
      // reuse same format from word-finder: [{word: "..."}, ...]
      validWords = data.map((entry) => entry.word.toUpperCase());
      // filter answer pool: at least 2 vowels, no Q, not starting with AA
      answerPool = validWords.filter((w) => {
        const vowelCount = (w.match(/[AEIOU]/g) || []).length;
        return (
          vowelCount >= 2 &&
          !w.startsWith("AA") &&
          !w.includes("Q") &&
          w.match(/^[A-Z]+$/)
        );
      });
      callback();
    }
  };
  xhr.send(null);
}

function pickRandomWord() {
  return answerPool[Math.floor(Math.random() * answerPool.length)];
}

/*----- board rendering -----*/
function buildBoard() {
  const board = document.getElementById("board");
  board.innerHTML = "";
  for (let r = 0; r < MAX_GUESSES; r++) {
    const row = document.createElement("div");
    row.classList.add("row");
    row.id = `row-${r}`;
    for (let c = 0; c < WORD_LENGTH; c++) {
      const tile = document.createElement("div");
      tile.classList.add("tile");
      tile.id = `tile-${r}-${c}`;
      row.appendChild(tile);
    }
    board.appendChild(row);
  }
}

function buildKeyboard() {
  const rows = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
    ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "⌫"],
  ];
  const keyboard = document.getElementById("keyboard");
  keyboard.innerHTML = "";
  rows.forEach((row) => {
    const rowDiv = document.createElement("div");
    rowDiv.classList.add("key-row");
    row.forEach((key) => {
      const btn = document.createElement("button");
      btn.classList.add("key");
      btn.textContent = key;
      btn.id = `key-${key}`;
      if (key === "ENTER" || key === "⌫") btn.classList.add("key-wide");
      btn.addEventListener("click", () => handleKey(key));
      rowDiv.appendChild(btn);
    });
    keyboard.appendChild(rowDiv);
  });
}

/*----- tile updates -----*/
function updateCurrentRowTiles() {
  for (let c = 0; c < WORD_LENGTH; c++) {
    const tile = document.getElementById(`tile-${currentRow}-${c}`);
    const letter = currentGuess[c] || "";
    tile.textContent = letter;
    if (letter) {
      tile.classList.add("filled");
    } else {
      tile.classList.remove("filled");
    }
  }
}

/*----- guess evaluation -----*/
function evaluateGuess(guess, secret) {
  // returns array of { letter, state: 'correct'|'present'|'absent' }
  const result = Array(WORD_LENGTH).fill(null).map((_, i) => ({
    letter: guess[i],
    state: "absent",
  }));
  const secretCopy = secret.split("");
  const guessCopy = guess.split("");

  // first pass: correct (green)
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guessCopy[i] === secretCopy[i]) {
      result[i].state = "correct";
      secretCopy[i] = null;
      guessCopy[i] = null;
    }
  }
  // second pass: present (yellow)
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guessCopy[i] !== null) {
      const idx = secretCopy.indexOf(guessCopy[i]);
      if (idx !== -1) {
        result[i].state = "present";
        secretCopy[idx] = null;
      }
    }
  }
  return result;
}

function revealRow(result) {
  return new Promise((resolve) => {
    result.forEach((r, i) => {
      setTimeout(() => {
        const tile = document.getElementById(`tile-${currentRow}-${i}`);
        tile.classList.add("flip");
        setTimeout(() => {
          tile.dataset.state = r.state;
        }, 250);
        if (i === WORD_LENGTH - 1) {
          setTimeout(resolve, 600);
        }
      }, i * 120);
    });
  });
}

function updateKeyboard(result) {
  // priority: correct > present > absent
  const priority = { correct: 3, present: 2, absent: 1 };
  result.forEach(({ letter, state }) => {
    const key = document.getElementById(`key-${letter}`);
    if (!key) return;
    const currentState = key.dataset.state;
    if (!currentState || priority[state] > priority[currentState]) {
      key.dataset.state = state;
    }
  });
}

/*----- input handling -----*/
function handleKey(key) {
  if (gameOver) return;
  if (key === "⌫" || key === "Backspace") {
    if (currentGuess.length > 0) {
      currentGuess = currentGuess.slice(0, -1);
      updateCurrentRowTiles();
    }
  } else if (key === "ENTER" || key === "Enter") {
    submitGuess();
  } else if (/^[A-Z]$/.test(key) && currentGuess.length < WORD_LENGTH) {
    currentGuess += key;
    updateCurrentRowTiles();
    animateTilePop(currentRow, currentGuess.length - 1);
  }
}

function animateTilePop(row, col) {
  const tile = document.getElementById(`tile-${row}-${col}`);
  tile.classList.remove("pop");
  void tile.offsetWidth; // reflow to restart animation
  tile.classList.add("pop");
}

function shakeRow(row) {
  const rowEl = document.getElementById(`row-${row}`);
  rowEl.classList.remove("shake");
  void rowEl.offsetWidth;
  rowEl.classList.add("shake");
}

/*----- submit -----*/
async function submitGuess() {
  if (currentGuess.length < WORD_LENGTH) {
    shakeRow(currentRow);
    showToast("Not enough letters");
    return;
  }
  if (!validWords.includes(currentGuess)) {
    shakeRow(currentRow);
    showToast("Not in word list");
    return;
  }

  const result = evaluateGuess(currentGuess, secretWord);
  await revealRow(result);
  updateKeyboard(result);

  const won = result.every((r) => r.state === "correct");
  if (won) {
    gameOver = true;
    bounceRow(currentRow);
    setTimeout(() => {
      const msgs = ["Genius!", "Magnificent!", "Impressive!", "Splendid!", "Great!", "Phew!"];
      showToast(msgs[currentRow] || "Nice!", 2500);
      setTimeout(() => showGameOver(true), 1200);
    }, 400);
    return;
  }

  currentRow++;
  currentGuess = "";

  if (currentRow >= MAX_GUESSES) {
    gameOver = true;
    setTimeout(() => {
      showToast(secretWord, 3000);
      setTimeout(() => showGameOver(false), 1200);
    }, 300);
  }
}

function bounceRow(row) {
  for (let c = 0; c < WORD_LENGTH; c++) {
    setTimeout(() => {
      const tile = document.getElementById(`tile-${row}-${c}`);
      tile.classList.add("bounce");
    }, c * 100);
  }
}

/*----- toast notification -----*/
function showToast(msg, duration = 1200) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), duration);
}

/*----- game over modal -----*/
function showGameOver(won) {
  const modal = document.getElementById("modal");
  const modalTitle = document.getElementById("modal-title");
  const modalWord = document.getElementById("modal-word");
  const modalStats = document.getElementById("modal-stats");

  modalTitle.textContent = won ? "You got it! 🎉" : "Better luck next time";
  modalWord.textContent = `The word was: ${secretWord}`;
  modal.style.display = "flex";
}

document.getElementById("play-again-btn").addEventListener("click", () => {
  document.getElementById("modal").style.display = "none";
  startGame();
});

/*----- start/reset -----*/
function startGame() {
  currentGuess = "";
  currentRow = 0;
  gameOver = false;
  secretWord = pickRandomWord();
  buildBoard();
  // reset keyboard states
  document.querySelectorAll(".key").forEach((k) => delete k.dataset.state);
}

/*----- keyboard listener -----*/
document.addEventListener("keydown", (e) => {
  const key = e.key;
  if (key === "Backspace") {
    handleKey("Backspace");
  } else if (key === "Enter") {
    handleKey("Enter");
  } else if (/^[a-zA-Z]$/.test(key)) {
    handleKey(key.toUpperCase());
  }
});

/*----- init -----*/
document.addEventListener("DOMContentLoaded", () => {
  buildKeyboard();
  loadDictionary(() => {
    startGame();
  });
});

// ===================== EECS 493 Assignment 3 Starter Code =====================

// `defer` guarantees the document is parsed before this file runs, but it does
// not put us in strict mode the way a module would, so we opt in by hand.
"use strict";

// ==================================================================
// ============================= Elements ===========================
// ==================================================================

const game_board = document.querySelector("#game-board");

// TODO: ACCESS THE REST OF YOUR DOM ELEMENTS HERE
const main_menu = document.querySelector("#main-menu");
const tutorial = document.querySelector("#tutorial");
const settings = document.querySelector("#settings");

const play_button = document.querySelector("#play-button");
const settings_button = document.querySelector("#settings-button");

const volume_slider = document.querySelector("#volume");
const volume_value = document.querySelector("#volume-value");

const actual_game = document.querySelector("#actual-game");
const get_ready = document.querySelector("#get-ready");
const start_button = document.querySelector("#start-button");
const score_value = document.querySelector("#score-value");
const danger_value = document.querySelector("#danger-value");
const level_value = document.querySelector("#level-value");
const asteroid_template = document.querySelector("#asteroid-template");
const rocket_template = document.querySelector("#rocket-template");
const game_over = document.querySelector("#game-over");
const final_score = document.querySelector("#final-score");
const start_over_button = document.querySelector("#start-over-button");
const portal_template = document.querySelector("#portal-template");
const shield_template = document.querySelector("#shield-template");
const pause_button = document.querySelector("#pause-button");
const pause_menu = document.querySelector("#pause-menu");
const resume_button = document.querySelector("#resume-button");
const restart_button = document.querySelector("#restart-button");
const exit_button = document.querySelector("#exit-button");
const restart_confirmation =
  document.querySelector("#restart-confirmation");

const restart_yes_button =
  document.querySelector("#restart-yes-button");

const restart_no_button =
  document.querySelector("#restart-no-button");

const restarting_screen =
  document.querySelector("#restarting");

let game_running = false;
let rocket;
let rocket_x = 0;
let rocket_y = 0;
let rocket_movement;
let has_played = false;
let asteroid_spawner;
let score = 0;
let score_timer;
let portal = null;
let portal_spawner;
let portal_removal_timer;
let shield = null;
let shield_spawner;
let shield_removal_timer;
let has_shield = false;
let is_paused = false;

const asteroid_movements = new Set();

// ==================================================================
// ======================== Timing constants ========================
// ==================================================================

const TICK_MS = 15;              // how often each asteroid moves
const PLAYER_SPEED = 5;          // pixels per tick, at DESIGN_WIDTH
const PORTAL_EVERY = 6000;
const PORTAL_LASTS = 3000;
const SHIELD_EVERY = 9000;
const SHIELD_LASTS = 3000;

let asteroid_speed = 3;           // easy: 1, normal: 3, hard: 5

// TODO: ADD YOUR OWN CONSTANTS AND GAME STATE HERE

// ==================================================================
// ======================= The board's size =========================
// ==================================================================

// The speeds above are in pixels per tick at this board width. `scale` below
// adjusts them to whatever width the board actually has.
const DESIGN_WIDTH = 1280;

const board = { width: 0, height: 0, scale: 1 };

// Multiplying every speed by `scale` keeps an asteroid's trip across the board
// the same length of time whatever the window size, so the game is no harder on
// a small screen than on a large one.
//
// Call this once the gameplay screen is on screen. A hidden element measures as
// zero, so measuring too early leaves the board with no size.
function measure_board() {
  const size = game_board.getBoundingClientRect();
  board.width = size.width;
  board.height = size.height;
  board.scale = board.width / DESIGN_WIDTH;
}

window.addEventListener("resize", measure_board);

// ==================================================================
// ========================== The keyboard ==========================
// ==================================================================

const ARROW_KEYS = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};


// Which arrow keys are being held down right now. Reading this on a timer,
// rather than moving the rocket on each keydown, is what lets it keep moving
// while a key is held and travel diagonally when two are held at once.
const held = { left: false, right: false, up: false, down: false };

document.addEventListener("keydown", (event) => {
  if (event.key in ARROW_KEYS) {
    held[ARROW_KEYS[event.key]] = true;
    // Stop the arrow keys from scrolling the page while playing.
    event.preventDefault();
  }

  // TODO: HANDLE ANY OTHER KEYS YOU NEED HERE
  if (event.key === "Escape" && game_running && !is_paused) {
    pause_game();
  }
  
  if (event.code === "Space" && game_running && is_paused) {
    event.preventDefault();
    resume_game();
  }
});

document.addEventListener("keyup", (event) => {
  if (event.key in ARROW_KEYS) {
    held[ARROW_KEYS[event.key]] = false;
  }
});

// TODO: ADD MORE EVENT HANDLERS HERE
play_button.addEventListener("click", () => {
  if (game_running && is_paused) {
    play_button.textContent = "Play game!";
    show_screen(actual_game);
    pause_menu.hidden = false;
  } else if (has_played) {
    begin_game();
  } else {
    show_screen(tutorial);
  }
});

start_button.addEventListener("click", begin_game);

settings_button.addEventListener("click", () => {
  settings.showModal();
});

volume_slider.addEventListener("input", () => {
  volume_value.textContent = volume_slider.value;
});

start_over_button.addEventListener("click", () => {
  game_board.replaceChildren();
  rocket = null;
  held.left = false;
  held.right = false;
  held.up = false;
  held.down = false;

  play_button.textContent = "Play game!";
  show_screen(main_menu);
});

exit_button.addEventListener("click", () => {
  if (!game_running || !is_paused) {
    return;
  }

  play_button.textContent = "Resume game!";
  show_screen(main_menu);
});

pause_button.addEventListener("click", pause_game);
resume_button.addEventListener("click", resume_game);

restart_button.addEventListener("click", () => {
  if (!game_running || !is_paused) {
    return;
  }

  pause_menu.hidden = true;
  restart_confirmation.hidden = false;
});

restart_no_button.addEventListener("click", () => {
  restart_confirmation.hidden = true;
  pause_menu.hidden = false;
});

restart_yes_button.addEventListener("click", restart_game);

// ==================================================================
// ============================ Asteroids ===========================
// ==================================================================

// Provided for you. You should not need to change this class, but you are
// welcome to add methods to it.
class Asteroid {
  constructor() {
    // TODO: PUT THIS ASTEROID ON THE GAME BOARD, AND STORE ITS ELEMENT HERE.
    const copy = asteroid_template.content.cloneNode(true);
    this.element = copy.querySelector(".asteroid");
    game_board.appendChild(copy);

    // Where it is now, and the direction it travels in, as a unit vector.
    this.x = 0;
    this.y = 0;
    this.dx = 0;
    this.dy = 0;

    // Which edge it is heading for, and how far past that edge counts as gone.
    this.exit_axis = "x";
    this.exit_at = 0;
    this.exit_sign = "neg";

    this.place_on_edge();
  }

  // True once the asteroid has travelled past the far edge of the board.
  has_reached_end() {
    const position = this.exit_axis === "x" ? this.x : this.y;
    return this.exit_sign === "pos" ? position > this.exit_at : position < this.exit_at;
  }

  // Move one step along this asteroid's direction of travel.
  update_position() {
    const step = asteroid_speed * board.scale;
    this.x += this.dx * step;
    this.y += this.dy * step;
    this.element.style.left = `${this.x}px`;
    this.element.style.top = `${this.y}px`;
  }

  // Take this asteroid off the page.
  remove() {
    this.element.remove();
  }

  // Only called by the constructor. Starts the asteroid just off one of the four
  // edges, aimed at a random point on the far side.
  // REMARK: YOU DO NOT NEED TO KNOW HOW THIS METHOD WORKS.
  place_on_edge() {
    const margin = this.element.offsetWidth;
    const start = {
      x: random_between(0, board.width),
      y: random_between(0, board.height),
    };
    
    const target = {
      x: random_between(0, board.width),
      y: random_between(0, board.height),
    };

    const from_side = Math.floor(random_between(0, 4));

    if (from_side === 0) {          // from above, heading down
      this.x = start.x;
      this.y = -margin;
      this.exit_axis = "y";
      this.exit_at = board.height + margin;
      this.exit_sign = "pos";
    } else if (from_side === 1) {   // from below, heading up
      this.x = start.x;
      this.y = board.height + margin;
      this.exit_axis = "y";
      this.exit_at = -margin;
      this.exit_sign = "neg";
    } else if (from_side === 2) {   // from the left, heading right
      this.x = -margin;
      this.y = start.y;
      this.exit_axis = "x";
      this.exit_at = board.width + margin;
      this.exit_sign = "pos";
    } else {                       // from the right, heading left
      this.x = board.width + margin;
      this.y = start.y;
      this.exit_axis = "x";
      this.exit_at = -margin;
      this.exit_sign = "neg";
    }

    const aim_x = this.exit_axis === "x" ? this.exit_at : target.x;
    const aim_y = this.exit_axis === "y" ? this.exit_at : target.y;
    const run_x = aim_x - this.x;
    const run_y = aim_y - this.y;
    const distance = Math.sqrt(run_x * run_x + run_y * run_y);
    this.dx = run_x / distance;
    this.dy = run_y / distance;

    this.element.style.left = `${this.x}px`;
    this.element.style.top = `${this.y}px`;
  }
}

// Creates one asteroid and keeps it moving until it leaves the board.
// Call measure_board() before the first time you call this.
function spawn_asteroid() {
  if (!game_running || is_paused) {
    return;
  }

  const asteroid = new Asteroid();

  const movement = setInterval(() => {
    if (!game_running || is_paused) {
      return;
    }
    // HINT: this is where to check whether this asteroid has hit the rocket, and
    // whether the game is paused or over.

    asteroid.update_position();

    if (rocket && is_colliding(asteroid.element, rocket)) {
      if (has_shield) {
        has_shield = false;
        update_rocket_image();
    
        asteroid.remove();
        clearInterval(movement);
        asteroid_movements.delete(movement);
      } else {
        end_game();
      }
    
      return;
    }

    if (asteroid.has_reached_end()) {
      asteroid.remove();
      clearInterval(movement);
      asteroid_movements.delete(movement);
    }
  }, TICK_MS);

  asteroid_movements.add(movement);
}

// ==================================================================
// ======================== Utility functions =======================
// ==================================================================

// Are these two elements overlapping? getBoundingClientRect() gives each one's
// position on screen, so the two can be compared directly.
// Adapted from https://developer.mozilla.org/en-US/docs/Games/Techniques/2D_collision_detection
function is_colliding(first, second) {
  const a = first.getBoundingClientRect();
  const b = second.getBoundingClientRect();
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

// A random number between min and max.
function random_between(min, max) {
  return Math.random() * (max - min) + min;
}

// Keeps a value from going below min or above max.
function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

// TODO: ADD YOUR GAME FUNCTIONS HERE
function show_screen(screen) {
  main_menu.hidden = screen !== main_menu;
  tutorial.hidden = screen !== tutorial;
  actual_game.hidden = screen !== actual_game;
  game_over.hidden = screen !== game_over;
}

function begin_game() {
  const difficulty = document.querySelector('input[name="difficulty"]:checked').value;

  play_button.textContent = "Play game!";
  restart_confirmation.hidden = true;
  restarting_screen.hidden = true;

  asteroid_speed = {
    easy: 1,
    normal: 3,
    hard: 5
  }[difficulty];

  const asteroid_spawn_rate = {
    easy: 1000,
    normal: 800,
    hard: 600,
  } [difficulty];

  score = 0;
  score_value.textContent = score;
  level_value.textContent = "1";
  danger_value.textContent = {
    easy: "10",
    normal: "20",
    hard: "30",
  } [difficulty];


  has_played = true;
  has_shield = false;
  show_screen(actual_game);
  get_ready.hidden = false;
  game_board.hidden = true;
  is_paused = false;
  pause_menu.hidden = true;
  pause_button.hidden = true;

  setTimeout(() => {
    get_ready.hidden = true;
    game_board.hidden = false;
    pause_button.hidden = false;

    measure_board();
    game_running = true;

    clearInterval(score_timer);
    score_timer = setInterval(() => {
      if (game_running && !is_paused) {
        score += 40;
        score_value.textContent = score;
      }
    }, 500);

    clearInterval(shield_spawner);
    shield_spawner = setInterval(spawn_shield, SHIELD_EVERY);

    create_rocket();
    start_rocket_movement();

    spawn_asteroid();

    clearInterval(asteroid_spawner);
    asteroid_spawner = setInterval(spawn_asteroid, asteroid_spawn_rate);

    clearInterval(portal_spawner);
    portal_spawner = setInterval(spawn_portal, PORTAL_EVERY);

    
  }, 3000);
}

function create_rocket(){
  const copy = rocket_template.content.cloneNode(true);
  rocket = copy.querySelector("#rocket");
  game_board.appendChild(copy);

  rocket_x = (board.width - rocket.offsetWidth)/2;
  rocket_y = (board.height - rocket.offsetHeight)/2;

  update_rocket_position();
}

function update_rocket_position() {
  rocket.style.left = `${rocket_x}px`;
  rocket.style.top = `${rocket_y}px`;
}

function start_rocket_movement(){
  clearInterval(rocket_movement);

  rocket_movement = setInterval(() => {
    if (!game_running || is_paused) {
      return;
    }
    const step = PLAYER_SPEED * board.scale;
    
    if(held.left) rocket_x -= step;
    if(held.right) rocket_x += step;
    if(held.up) rocket_y -= step;
    if(held.down) rocket_y += step;

    rocket_x = clamp(rocket_x, 0, board.width - rocket.offsetWidth);
    rocket_y = clamp(rocket_y, 0, board.height - rocket.offsetHeight);

    update_rocket_image();
    update_rocket_position();
    if (portal && is_colliding(rocket, portal)) {
      collect_portal();
    }
    if (shield && is_colliding(rocket, shield)) {
      collect_shield();
    }
  }, TICK_MS);
}

function update_rocket_image() {
  const image = rocket.querySelector("img");
  const prefix = has_shield ? "player_shielded" : "player";

  if (held.left) {
    image.src = `src/player/${prefix}_left.gif`;
  } else if (held.right) {
    image.src = `src/player/${prefix}_right.gif`;
  } else if (held.up) {
    image.src = `src/player/${prefix}_up.gif`;
  } else if (held.down) {
    image.src = `src/player/${prefix}_down.gif`;
  } else {
    image.src = `src/player/${prefix}.gif`;
  }
}

function end_game() {
  if (!game_running) {
    return;
  }

  game_running = false;
  is_paused = false;
  pause_menu.hidden = true;
  pause_button.hidden = true;

  clearInterval(rocket_movement);
  clearInterval(asteroid_spawner);
  clearInterval(score_timer);
  clearInterval(shield_spawner);
  clearTimeout(shield_removal_timer);

  asteroid_movements.forEach((movement) => {
    clearInterval(movement);
  });

  asteroid_movements.clear();

  const rocket_image = rocket.querySelector("img");
  rocket_image.src = "src/player/player_touched.gif";

  const die_sound = new Audio("src/audio/die.mp3");
  die_sound.volume = Number(volume_slider.value)/100;
  die_sound.play();

  final_score.textContent = score;

  setTimeout(() => {
    remove_portal();
    remove_shield();
    show_screen(game_over);
  }, 2000);

  clearInterval(portal_spawner);
  clearTimeout(portal_removal_timer);
}

function spawn_portal() {
  if (!game_running || is_paused) {
    return;
  }

  remove_portal();

  const copy = portal_template.content.cloneNode(true);
  portal = copy.querySelector(".portal");
  game_board.appendChild(copy);

  const max_x = board.width - portal.offsetWidth;
  const max_y = board.height - portal.offsetHeight;

  portal.style.left = `${random_between(0, max_x)}px`;
  portal.style.top = `${random_between(0, max_y)}px`;

  portal_removal_timer = setTimeout(remove_portal, PORTAL_LASTS);
}

function remove_portal() {
  clearTimeout(portal_removal_timer);

  if (portal) {
    portal.remove();
    portal = null;
  }
}

function collect_portal() {
  remove_portal();

  level_value.textContent = Number(level_value.textContent) + 1;
  danger_value.textContent = Number(danger_value.textContent) + 2;
  asteroid_speed += 0.2;

  const collect_sound = new Audio("src/audio/collect.mp3");
  collect_sound.volume = Number(volume_slider.value) / 100;
  collect_sound.play();
}

function spawn_shield() {
  if (!game_running || is_paused) {
    return;
  }

  remove_shield();

  const copy = shield_template.content.cloneNode(true);
  shield = copy.querySelector(".shield");
  game_board.appendChild(copy);

  const max_x = board.width - shield.offsetWidth;
  const max_y = board.height - shield.offsetHeight;

  shield.style.left = `${random_between(0, max_x)}px`;
  shield.style.top = `${random_between(0, max_y)}px`;

  shield_removal_timer = setTimeout(remove_shield, SHIELD_LASTS);
}

function remove_shield() {
  clearTimeout(shield_removal_timer);

  if (shield) {
    shield.remove();
    shield = null;
  }
}

function collect_shield() {
  remove_shield();
  has_shield = true;
  update_rocket_image();

  const collect_sound = new Audio("src/audio/collect.mp3");
  collect_sound.volume = Number(volume_slider.value) / 100;
  collect_sound.play();
}

function pause_game() {
  if (!game_running || is_paused) {
    return;
  }

  is_paused = true;
  pause_menu.hidden = false;
}

function resume_game() {
  if (!game_running || !is_paused) {
    return;
  }

  is_paused = false;
  pause_menu.hidden = true;
}

function clear_current_game() {
  game_running = false;
  is_paused = false;

  clearInterval(rocket_movement);
  clearInterval(asteroid_spawner);
  clearInterval(score_timer);
  clearInterval(portal_spawner);
  clearInterval(shield_spawner);

  clearTimeout(portal_removal_timer);
  clearTimeout(shield_removal_timer);

  asteroid_movements.forEach((movement) => {
    clearInterval(movement);
  });

  asteroid_movements.clear();

  remove_portal();
  remove_shield();

  game_board.replaceChildren();
  rocket = null;

  held.left = false;
  held.right = false;
  held.up = false;
  held.down = false;

  pause_button.hidden = true;
  pause_menu.hidden = true;
}

function restart_game() {
  restart_confirmation.hidden = true;

  clear_current_game();

  restarting_screen.hidden = false;

  setTimeout(() => {
    restarting_screen.hidden = true;
    begin_game();
  }, 3000);
}
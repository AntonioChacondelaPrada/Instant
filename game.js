const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const statusText = document.getElementById("statusText");
const statsText = document.getElementById("statsText");
const restartBtn = document.getElementById("restartBtn");

const WORLD_MAP = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1],
  [1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
];

const mapWidth = WORLD_MAP[0].length;
const mapHeight = WORLD_MAP.length;

const player = {
  x: 2.5,
  y: 2.5,
  angle: 0,
  health: 100,
  radius: 0.22,
  shootCooldown: 0
};

const enemy = {
  x: 9.5,
  y: 7.5,
  angle: Math.PI,
  health: 100,
  radius: 0.22,
  shootCooldown: 0
};

const state = {
  keys: {},
  gameOver: false,
  winner: "",
  lastTime: performance.now(),
  pointerLocked: false
};

const FOV = Math.PI / 3;
const HALF_FOV = FOV / 2;
const RAY_COUNT = canvas.width;
const MAX_DEPTH = 20;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeAngle(a) {
  while (a < -Math.PI) {
    a += Math.PI * 2;
  }
  while (a > Math.PI) {
    a -= Math.PI * 2;
  }
  return a;
}

function isWall(x, y) {
  const mx = Math.floor(x);
  const my = Math.floor(y);
  if (mx < 0 || my < 0 || mx >= mapWidth || my >= mapHeight) {
    return true;
  }
  return WORLD_MAP[my][mx] === 1;
}

function moveEntity(entity, dx, dy) {
  const nextX = entity.x + dx;
  const nextY = entity.y + dy;

  if (!isWall(nextX, entity.y)) {
    entity.x = nextX;
  }
  if (!isWall(entity.x, nextY)) {
    entity.y = nextY;
  }
}

function castRay(originX, originY, angle) {
  const step = 0.02;
  let distance = 0;

  while (distance < MAX_DEPTH) {
    const testX = originX + Math.cos(angle) * distance;
    const testY = originY + Math.sin(angle) * distance;
    if (isWall(testX, testY)) {
      return distance;
    }
    distance += step;
  }

  return MAX_DEPTH;
}

function hasLineOfSight(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const distance = Math.hypot(dx, dy);
  const steps = Math.ceil(distance / 0.06);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const sx = x1 + dx * t;
    const sy = y1 + dy * t;
    if (isWall(sx, sy)) {
      return false;
    }
  }
  return true;
}

function drawWorld() {
  const width = canvas.width;
  const height = canvas.height;

  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(0, 0, width, height / 2);
  ctx.fillStyle = "#2a2a2a";
  ctx.fillRect(0, height / 2, width, height / 2);

  for (let x = 0; x < RAY_COUNT; x += 1) {
    const rayScreenX = x / RAY_COUNT;
    const rayAngle = player.angle - HALF_FOV + rayScreenX * FOV;
    const rayDistance = castRay(player.x, player.y, rayAngle);
    const correctedDistance = rayDistance * Math.cos(rayAngle - player.angle);

    const wallHeight = clamp((height * 0.9) / (correctedDistance + 0.001), 0, height);
    const shade = clamp(255 - correctedDistance * 24, 20, 255);
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;
    ctx.fillRect(x, (height - wallHeight) / 2, 1, wallHeight);
  }
}

function drawEnemySprite() {
  if (enemy.health <= 0) {
    return;
  }

  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  const distance = Math.hypot(dx, dy);
  const angleToEnemy = Math.atan2(dy, dx);
  const relativeAngle = normalizeAngle(angleToEnemy - player.angle);

  if (Math.abs(relativeAngle) > HALF_FOV + 0.2) {
    return;
  }
  if (!hasLineOfSight(player.x, player.y, enemy.x, enemy.y)) {
    return;
  }

  const screenX = (0.5 + relativeAngle / FOV) * canvas.width;
  const size = clamp((canvas.height * 0.95) / (distance + 0.1), 10, canvas.height * 0.9);
  const y = canvas.height / 2 - size / 2;
  const x = screenX - size / 2;

  const glow = clamp(255 - distance * 20, 60, 255);
  ctx.fillStyle = `rgb(255, ${glow * 0.4}, ${glow * 0.4})`;
  ctx.fillRect(x, y, size, size);

  ctx.fillStyle = "#240000";
  ctx.fillRect(x + size * 0.2, y + size * 0.25, size * 0.2, size * 0.2);
  ctx.fillRect(x + size * 0.6, y + size * 0.25, size * 0.2, size * 0.2);
}

function drawCrosshair() {
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy);
  ctx.lineTo(cx + 10, cy);
  ctx.moveTo(cx, cy - 10);
  ctx.lineTo(cx, cy + 10);
  ctx.stroke();
}

function playerShoot() {
  if (state.gameOver || player.shootCooldown > 0 || enemy.health <= 0) {
    return;
  }

  player.shootCooldown = 0.35;
  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  const dist = Math.hypot(dx, dy);
  const angleToEnemy = Math.atan2(dy, dx);
  const relativeAngle = normalizeAngle(angleToEnemy - player.angle);

  const inFront = Math.abs(relativeAngle) < 0.1;
  const inRange = dist < 8;
  const visible = hasLineOfSight(player.x, player.y, enemy.x, enemy.y);

  if (inFront && inRange && visible) {
    enemy.health = clamp(enemy.health - 35, 0, 100);
    statusText.textContent = "Direct hit!";
    if (enemy.health <= 0) {
      state.gameOver = true;
      state.winner = "You win!";
    }
  } else {
    statusText.textContent = "Missed shot.";
  }
}

function enemyShoot() {
  if (state.gameOver || enemy.shootCooldown > 0 || enemy.health <= 0) {
    return;
  }

  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 7.5 || !hasLineOfSight(enemy.x, enemy.y, player.x, player.y)) {
    return;
  }

  const enemyToPlayerAngle = Math.atan2(dy, dx);
  const aimError = Math.abs(normalizeAngle(enemyToPlayerAngle - enemy.angle));
  enemy.shootCooldown = 0.75;

  if (aimError < 0.3) {
    player.health = clamp(player.health - 14, 0, 100);
    statusText.textContent = "You are hit!";
    if (player.health <= 0) {
      state.gameOver = true;
      state.winner = "Enemy wins!";
    }
  }
}

function updateEnemy(delta) {
  if (enemy.health <= 0 || state.gameOver) {
    return;
  }

  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  const targetAngle = Math.atan2(dy, dx);
  let angleDiff = normalizeAngle(targetAngle - enemy.angle);

  const turnSpeed = 1.8;
  angleDiff = clamp(angleDiff, -turnSpeed * delta, turnSpeed * delta);
  enemy.angle = normalizeAngle(enemy.angle + angleDiff);

  const desiredDist = 4.5;
  const moveSpeed = 1.25;
  if (dist > desiredDist) {
    const step = moveSpeed * delta;
    moveEntity(enemy, Math.cos(enemy.angle) * step, Math.sin(enemy.angle) * step);
  } else if (dist < 3) {
    const step = moveSpeed * delta * 0.7;
    moveEntity(enemy, -Math.cos(enemy.angle) * step, -Math.sin(enemy.angle) * step);
  } else {
    const strafe = Math.sin(performance.now() * 0.002) * moveSpeed * 0.35 * delta;
    moveEntity(enemy, Math.cos(enemy.angle + Math.PI / 2) * strafe, Math.sin(enemy.angle + Math.PI / 2) * strafe);
  }

  enemyShoot();
}

function updatePlayer(delta) {
  if (state.gameOver) {
    return;
  }

  const moveSpeed = 2.1;
  const strafeSpeed = 1.8;

  const dirX = Math.cos(player.angle);
  const dirY = Math.sin(player.angle);
  const rightX = Math.cos(player.angle + Math.PI / 2);
  const rightY = Math.sin(player.angle + Math.PI / 2);

  if (state.keys.KeyW) {
    moveEntity(player, dirX * moveSpeed * delta, dirY * moveSpeed * delta);
  }
  if (state.keys.KeyS) {
    moveEntity(player, -dirX * moveSpeed * delta, -dirY * moveSpeed * delta);
  }
  if (state.keys.KeyA) {
    moveEntity(player, -rightX * strafeSpeed * delta, -rightY * strafeSpeed * delta);
  }
  if (state.keys.KeyD) {
    moveEntity(player, rightX * strafeSpeed * delta, rightY * strafeSpeed * delta);
  }
}

function updateHUD() {
  if (state.gameOver) {
    statusText.textContent = state.winner;
  }
  statsText.textContent = `Health: ${Math.round(player.health)} | Enemy: ${Math.round(enemy.health)}`;
}

function getInputAction(event) {
  const code = event.code || "";

  if (["KeyW", "KeyA", "KeyS", "KeyD"].includes(code)) {
    return code;
  }

  return null;
}

function gameLoop(now) {
  const delta = clamp((now - state.lastTime) / 1000, 0, 0.05);
  state.lastTime = now;

  player.shootCooldown = Math.max(0, player.shootCooldown - delta);
  enemy.shootCooldown = Math.max(0, enemy.shootCooldown - delta);

  updatePlayer(delta);
  updateEnemy(delta);

  drawWorld();
  drawEnemySprite();
  drawCrosshair();
  updateHUD();

  requestAnimationFrame(gameLoop);
}

function resetGame() {
  player.x = 2.5;
  player.y = 2.5;
  player.angle = 0;
  player.health = 100;
  player.shootCooldown = 0;

  enemy.x = 9.5;
  enemy.y = 7.5;
  enemy.angle = Math.PI;
  enemy.health = 100;
  enemy.shootCooldown = 0;

  state.gameOver = false;
  state.winner = "";
  statusText.textContent = "Click the game view to lock mouse.";
  updateHUD();
}

window.addEventListener("keydown", (event) => {
  const action = getInputAction(event);
  if (!action) {
    return;
  }

  event.preventDefault();
  state.keys[action] = true;
});

window.addEventListener("keyup", (event) => {
  const action = getInputAction(event);
  if (!action) {
    return;
  }
  state.keys[action] = false;
});

canvas.addEventListener("click", () => {
  if (document.pointerLockElement !== canvas) {
    canvas.requestPointerLock();
  }
});

document.addEventListener("pointerlockchange", () => {
  state.pointerLocked = document.pointerLockElement === canvas;
  if (state.pointerLocked) {
    statusText.textContent = "Pointer locked: aim with mouse, left click to fire.";
  } else if (!state.gameOver) {
    statusText.textContent = "Click the game view to lock mouse.";
  }
});

document.addEventListener("mousemove", (event) => {
  if (!state.pointerLocked || state.gameOver) {
    return;
  }
  const lookSensitivity = 0.0025;
  player.angle = normalizeAngle(player.angle + event.movementX * lookSensitivity);
});

document.addEventListener("mousedown", (event) => {
  if (event.button !== 0) {
    return;
  }

  if (!state.pointerLocked) {
    if (canvas.contains(event.target)) {
      canvas.requestPointerLock();
    }
    return;
  }

  playerShoot();
});

restartBtn.addEventListener("click", resetGame);

resetGame();
requestAnimationFrame((time) => {
  state.lastTime = time;
  gameLoop(time);
});

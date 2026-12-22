"use strict";

/* 注意力游戏 · 清醒挑战
   玩法：颜色干扰（Stroop）+ 极速心算 + 舒尔特方格
   目的：用视觉冲突和限时判断把大脑打醒，提高专注度。 */

var COLORS = [
  { name: "红", css: "#ff3860" },
  { name: "蓝", css: "#00b4ff" },
  { name: "绿", css: "#2ee66b" },
  { name: "黄", css: "#ffd60a" },
  { name: "紫", css: "#b388ff" }
];

var DIFFICULTY = {
  easy:   { label: "简单", startMs: 5200, minMs: 2600, stepMs: 60 },
  normal: { label: "普通", startMs: 3800, minMs: 1700, stepMs: 80 },
  hell:   { label: "地狱", startMs: 2600, minMs: 1100, stepMs: 90 }
};

var MODE_LABEL = {
  challenge: "清醒挑战",
  stroop: "颜色干扰",
  math: "极速心算",
  schulte: "舒尔特方格"
};

var state = {
  difficulty: "normal",
  mode: "challenge",
  score: 0,
  lives: 3,
  combo: 0,
  bestCombo: 0,
  answered: 0,
  correct: 0,
  reactionTotalMs: 0,
  question: null,
  questionStartedAt: 0,
  questionLimitMs: 0,
  timerId: null,
  locked: false,
  schulteSize: 5,
  schulteNext: 1,
  schulteMistakes: 0,
  schulteStartedAt: 0,
  schulteTimerId: null
};

function $(id) { return document.getElementById(id); }

function shuffle(list) {
  var a = list.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function showScreen(name) {
  ["homeScreen", "gameScreen", "schulteScreen", "resultScreen"].forEach(function (id) {
    $(id).classList.toggle("hidden", id !== name);
  });
}

/* ---------- 战绩（保存在浏览器本地） ---------- */

function loadRecords() {
  try {
    var raw = localStorage.getItem("attentionGameRecordsV1");
    if (raw) return JSON.parse(raw);
  } catch (e) { /* 本地文件或隐私模式下可能不可用，忽略 */ }
  return { best: {}, history: [] };
}

function saveRecord(mode, score, awakeIndex) {
  var records = loadRecords();
  if (!records.best[mode] || score > records.best[mode]) records.best[mode] = score;
  records.history.unshift({
    mode: mode, score: score, awakeIndex: awakeIndex,
    at: new Date().toLocaleString("zh-CN")
  });
  records.history = records.history.slice(0, 10);
  try { localStorage.setItem("attentionGameRecordsV1", JSON.stringify(records)); } catch (e) {}
  renderRecords();
}

function renderRecords() {
  var records = loadRecords();
  var box = $("recordsBox");
  var modes = Object.keys(records.best);
  if (!modes.length) {
    box.textContent = "还没有记录，打一局试试。";
    return;
  }
  var html = modes.map(function (mode) {
    return MODE_LABEL[mode] + "最高分 <b>" + records.best[mode] + "</b>";
  }).join("　·　");
  if (records.history.length) {
    html += "<br>最近一局：" + MODE_LABEL[records.history[0].mode] +
      "，" + records.history[0].score + " 分，清醒指数 " + records.history[0].awakeIndex +
      "（" + records.history[0].at + "）";
  }
  box.innerHTML = html;
}

/* ---------- 出题 ---------- */

function makeStroopQuestion() {
  var word = COLORS[randomInt(0, COLORS.length - 1)];
  var ink = COLORS[randomInt(0, COLORS.length - 1)];
  while (ink.name === word.name) ink = COLORS[randomInt(0, COLORS.length - 1)];
  return {
    type: "stroop",
    prompt: "不要读字，只点<b>文字的颜色</b>",
    html: '<div class="stroop-word" style="color:' + ink.css + '">' + word.name + "</div>",
    choices: shuffle(COLORS.map(function (c) { return c.name; })).slice(0, 4),
    answer: ink.name,
    explain: "文字的颜色是「" + ink.name + "」"
  };
}

function makeMathQuestion() {
  var ops = ["+", "-", "×"];
  var op = ops[randomInt(0, ops.length - 1)];
  var a, b, answer;
  if (op === "+") { a = randomInt(13, 89); b = randomInt(13, 89); answer = a + b; }
  else if (op === "-") { a = randomInt(31, 99); b = randomInt(11, a - 5); answer = a - b; }
  else { a = randomInt(3, 12); b = randomInt(3, 9); answer = a * b; }

  var choices = [answer];
  while (choices.length < 4) {
    var fake = answer + randomInt(-12, 12);
    if (fake !== answer && fake >= 0 && choices.indexOf(fake) === -1) choices.push(fake);
  }
  return {
    type: "math",
    prompt: "算出结果，选对的那个",
    html: '<div class="math-question">' + a + " " + op + " " + b + " = ?</div>",
    choices: shuffle(choices).map(String),
    answer: String(answer),
    explain: a + " " + op + " " + b + " = " + answer
  };
}

function makeQuestion() {
  if (state.mode === "stroop") return makeStroopQuestion();
  if (state.mode === "math") return makeMathQuestion();
  return Math.random() < 0.5 ? makeStroopQuestion() : makeMathQuestion();
}

/* ---------- 主玩法 ---------- */

function currentLimitMs() {
  var d = DIFFICULTY[state.difficulty];
  return Math.max(d.minMs, d.startMs - state.answered * d.stepMs);
}

function renderStats() {
  $("scoreStat").textContent = state.score;
  $("livesStat").textContent = state.lives > 0 ? "♥".repeat(state.lives) : "—";
  $("comboStat").textContent = state.combo;
  $("countStat").textContent = state.answered;
}

function startGame(mode) {
  state.mode = mode;
  state.score = 0;
  state.lives = 3;
  state.combo = 0;
  state.bestCombo = 0;
  state.answered = 0;
  state.correct = 0;
  state.reactionTotalMs = 0;
  showScreen("gameScreen");
  nextQuestion();
}

function nextQuestion() {
  clearInterval(state.timerId);
  state.locked = false;
  state.question = makeQuestion();
  if (state.question.choices.indexOf(state.question.answer) === -1) {
    state.question.choices[0] = state.question.answer;
    state.question.choices = shuffle(state.question.choices);
  }
  state.questionLimitMs = currentLimitMs();
  state.questionStartedAt = Date.now();

  $("promptText").innerHTML = state.question.prompt;
  $("questionBox").innerHTML = state.question.html;
  $("feedbackText").textContent = "";
  $("feedbackText").className = "feedback";
  $("app").classList.remove("flash-bad", "shake");

  var box = $("choicesBox");
  box.innerHTML = "";
  state.question.choices.forEach(function (choice) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice";
    btn.textContent = choice;
    btn.addEventListener("click", function () { answer(choice, btn); });
    box.appendChild(btn);
  });

  renderStats();
  updateTimerBar();
  state.timerId = setInterval(function () {
    var left = state.questionLimitMs - (Date.now() - state.questionStartedAt);
    updateTimerBar(left);
    if (left <= 0) answer(null, null);
  }, 50);
}

function updateTimerBar(leftMs) {
  var left = typeof leftMs === "number"
    ? leftMs
    : state.questionLimitMs - (Date.now() - state.questionStartedAt);
  var pct = Math.max(0, Math.min(100, left / state.questionLimitMs * 100));
  $("timerBar").style.width = pct + "%";
}

function answer(choice, btn) {
  if (state.locked || !state.question) return;
  state.locked = true;
  clearInterval(state.timerId);

  var reactionMs = Date.now() - state.questionStartedAt;
  var isCorrect = choice === state.question.answer;
  state.answered += 1;

  var buttons = $("choicesBox").querySelectorAll(".choice");
  buttons.forEach(function (b) {
    if (b.textContent === state.question.answer) b.classList.add("correct");
  });

  var feedback = $("feedbackText");
  if (isCorrect) {
    state.correct += 1;
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    state.reactionTotalMs += reactionMs;
    var speedBonus = Math.round(Math.max(0, state.questionLimitMs - reactionMs) / 40);
    var gained = 100 + speedBonus + (state.combo - 1) * 20;
    state.score += gained;
    feedback.textContent = "答对了 +" + gained + (state.combo >= 3 ? "，连击 x" + state.combo + "！" : "");
    feedback.className = "feedback ok";
  } else {
    state.combo = 0;
    state.lives -= 1;
    if (btn) btn.classList.add("wrong");
    feedback.textContent = (choice === null ? "超时了！" : "不对！") + state.question.explain;
    feedback.className = "feedback bad";
    $("app").classList.add("flash-bad");
    $("app").classList.remove("shake");
    void $("app").offsetWidth; /* 重新触发震屏动画 */
    $("app").classList.add("shake");
    if (navigator.vibrate) navigator.vibrate(120);
  }

  renderStats();
  setTimeout(function () {
    if (state.lives <= 0) finishGame();
    else nextQuestion();
  }, isCorrect ? 450 : 1100);
}

function awakeIndexFrom(accuracy, avgReactionMs) {
  var speedScore = avgReactionMs > 0
    ? Math.max(0, Math.min(100, 130 - avgReactionMs / 35))
    : 40;
  return Math.round(accuracy * 0.65 + speedScore * 0.35);
}

function finishGame() {
  clearInterval(state.timerId);
  var accuracy = state.answered ? Math.round(state.correct / state.answered * 100) : 0;
  var avgReaction = state.correct ? state.reactionTotalMs / state.correct : 0;
  var index = awakeIndexFrom(accuracy, avgReaction);
  showResult(state.score, accuracy, state.bestCombo, index);
  saveRecord(state.mode, state.score, index);
}

function showResult(score, accuracy, bestCombo, index) {
  showScreen("resultScreen");
  $("awakeIndex").textContent = index;
  $("resultScore").textContent = score;
  $("resultAccuracy").textContent = accuracy + "%";
  $("resultCombo").textContent = bestCombo;
  var comment;
  if (index >= 90) comment = "大脑全速运转，瞌睡虫已经被打跑了。";
  else if (index >= 75) comment = "很清醒，专注度在线，继续保持。";
  else if (index >= 55) comment = "醒了一大半，再打一局把状态拉满。";
  else comment = "还有点迷糊，站起来活动一下，再来一局。";
  $("resultComment").textContent = comment;
}

/* ---------- 舒尔特方格 ---------- */

function startSchulte() {
  state.mode = "schulte";
  showScreen("schulteScreen");
  buildSchulte();
}

function buildSchulte() {
  clearInterval(state.schulteTimerId);
  var size = state.schulteSize;
  var total = size * size;
  state.schulteNext = 1;
  state.schulteMistakes = 0;
  state.schulteStartedAt = 0;
  $("schulteNext").textContent = "1";
  $("schulteTime").textContent = "0.0 秒";
  $("schulteMistakes").textContent = "0";

  var grid = $("schulteGrid");
  grid.style.gridTemplateColumns = "repeat(" + size + ", 1fr)";
  grid.innerHTML = "";
  shuffle(Array.from({ length: total }, function (_, i) { return i + 1; }))
    .forEach(function (value) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "schulte-cell";
      btn.textContent = value;
      btn.addEventListener("click", function () { clickSchulte(value, btn); });
      grid.appendChild(btn);
    });
}

function clickSchulte(value, btn) {
  if (!state.schulteStartedAt) {
    state.schulteStartedAt = Date.now();
    state.schulteTimerId = setInterval(function () {
      $("schulteTime").textContent =
        ((Date.now() - state.schulteStartedAt) / 1000).toFixed(1) + " 秒";
    }, 100);
  }
  if (value === state.schulteNext) {
    btn.classList.add("done");
    btn.classList.remove("wrong");
    state.schulteNext += 1;
    $("schulteNext").textContent =
      state.schulteNext > state.schulteSize * state.schulteSize ? "完成" : state.schulteNext;
    if (state.schulteNext > state.schulteSize * state.schulteSize) finishSchulte();
  } else {
    state.schulteMistakes += 1;
    $("schulteMistakes").textContent = state.schulteMistakes;
    btn.classList.add("wrong");
  }
}

function finishSchulte() {
  clearInterval(state.schulteTimerId);
  var seconds = (Date.now() - state.schulteStartedAt) / 1000;
  var total = state.schulteSize * state.schulteSize;
  var score = Math.max(100, Math.round(total * 60 - seconds * 12 - state.schulteMistakes * 30));
  var accuracy = Math.round(total / (total + state.schulteMistakes) * 100);
  var index = awakeIndexFrom(accuracy, seconds * 1000 / total);
  showResult(score, accuracy, total, index);
  $("resultComment").textContent =
    state.schulteSize + "×" + state.schulteSize + " 方格用时 " + seconds.toFixed(1) +
    " 秒，点错 " + state.schulteMistakes + " 次。" + $("resultComment").textContent;
  saveRecord("schulte", score, index);
}

/* ---------- 事件绑定 ---------- */

function goHome() {
  clearInterval(state.timerId);
  clearInterval(state.schulteTimerId);
  $("app").classList.remove("flash-bad", "shake");
  renderRecords();
  showScreen("homeScreen");
}

document.querySelectorAll("[data-difficulty]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    state.difficulty = btn.getAttribute("data-difficulty");
    document.querySelectorAll("[data-difficulty]").forEach(function (b) {
      b.classList.toggle("active", b === btn);
    });
  });
});

document.querySelectorAll("[data-size]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    state.schulteSize = Number(btn.getAttribute("data-size"));
    document.querySelectorAll("[data-size]").forEach(function (b) {
      b.classList.toggle("active", b === btn);
    });
    buildSchulte();
  });
});

$("startChallenge").addEventListener("click", function () { startGame("challenge"); });
$("startStroop").addEventListener("click", function () { startGame("stroop"); });
$("startMath").addEventListener("click", function () { startGame("math"); });
$("startSchulte").addEventListener("click", startSchulte);
$("quitBtn").addEventListener("click", goHome);
$("schulteQuitBtn").addEventListener("click", goHome);
$("homeBtn").addEventListener("click", goHome);
$("resultHomeBtn").addEventListener("click", goHome);
$("againBtn").addEventListener("click", function () {
  if (state.mode === "schulte") startSchulte();
  else startGame(state.mode);
});

renderRecords();

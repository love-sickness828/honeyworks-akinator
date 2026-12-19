const DATA_URL = "data/songs.csv";
const META_COLUMNS = new Set(["曲名", "歌唱者", "公開年", "説明", "画像URL"]);
const ANSWERS = ["yes", "no", "unknown", "unsure"];

let songs = [];
let questions = [];
let history = [];
let currentQuestion = null;
let guesses = [];
let guessIndex = 0;
let questionNumber = 0;
let currentCandidates = [];

const $ = (id) => document.getElementById(id);
const screens = ["start-screen", "game-screen", "result-screen", "empty-screen"];

function showScreen(id) {
  screens.forEach((screen) => $(screen).classList.toggle("hidden", screen !== id));
}

function parseCSV(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], next = text[i + 1];
    if (quoted) {
      if (c === '"' && next === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (field.length || row.length) { row.push(field.replace(/\r$/, "")); rows.push(row); }
  if (!rows.length) return [];
  const headers = rows.shift().map((h) => h.trim());
  return rows.filter((r) => r.some((v) => v.trim() !== "")).map((r) => {
    const item = {};
    headers.forEach((h, i) => item[h] = (r[i] ?? "").trim());
    return item;
  });
}

function isYes(value) { return ["1", "yes", "true", "はい", "○"].includes(String(value).toLowerCase()); }
function isNo(value) { return ["0", "no", "false", "いいえ", "×"].includes(String(value).toLowerCase()); }
function getFeatureValue(song, key) {
  const value = song[key];
  if (isYes(value)) return true;
  if (isNo(value)) return false;
  return null;
}

async function loadSongs() {
  try {
    const response = await fetch(`${DATA_URL}?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error("CSV could not be loaded");
    songs = parseCSV(await response.text()).filter((s) => s["曲名"]);
    questions = songs.length ? Object.keys(songs[0]).filter((k) => !META_COLUMNS.has(k)) : [];
    $("data-status").textContent = songs.length ? `${songs.length} 曲を登録済み` : "曲データがまだ登録されていません";
    $("start-button").disabled = songs.length === 0;
    $("start-button").style.opacity = songs.length ? "1" : ".5";
    return songs.length > 0;
  } catch (error) {
    $("data-status").textContent = "曲データを読み込めませんでした。CSVの配置を確認してください。";
    $("start-button").disabled = true;
    return false;
  }
}

function calculateRanking(pool = songs, answers = history) {
  return pool.map((song) => {
    let matched = 0, compared = 0;
    let weightedMatch = 0, totalWeight = 0;
    answers.forEach((entry) => {
      if (entry.answer !== "yes" && entry.answer !== "no") return;
      const value = getFeatureValue(song, entry.key);
      if (value === null) return;
      const weight = entry.weight || 1;
      compared++;
      totalWeight += weight;
      if ((entry.answer === "yes") === value) { matched++; weightedMatch += weight; }
    });
    return { song, score: totalWeight ? weightedMatch / totalWeight : 0.5, matched, compared };
  }).sort((a, b) => b.score - a.score || b.compared - a.compared);
}

function chooseQuestion(pool) {
  let best = null, bestInfo = 0;
  for (const key of questions) {
    if (history.some((h) => h.key === key)) continue;
    const known = pool.map((s) => getFeatureValue(s, key)).filter((v) => v !== null);
    if (known.length < 2) continue;
    const yesCount = known.filter(Boolean).length;
    const p = yesCount / known.length;
    const entropy = -(p ? p * Math.log2(p) : 0) - (p < 1 ? (1-p) * Math.log2(1-p) : 0);
    const coverage = known.length / Math.max(pool.length, 1);
    const info = entropy * coverage;
    if (info > bestInfo) { bestInfo = info; best = { key, weight: info }; }
  }
  return best;
}

function updateQuestionScreen() {
  if (currentCandidates.length <= 1) return showGuesses();
  const next = chooseQuestion(currentCandidates);
  if (!next) return showGuesses();
  currentQuestion = next;
  questionNumber++;
  $("question-count").textContent = `QUESTION ${String(questionNumber).padStart(2, "0")}`;
  $("remaining-count").textContent = `候補 ${currentCandidates.length} 曲`;
  $("progress-fill").style.width = `${Math.min(questionNumber * 8, 92)}%`;
  $("question-text").textContent = `「${next.key}」に当てはまりますか？`;
  $("back-button").disabled = history.length === 0;
  $("back-button").style.opacity = history.length ? "1" : ".35";
}

function answerQuestion(answer) {
  if (!currentQuestion) return;
  if (answer === "yes" || answer === "no") {
    history.push({ key: currentQuestion.key, answer, weight: currentQuestion.weight });
    const narrowed = currentCandidates.filter((song) => {
      const value = getFeatureValue(song, currentQuestion.key);
      return value === null || value === (answer === "yes");
    });
    // If no exact-compatible songs remain, keep all songs and use similarity ranking.
    currentCandidates = narrowed.length ? narrowed : songs.slice();
  } else {
    history.push({ key: currentQuestion.key, answer, weight: 0 });
  }
  updateQuestionScreen();
}

function showGuesses() {
  const ranked = calculateRanking(currentCandidates.length ? currentCandidates : songs);
  guesses = ranked.map((r) => r.song);
  guessIndex = 0;
  if (!guesses.length) { showScreen("empty-screen"); return; }
  showGuess();
}

function showGuess() {
  const song = guesses[guessIndex];
  if (!song) {
    $("result-heading").textContent = "候補をすべて予想しました";
    $("result-title").textContent = "思い当たる曲がありませんでした";
    $("result-artist").textContent = "";
    $("result-art").innerHTML = "<span>♪</span>";
    $("match-text").textContent = "曲データや特徴を追加すると、予想精度を高められます。";
    $("correct-button").classList.add("hidden");
    $("wrong-button").classList.add("hidden");
    $("guess-count").textContent = "";
    showScreen("result-screen");
    return;
  }
  $("result-heading").textContent = "あなたの曲はこれ？";
  $("result-title").textContent = song["曲名"];
  $("result-artist").textContent = song["歌唱者"] || "";
  $("match-text").textContent = `第 ${guessIndex + 1} 候補`;
  $("guess-count").textContent = `全 ${guesses.length} 曲の候補から予想しています`;
  $("correct-button").classList.remove("hidden");
  $("wrong-button").classList.remove("hidden");
  const art = $("result-art");
  art.innerHTML = "<span>♫</span>";
  if (song["画像URL"]) {
    const img = document.createElement("img");
    img.src = song["画像URL"]; img.alt = `${song["曲名"]}の画像`;
    img.onerror = () => { art.innerHTML = "<span>♫</span>"; };
    art.replaceChildren(img);
  }
  showScreen("result-screen");
}

function startGame() {
  history = []; currentCandidates = songs.slice(); questionNumber = 0;
  $("correct-button").classList.remove("hidden");
  $("wrong-button").classList.remove("hidden");
  showScreen("game-screen");
  updateQuestionScreen();
}

$("start-button").addEventListener("click", startGame);
$("answer-grid").addEventListener("click", (event) => {
  const button = event.target.closest("[data-answer]");
  if (button) answerQuestion(button.dataset.answer);
});
$("back-button").addEventListener("click", () => {
  if (!history.length) return;
  const last = history.pop();
  currentCandidates = songs.filter((song) => history.every((h) => {
    if (h.answer !== "yes" && h.answer !== "no") return true;
    const value = getFeatureValue(song, h.key);
    return value === null || value === (h.answer === "yes");
  }));
  if (!currentCandidates.length) currentCandidates = songs.slice();
  questionNumber = Math.max(0, questionNumber - 1);
  updateQuestionScreen();
});
$("quit-button").addEventListener("click", () => showScreen("start-screen"));
$("correct-button").addEventListener("click", () => {
  $("result-heading").textContent = "正解！";
  $("match-text").textContent = "当てられました！遊んでくれてありがとう。";
  $("correct-button").classList.add("hidden");
  $("wrong-button").classList.add("hidden");
});
$("wrong-button").addEventListener("click", () => { guessIndex++; showGuess(); });
$("restart-button").addEventListener("click", () => showScreen("start-screen"));
$("empty-retry").addEventListener("click", async () => {
  showScreen("start-screen");
  await loadSongs();
});

loadSongs();

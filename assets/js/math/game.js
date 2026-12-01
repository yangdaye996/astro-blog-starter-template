// 心算模块（ADR-0013）：三档难度、限时冲刺、键入作答。
// 题库生成器按档位写成纯函数；成绩口径 = 档位内答对题数。

import { addSession, loadSessions } from '../store.js';
import { bestSession } from '../stats.js';
import { bindSeg, initSoundToggle, normKey, bindEnterStart } from '../ui.js';
import { blip, buzz, chime } from '../audio.js';

initSoundToggle();

let level = 1;
let seconds = 60;

bindSeg(document.getElementById('seg-level'), (v) => (level = Number(v)));
bindSeg(document.getElementById('seg-seconds'), (v) => (seconds = Number(v)));

// ---------- 题库生成器 ----------

const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

// 乘法专项（聚焦纯乘法，去掉加减除）：
// L1 两位×一位（积 2–3 位）；L2 两位×两位、积三位；L3 两位×两位、积四位。
// 生成器保证乘数均为两位数、积的位数符合档位。
export function genQuestion(lv) {
	if (lv === 1) {
		const a = randInt(11, 99);
		const b = randInt(2, 9);
		return { text: `${a} × ${b}`, answer: a * b };
	}
	if (lv === 2) {
		// a∈[12,49] 两位；b∈[10,⌊999/a⌋]，b 上限与 a 一起把积托在三位以内
		const a = randInt(12, 49);
		const b = randInt(10, Math.min(99, Math.floor(999 / a)));
		return { text: `${a} × ${b}`, answer: a * b };
	}
	// L3：b 下限 ⌈1000/a⌉ 保证积进四位
	const a = randInt(11, 99);
	const b = randInt(Math.max(10, Math.ceil(1000 / a)), 99);
	return { text: `${a} × ${b}`, answer: a * b };
}

// ---------- 会话状态 ----------

const $ = (id) => document.getElementById(id);
const setupEl = $('setup');
const gameEl = $('game');
const resultEl = $('result');

let running = false;
let startTs = 0;
let remain = 0;
let timerId = 0;
let nextTimer = 0; // 答错展示正确答案的延迟
let pending = false; // 延迟期内锁键盘
let answered = 0;
let correct = 0;
let cur = null;
let typed = '';

// ---------- 渲染 ----------

function renderTimer() {
	const el = $('timer');
	el.textContent = remain;
	el.classList.toggle('low', remain <= 10);
	// 剩余时间进度线：随秒数变短，临 10 秒转红（与 timer.low 同步）
	const bar = $('time-bar');
	bar.style.width = `${(remain / seconds) * 100}%`;
	bar.classList.toggle('low', remain <= 10);
}

function renderEntry() {
	$('entry').textContent = typed;
}

function renderProgress() {
	$('progress').textContent = `第 ${answered + 1} 题`;
}

function showFeedback(cls, text) {
	const el = $('feedback');
	el.textContent = text;
	el.className = `feedback ${cls}`;
}

// ---------- 流程 ----------

function start() {
	running = true;
	startTs = Date.now();
	answered = 0;
	correct = 0;
	remain = seconds;
	setupEl.hidden = true;
	resultEl.hidden = true;
	gameEl.hidden = false;
	renderTimer();
	renderProgress();
	nextQuestion();
	timerId = setInterval(tick, 1000);
}

function tick() {
	remain -= 1;
	renderTimer();
	if (remain <= 0) end();
}

function nextQuestion() {
	cur = genQuestion(level);
	typed = '';
	pending = false;
	$('question').textContent = `${cur.text} = ?`;
	renderEntry();
	renderProgress();
	showFeedback('', '');
	setKeypadEnabled(true);
}

function setKeypadEnabled(on) {
	for (const b of $('keypad').querySelectorAll('button')) b.disabled = !on;
}

function judge() {
	if (pending) return;
	const val = Number.parseInt(typed, 10);
	answered += 1;
	if (val === cur.answer) {
		correct += 1;
		blip(700, 0.14);
		showFeedback('ok', '✓ 对了');
		nextTimer = setTimeout(nextQuestion, 350);
	} else {
		pending = true;
		setKeypadEnabled(false);
		buzz();
		showFeedback('err', `✗ 正确答案 ${cur.answer}`);
		nextTimer = setTimeout(nextQuestion, 900);
	}
}

function onKey(key) {
	if (!running || pending) return;
	if (key >= '0' && key <= '9') {
		// 最大答案 9801（99×99，L3），四位封顶
		typed = (typed + key).slice(0, 4);
		renderEntry();
	} else if (key === 'back') {
		typed = typed.slice(0, -1);
		renderEntry();
	} else if (key === 'submit') {
		if (typed !== '') judge();
	} else if (key === 'skip') {
		nextQuestion();
	}
}

function end() {
	running = false;
	clearInterval(timerId);
	clearTimeout(nextTimer);
	gameEl.hidden = true;
	const rate = answered > 0 ? Math.round((correct / answered) * 100) : 0;

	// 先取旧最佳再写入，才能判断本轮是否破纪录（同档位同时长才可比）
	const prior = bestSession(
		loadSessions(),
		'math',
		(s) => s.params.level === level && s.params.seconds === seconds
	);
	const isRecord = !prior || correct > prior.result.correct;
	addSession({
		module: 'math',
		ts: startTs,
		params: { level, seconds },
		result: { answered, correct, rate },
	});

	chime();
	$('r-correct').textContent = `${correct} 题`;
	$('r-detail').textContent = `答 ${answered} 题 · 正确率 ${rate}% · L${level} · ${seconds} 秒`;
	$('r-best').textContent = prior
		? `同档同时长最佳 ${prior.result.correct} 题`
		: `这是你的第一个 L${level} · ${seconds} 秒成绩`;
	if (isRecord) {
		$('r-best').insertAdjacentHTML('beforeend', '<span class="record-tag">新纪录</span>');
	}
	resultEl.hidden = false;
}

// ---------- 事件绑定 ----------

$('btn-start').addEventListener('click', start);
$('btn-again').addEventListener('click', start);
$('keypad').addEventListener('click', (e) => {
	const btn = e.target.closest('button[data-key]');
	if (btn) {
		btn.blur(); // 点完即失焦：回车才不会误触发聚焦的屏上按键
		onKey(btn.dataset.key);
	}
});

// 物理按键 → 屏上对应键亮一下：让「按键已收到」看得见
function flashKey(key) {
	const btn = $('keypad').querySelector(`[data-key="${key}"]`);
	if (!btn) return;
	btn.classList.add('pressed');
	clearTimeout(btn._flashT);
	btn._flashT = setTimeout(() => btn.classList.remove('pressed'), 150);
}

// 物理键盘：数字键入（小键盘/全角均可）、退格改正、回车提交、S 跳过
document.addEventListener('keydown', (e) => {
	if (!running || pending || gameEl.hidden) return;
	const k = normKey(e);
	if (k === null) return;
	if (k >= '0' && k <= '9') {
		e.preventDefault();
		onKey(k);
		flashKey(k);
	} else if (k === 'Backspace') {
		e.preventDefault();
		onKey('back');
		flashKey('back');
	} else if (k === 'Enter') {
		e.preventDefault();
		onKey('submit');
		flashKey('submit');
	} else if (k === 's' || k === 'S') {
		e.preventDefault();
		onKey('skip');
		flashKey('skip');
	}
});

bindEnterStart(start, setupEl, resultEl);
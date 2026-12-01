// 共享界面小件（ADR-0015/0016）：分段选择器、全局静音开关、
// 今日光谱点、时间格式化。各页逻辑只管玩法，界面约定从这里取。

import { soundOn, setSoundOn } from './audio.js';
import { MODULES } from './modules.js';
import { trainedToday } from './stats.js';

// 分段选择器：单选涂色，aria-pressed 即状态
export function bindSeg(el, onChange) {
	for (const btn of el.querySelectorAll('button')) {
		btn.addEventListener('click', (e) => {
			for (const b of el.querySelectorAll('button')) {
				b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
			}
			onChange(btn.dataset.value);
			// 鼠标点完即失焦：回车开局不被聚焦的分段按钮挡住；键盘操作（detail=0）保留焦点
			if (e.detail > 0) btn.blur();
		});
	}
}

// 物理按键归一化（心算/色词/序列共用）：
// 小键盘数字按物理位置取，NumLock 关闭也能用；全角数字转半角（中文输入法全角模式）；
// 输入法组字期与修饰键组合返回 null——不劫持浏览器快捷键。
export function normKey(e) {
	if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return null;
	if (e.code >= 'Numpad0' && e.code <= 'Numpad9') return e.code.slice(6);
	if (e.code === 'NumpadEnter') return 'Enter';
	if (e.key.length === 1) {
		const c = e.key.charCodeAt(0);
		if (c >= 0xff10 && c <= 0xff19) return String.fromCharCode(c - 0xff10 + 0x30);
	}
	return e.key;
}

// 回车开局/重开：setup 或 result 可见时按回车即开始；
// 焦点在链接/按钮等控件上时让原生回车行为生效，不劫持。
export function bindEnterStart(start, setupEl, resultEl) {
	document.addEventListener('keydown', (e) => {
		if (normKey(e) !== 'Enter') return;
		if (setupEl.hidden && resultEl.hidden) return;
		if (e.target.closest?.('a, button, input, select, textarea')) return;
		e.preventDefault();
		start();
	});
}

export function segValue(el) {
	return el.querySelector('[aria-pressed="true"]').dataset.value;
}

// 顶栏静音开关：一个按钮管全站声音，状态持久化（audio.js）
export function initSoundToggle() {
	const btn = document.getElementById('sound-toggle');
	if (!btn) return;
	const paint = () => {
		const on = soundOn();
		btn.setAttribute('aria-pressed', String(on));
		btn.title = on ? '声音：开（点击静音）' : '声音：关（点击开启）';
		btn.setAttribute('aria-label', btn.title);
	};
	paint();
	btn.addEventListener('click', () => {
		setSoundOn(!soundOn());
		paint();
	});
}

// 今日光谱点：六模块各一颗，今日练过 = 填实
export function paintTodayDots(el, sessions) {
	el.replaceChildren();
	for (const m of MODULES) {
		const done = trainedToday(sessions, m.id);
		const dot = document.createElement('span');
		dot.className = `td${done ? ' done' : ''}`;
		dot.style.setProperty('--td-hue', `var(${m.hueVar})`);
		dot.title = `${m.name}：今日${done ? '已练' : '未练'}`;
		el.append(dot);
	}
}

// 明细与最近训练共用：11月20日 14:05
export function fmtWhen(ts) {
	const d = new Date(ts);
	const p = (n) => String(n).padStart(2, '0');
	return `${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`;
}
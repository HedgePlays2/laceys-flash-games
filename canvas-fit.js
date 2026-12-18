/*
 * Canvas fit helper for the Godot web export.
 *
 * Godot's "canvasResizePolicy: 2" normally sizes the canvas to the browser
 * window. Some hosts/embeds leave it at the project's fixed 1920x1080 size,
 * which renders only a corner of the game and makes off-screen buttons
 * unclickable. This detects that case, corrects it, and keeps it corrected on
 * resize. Mouse coordinates stay aligned because the canvas CSS size is kept
 * equal to its internal resolution (1:1 mapping).
 */
(function () {
	'use strict';

	function fitCanvas() {
		const canvas = document.getElementById('canvas');
		if (!canvas) {
			return;
		}

		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const rect = canvas.getBoundingClientRect();
		const left = Math.round(rect.left);
		const top = Math.round(rect.top);
		const fills = rect.width >= vw - 2 && rect.height >= vh - 2 && Math.abs(left) <= 2 && Math.abs(top) <= 2;

		console.log('[canvas-fit] viewport=' + vw + 'x' + vh +
			' canvas=' + Math.round(rect.width) + 'x' + Math.round(rect.height) +
			' offset=' + left + ',' + top + ' fills=' + fills);

		if (!fills) {
			canvas.style.position = 'fixed';
			canvas.style.left = '0px';
			canvas.style.top = '0px';
			canvas.style.right = 'auto';
			canvas.style.bottom = 'auto';
			canvas.style.width = vw + 'px';
			canvas.style.height = vh + 'px';
			canvas.style.margin = '0';
			document.body.style.margin = '0';
			document.body.style.overflow = 'hidden';
		}
	}

	window.__fitGodotCanvas = fitCanvas;
	window.addEventListener('resize', fitCanvas, { passive: true });
	window.addEventListener('orientationchange', fitCanvas, { passive: true });
	fitCanvas();

	// Godot resizes the canvas again once WASM starts; re-check after that.
	[100, 500, 1000, 2000, 4000, 8000].forEach(function (delay) {
		setTimeout(fitCanvas, delay);
	});
}());

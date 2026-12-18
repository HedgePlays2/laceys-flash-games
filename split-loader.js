/*
 * CDN part loader for Godot's web export.
 *
 * Godot's loader calls fetch('index.pck') and fetch('index.wasm'). Large files
 * are split into <=20 MB parts (see split-manifest.json). This shim intercepts
 * those two requests and streams the parts back as one Response, so the stock
 * Godot loader works unchanged on jsDelivr-style hosts.
 */
(function () {
	'use strict';

	const originalFetch = window.fetch.bind(window);
	const manifestUrl = 'split-manifest.json';
	let manifestPromise = null;

	function loadManifest() {
		if (!manifestPromise) {
			manifestPromise = originalFetch(manifestUrl).then(function (response) {
				if (!response.ok) {
					throw new Error('Could not load ' + manifestUrl);
				}
				return response.json();
			});
		}
		return manifestPromise;
	}

	function fileNameOf(input) {
		let url = '';
		if (typeof input === 'string') {
			url = input;
		} else if (input && typeof input.url === 'string') {
			url = input.url;
		} else if (input && typeof input.toString === 'function') {
			url = input.toString();
		}
		url = url.split('?')[0].split('#')[0];
		return url.substring(url.lastIndexOf('/') + 1);
	}

	function streamParts(info, mimeType) {
		const parts = info.parts;
		const total = parts.length;
		const buffers = new Array(total);
		let nextIndex = 0;
		const concurrency = Math.min(6, total);

		function worker() {
			if (nextIndex >= total) {
				return Promise.resolve();
			}
			const index = nextIndex++;
			return originalFetch(parts[index]).then(function (response) {
				if (!response.ok) {
					throw new Error('Failed to load part ' + parts[index]);
				}
				return response.arrayBuffer();
			}).then(function (buffer) {
				buffers[index] = new Uint8Array(buffer);
				return worker();
			});
		}

		const pending = [];
		for (let i = 0; i < concurrency; i++) {
			pending.push(worker());
		}

		return new Response(new ReadableStream({
			start: function (controller) {
				let sent = 0;
				let closed = false;

				function flush() {
					if (closed) {
						return;
					}
					while (sent < total && buffers[sent]) {
						controller.enqueue(buffers[sent]);
						buffers[sent] = null;
						sent++;
					}
					if (sent === total) {
						closed = true;
						controller.close();
					}
				}

				const poll = setInterval(flush, 20);
				Promise.all(pending).then(function () {
					flush();
					clearInterval(poll);
					if (!closed) {
						closed = true;
						controller.close();
					}
				}).catch(function (error) {
					clearInterval(poll);
					if (!closed) {
						closed = true;
						controller.error(error);
					}
				});
			},
		}), {
			headers: {
				'Content-Type': mimeType,
				'Content-Length': String(info.size),
			},
		});
	}

	window.fetch = function (input, init) {
		const name = fileNameOf(input);
		if (name !== 'index.pck' && name !== 'index.wasm') {
			return originalFetch(input, init);
		}
		return loadManifest().catch(function (error) {
			console.warn('[split-loader] no usable manifest, falling back for ' + name, error);
			return null;
		}).then(function (manifest) {
			const info = manifest && manifest.files && manifest.files[name];
			if (!info || !info.parts || !info.parts.length) {
				return originalFetch(input, init);
			}
			const mimeType = name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
			console.log('[split-loader] assembling ' + name + ' from ' + info.parts.length + ' parts');
			return streamParts(info, mimeType);
		});
	};

	console.log('[split-loader] CDN part loader installed');
}());

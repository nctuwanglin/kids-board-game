importScripts('rules.js', 'ai.js', 'go.js');
onmessage = e => { const { tok, id, s, lv } = e.data; postMessage({ tok, m: AI.think(id, s, lv) }); };

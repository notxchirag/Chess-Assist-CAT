# CAT Assist (no Python, runs in the browser as a extension)
1. Download `stockfish-19-lite-single.js` and `stockfish-19-lite-single.wasm` from
   https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.1 and put both in the `engine/` folder.
   (Stronger but 99 MB: `stockfish-19-single.js/.wasm`. If you use it, change `ENGINE` at the top of `offscreen.js`.)
2. Chrome -> chrome://extensions -> Developer mode -> Load unpacked -> pick this folder (click Reload if already loaded).
3. Open a Chess.com puzzle (rated/learning) or a computer game. The panel appears bottom-left.
4. Click the toolbar icon for recorded games, move quality tags and the eval graph.
Active only on puzzles and computer games, never on games against people.

Tal mode runs a second, targeted search over sacrifice candidates (moves that leave a piece takeable for less than its value),
so it adds ~60% to the think time on a position. Fischer/Carlsen modes skip it

Pay Only 4-5 matches on low elo, make some mistakes by your own to avoid ban

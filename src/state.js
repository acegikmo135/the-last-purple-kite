// shared view size + layout areas (kept out of game.js so other modules can use it without circular imports)
export const view = { W: 0, H: 0, top: 96, bottom: 0 };
export const area = () => ({ x: 0, y: view.top, w: view.W, h: Math.max(120, view.H - view.top - view.bottom) });

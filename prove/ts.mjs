// Le funzioni del server si importano tra loro come "./nome.js" ma i file sono .ts: qui Node impara a trovarli. Serve solo alle prove.
import { registerHooks } from "node:module";
registerHooks({ resolve(s, c, next) { try { return next(s, c); } catch (e) { if (s.startsWith(".") && s.endsWith(".js")) return next(s.slice(0, -3) + ".ts", c); throw e; } } });

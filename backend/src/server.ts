import { createApp } from "./app/app.js";
import { env } from "./app/config/env.js";

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
});

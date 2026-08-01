import app from "./app";
import { env } from "./config";

const PORT = env.PORT;

app.listen(PORT, () => {
  console.log(`
=========================================
🚀 Restaurant OS API Started
🌐 Environment : ${env.NODE_ENV}
📡 Port        : ${PORT}
=========================================
`);
});
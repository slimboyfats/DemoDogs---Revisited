import { makePusher } from './push';
import { startServer } from './server';

const port = Number(process.env.PORT ?? 8787);
const pusher = makePusher();
const { port: actual } = await startServer(port, { push: pusher.send, pushKey: pusher.publicKey });
console.log(
  `DemoDogs lobby server on http://localhost:${actual} (the dev client reaches it via /signal)`,
);

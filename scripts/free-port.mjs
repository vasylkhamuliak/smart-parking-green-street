// Prints a port that is free now, for one test stack. If it is taken in the meantime, the stack fails to start.
import { createServer } from 'node:net';

const server = createServer().listen(0, '127.0.0.1', () => {
  console.log(server.address().port);
  server.close();
});

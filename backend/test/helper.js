import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';

/** Starts the API on a random port with an in-memory DB. client() makes one "browser" with its own cookie. */
export async function startServer() {
  const db = openDb(':memory:');
  const server = createApp(db).listen(0);
  const base = `http://localhost:${server.address().port}/api`;
  const client = () => {
    let cookie = '';
    return async (method, path, body, headers = {}) => {
      const res = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', cookie, ...headers },
        body: body && JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      return { status: res.status, body: res.status === 204 ? null : await res.json(), setCookie: set };
    };
  };
  /** A signed-in client for a new account. */
  const signUp = async (name, email = `${name.toLowerCase()}@x.io`) => {
    const call = client();
    const res = await call('POST', '/auth/signup', { name, email, password: 'password1' });
    call.user = res.body;
    return call;
  };
  return { server, db, client, signUp };
}

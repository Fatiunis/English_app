// Pruebas del backend contra un PocketBase en marcha.
// Uso: PB_URL=http://127.0.0.1:8090 PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... node --test tests/
import { test, before } from "node:test";
import assert from "node:assert/strict";

const PB = process.env.PB_URL || "http://127.0.0.1:8090";
const ADMIN_EMAIL = process.env.PB_ADMIN_EMAIL || "superuser@example.test";
const ADMIN_PASSWORD = process.env.PB_ADMIN_PASSWORD || "test-superuser-pass";

async function api(path, { method = "GET", token, body } = {}) {
  const res = await fetch(PB + path, {
    method,
    headers: Object.assign(
      { "Content-Type": "application/json" },
      token ? { Authorization: token } : {},
    ),
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

const run = Date.now().toString(36);
let su;
const people = {};

async function invite(role) {
  const code = `inv-${role}-${run}-${Math.random().toString(36).slice(2, 8)}`;
  const r = await api("/api/collections/invites/records", {
    method: "POST",
    token: su,
    body: { code, role },
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return code;
}

async function redeem(code, email) {
  return api("/api/english/redeem-invite", {
    method: "POST",
    body: { code, email, password: "una-contrasena-larga", name: email.split("@")[0] },
  });
}

before(async () => {
  const r = await api("/api/collections/_superusers/auth-with-password", {
    method: "POST",
    body: { identity: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  assert.equal(r.status, 200, "no se pudo entrar como superusuario");
  su = r.json.token;

  for (const [key, role] of [["ana", "student"], ["beto", "student"], ["diego", "admin"]]) {
    const res = await redeem(await invite(role), `${key}-${run}@example.test`);
    assert.equal(res.status, 200, JSON.stringify(res.json));
    people[key] = { token: res.json.token, id: res.json.record.id };
  }
});

test("una invitación no se puede usar dos veces", async () => {
  const code = await invite("student");
  assert.equal((await redeem(code, `x-${run}@example.test`)).status, 200);
  assert.equal((await redeem(code, `y-${run}@example.test`)).status, 400);
});

test("una invitación inexistente se rechaza", async () => {
  assert.equal((await redeem("no-existe-" + run, `z-${run}@example.test`)).status, 400);
});

test("nadie se registra sin invitación", async () => {
  const r = await api("/api/collections/users/records", {
    method: "POST",
    body: { email: `libre-${run}@example.test`, password: "una-contrasena-larga", passwordConfirm: "una-contrasena-larga" },
  });
  assert.notEqual(r.status, 200);
});

test("el alumno no puede volverse admin", async () => {
  const r = await api(`/api/collections/users/records/${people.ana.id}`, {
    method: "PATCH",
    token: people.ana.token,
    body: { role: "admin" },
  });
  assert.notEqual(r.status, 200);
});

test("cada alumno solo ve sus propios intentos; el admin ve todos", async () => {
  const mine = await api("/api/collections/attempts/records", {
    method: "POST",
    token: people.ana.token,
    body: { user: people.ana.id, correct: true, score: 1 },
  });
  assert.equal(mine.status, 200, JSON.stringify(mine.json));

  const forged = await api("/api/collections/attempts/records", {
    method: "POST",
    token: people.beto.token,
    body: { user: people.ana.id, correct: false },
  });
  assert.notEqual(forged.status, 200, "Beto no debe poder escribir a nombre de Ana");

  const beto = await api("/api/collections/attempts/records", { token: people.beto.token });
  assert.equal(beto.json.items.filter((i) => i.user === people.ana.id).length, 0);

  const admin = await api(`/api/collections/attempts/records?filter=(user='${people.ana.id}')`, {
    token: people.diego.token,
  });
  assert.equal(admin.json.items.length, 1);
});

test("el id puede venir del teléfono para sincronizar sin duplicados", async () => {
  const id = ("a" + run + "000000000000000").slice(0, 15);
  const first = await api("/api/collections/error_log/records", {
    method: "POST",
    token: people.ana.token,
    body: { id, user: people.ana.id, tag: "false-friend", source: "exercise" },
  });
  assert.equal(first.status, 200, JSON.stringify(first.json));
  const again = await api("/api/collections/error_log/records", {
    method: "POST",
    token: people.ana.token,
    body: { id, user: people.ana.id, tag: "false-friend", source: "exercise" },
  });
  assert.equal(again.status, 400, "un reintento con el mismo id no debe duplicar");
});

test("las conversaciones con el tutor son privadas, incluso para el admin", async () => {
  const conv = await api("/api/collections/conversations/records", {
    method: "POST",
    token: people.ana.token,
    body: { user: people.ana.id, topic: "travel" },
  });
  assert.equal(conv.status, 200);
  const msg = await api("/api/collections/messages/records", {
    method: "POST",
    token: people.ana.token,
    body: { user: people.ana.id, conversation: conv.json.id, role: "user", text: "Hello!" },
  });
  assert.equal(msg.status, 200);

  const adminConv = await api(`/api/collections/conversations/records/${conv.json.id}`, {
    token: people.diego.token,
  });
  assert.equal(adminConv.status, 404);
  const adminMsgs = await api("/api/collections/messages/records", { token: people.diego.token });
  assert.equal(adminMsgs.json.items.length, 0);

  const intrude = await api("/api/collections/messages/records", {
    method: "POST",
    token: people.beto.token,
    body: { user: people.beto.id, conversation: conv.json.id, role: "user", text: "hi" },
  });
  assert.notEqual(intrude.status, 200, "Beto no puede escribir en la conversación de Ana");
});

test("el contenido es de solo lectura para alumnos", async () => {
  const r = await api("/api/collections/skills/records", {
    method: "POST",
    token: people.ana.token,
    body: { code: "x", name_es: "x", area: "grammar" },
  });
  assert.notEqual(r.status, 200);
  const list = await api("/api/collections/skills/records", { token: people.ana.token });
  assert.equal(list.status, 200);
});

test("las invitaciones no son visibles para usuarios", async () => {
  const r = await api("/api/collections/invites/records", { token: people.diego.token });
  assert.notEqual(r.status, 200);
});

test("los respaldos nocturnos quedan programados", async () => {
  const r = await api("/api/settings", { token: su });
  assert.equal(r.json.backups.cron, "0 3 * * *");
  assert.equal(r.json.backups.cronMaxKeep, 14);
});

test("el respaldo del progreso (app_state) es del alumno y nadie más lo cambia", async () => {
  const state = { version: 1, xp: 42, lessonsDone: { "a1-01": [1, 2] } };
  const created = await api("/api/collections/learner_profile/records", {
    method: "POST",
    token: people.ana.token,
    body: { user: people.ana.id, app_state: state },
  });
  assert.equal(created.status, 200, JSON.stringify(created.json));
  assert.deepEqual(created.json.app_state, state);

  const other = await api(`/api/collections/learner_profile/records/${created.json.id}`, { token: people.beto.token });
  assert.equal(other.status, 404);

  const hijack = await api(`/api/collections/learner_profile/records/${created.json.id}`, {
    method: "PATCH",
    token: people.beto.token,
    body: { app_state: { xp: 0 } },
  });
  assert.equal(hijack.status, 404);
});

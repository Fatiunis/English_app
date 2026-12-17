/// <reference path="../pb_data/types.d.ts" />

// Canjear una invitación: crea la cuenta del alumno y marca la invitación como usada.
// POST /api/english/redeem-invite  { code, email, password, name }
routerAdd("POST", "/api/english/redeem-invite", (e) => {
  const body = e.requestInfo().body || {};
  const code = String(body.code || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const name = String(body.name || "").trim();

  if (!code || !email || password.length < 8) {
    throw new BadRequestError("Faltan datos: código, correo y una contraseña de al menos 8 caracteres.");
  }

  let created;
  e.app.runInTransaction((txApp) => {
    let invite;
    try {
      invite = txApp.findFirstRecordByData("invites", "code", code);
    } catch (_) {
      throw new BadRequestError("La invitación no existe.");
    }
    if (invite.getString("used_by")) {
      throw new BadRequestError("La invitación ya fue usada.");
    }
    const expires = invite.getDateTime("expires");
    if (!expires.isZero() && expires.time().unix() < new Date().getTime() / 1000) {
      throw new BadRequestError("La invitación ya venció.");
    }

    const users = txApp.findCollectionByNameOrId("users");
    const user = new Record(users);
    user.setEmail(email);
    user.setPassword(password);
    user.set("name", name);
    user.set("role", invite.getString("role") || "student");
    user.setVerified(true);
    txApp.save(user);

    invite.set("used_by", user.id);
    txApp.save(invite);
    created = user;
  });

  return $apis.recordAuthResponse(e, created, "password");
});

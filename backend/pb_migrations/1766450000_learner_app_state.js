/// <reference path="../pb_data/types.d.ts" />

// Respaldo del progreso que la app guarda en el teléfono (lecciones, racha, tarjetas, dominio).
// Si el alumno cambia de teléfono o reinstala la app, se recupera desde aquí al iniciar sesión.
migrate(
  (app) => {
    const c = app.findCollectionByNameOrId("learner_profile");
    c.fields.add(new JSONField({ name: "app_state", maxSize: 2 * 1024 * 1024 }));
    app.save(c);
  },
  (app) => {
    const c = app.findCollectionByNameOrId("learner_profile");
    c.fields.removeByName("app_state");
    app.save(c);
  },
);

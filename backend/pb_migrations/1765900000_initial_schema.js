/// <reference path="../pb_data/types.d.ts" />

// Esquema inicial de la app de inglés.
// Reglas de acceso:
//  - Un alumno solo ve y escribe sus propios registros.
//  - El rol "admin" (Diego) puede LEER el progreso de todos, pero nunca las
//    conversaciones con el tutor.
//  - El contenido (habilidades, unidades, preguntas) lo lee cualquier usuario
//    con sesión y solo lo edita el superusuario (panel de PocketBase).

const OWN = "user = @request.auth.id";
const OWN_OR_ADMIN = "user = @request.auth.id || @request.auth.role = 'admin'";
const SIGNED_IN = "@request.auth.id != ''";

migrate(
  (app) => {
    // ---------- users: campos extra ----------
    const users = app.findCollectionByNameOrId("users");
    users.fields.add(new SelectField({ name: "role", values: ["student", "admin"], maxSelect: 1 }));
    users.fields.add(
      new SelectField({ name: "level", values: ["A1", "A2", "B1", "B2", "C1", "C2"], maxSelect: 1 }),
    );
    users.fields.add(new NumberField({ name: "daily_goal_minutes", min: 0, onlyInt: true }));
    // Nadie se registra solo: las cuentas se crean canjeando una invitación
    // (ruta /api/english/redeem-invite en pb_hooks/invites.pb.js).
    users.createRule = null;
    users.listRule = "id = @request.auth.id || @request.auth.role = 'admin'";
    users.viewRule = "id = @request.auth.id || @request.auth.role = 'admin'";
    // El alumno puede cambiar su nombre o meta, pero no su rol.
    users.updateRule = "id = @request.auth.id && @request.body.role:isset = false";
    app.save(users);

    const usersId = users.id;
    const userRel = () =>
      new RelationField({ name: "user", collectionId: usersId, maxSelect: 1, required: true, cascadeDelete: true });
    const created = () => new AutodateField({ name: "created", onCreate: true });
    const updated = () => new AutodateField({ name: "updated", onCreate: true, onUpdate: true });

    // Crea la colección y le agrega los campos uno por uno.
    const make = (def) => {
      const fields = def.fields || [];
      const rest = Object.assign({ type: "base" }, def);
      delete rest.fields;
      const c = new Collection(rest);
      for (const f of fields) c.fields.add(f);
      app.save(c);
      return c;
    };

    // ---------- invitaciones ----------
    make({
      name: "invites",
      // Solo el superusuario las ve y las crea (panel de PocketBase).
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        new TextField({ name: "code", required: true, min: 6, max: 64 }),
        new TextField({ name: "note", max: 200 }),
        new SelectField({ name: "role", values: ["student", "admin"], maxSelect: 1 }),
        new DateField({ name: "expires" }),
        new RelationField({ name: "used_by", collectionId: usersId, maxSelect: 1 }),
        created(),
      ],
      indexes: ["CREATE UNIQUE INDEX idx_invites_code ON invites (code)"],
    });

    // ---------- contenido (solo lectura para usuarios) ----------
    const content = (def) =>
      make(
        Object.assign(
          { listRule: SIGNED_IN, viewRule: SIGNED_IN, createRule: null, updateRule: null, deleteRule: null },
          def,
        ),
      );

    const skills = content({
      name: "skills",
      fields: [
        new TextField({ name: "code", required: true, max: 64 }),
        new TextField({ name: "name_es", required: true, max: 200 }),
        new SelectField({
          name: "area",
          values: ["vocabulary", "grammar", "pronunciation", "listening", "reading", "writing", "speaking"],
          maxSelect: 1,
          required: true,
        }),
        new SelectField({ name: "level", values: ["A1", "A2", "B1", "B2", "C1", "C2"], maxSelect: 1 }),
        // Parámetros BKT por habilidad (los ajusta el hilo del método).
        new JSONField({ name: "bkt_params" }),
      ],
      indexes: ["CREATE UNIQUE INDEX idx_skills_code ON skills (code)"],
    });

    const goals = content({
      name: "can_do_goals",
      fields: [
        new TextField({ name: "code", required: true, max: 64 }),
        new TextField({ name: "text_es", required: true, max: 300 }),
        new SelectField({ name: "level", values: ["A1", "A2", "B1", "B2", "C1", "C2"], maxSelect: 1 }),
        new RelationField({ name: "skills", collectionId: skills.id, maxSelect: 50 }),
      ],
      indexes: ["CREATE UNIQUE INDEX idx_goals_code ON can_do_goals (code)"],
    });

    const units = content({
      name: "units",
      fields: [
        new TextField({ name: "code", required: true, max: 64 }),
        new TextField({ name: "title_es", required: true, max: 200 }),
        new SelectField({ name: "level", values: ["A1", "A2", "B1", "B2", "C1", "C2"], maxSelect: 1 }),
        new NumberField({ name: "order", onlyInt: true }),
        new RelationField({ name: "goals", collectionId: goals.id, maxSelect: 50 }),
      ],
      indexes: ["CREATE UNIQUE INDEX idx_units_code ON units (code)"],
    });

    const unitItems = content({
      name: "unit_items",
      fields: [
        new RelationField({ name: "unit", collectionId: units.id, maxSelect: 1, required: true, cascadeDelete: true }),
        new NumberField({ name: "order", onlyInt: true }),
        new SelectField({
          name: "kind",
          values: ["listen", "speak", "read", "write", "roleplay", "game", "vocab", "grammar"],
          maxSelect: 1,
          required: true,
        }),
        // El formato exacto de cada ejercicio lo define el hilo del método.
        new JSONField({ name: "payload", required: true }),
        new FileField({ name: "media", maxSelect: 5, maxSize: 20 * 1024 * 1024 }),
        new RelationField({ name: "skills", collectionId: skills.id, maxSelect: 20 }),
      ],
    });

    const placementItems = content({
      name: "placement_items",
      fields: [
        new SelectField({
          name: "area",
          values: ["vocabulary", "grammar", "listening", "reading"],
          maxSelect: 1,
          required: true,
        }),
        // Dificultad en escala logit; se recalibra con las respuestas reales.
        new NumberField({ name: "difficulty" }),
        new NumberField({ name: "times_answered", onlyInt: true, min: 0 }),
        new NumberField({ name: "times_correct", onlyInt: true, min: 0 }),
        new JSONField({ name: "payload", required: true }),
        new FileField({ name: "media", maxSelect: 1, maxSize: 10 * 1024 * 1024 }),
        new RelationField({ name: "skills", collectionId: skills.id, maxSelect: 10 }),
      ],
    });
    // Las respuestas correctas no se exponen a la app durante la prueba:
    // la calificación se hace en el servidor (pendiente, hilo del método).
    placementItems.listRule = SIGNED_IN;
    app.save(placementItems);

    // ---------- datos de cada alumno ----------
    const own = (def, adminCanRead) =>
      make(
        Object.assign(
          {
            listRule: adminCanRead ? OWN_OR_ADMIN : OWN,
            viewRule: adminCanRead ? OWN_OR_ADMIN : OWN,
            createRule: OWN,
            updateRule: OWN,
            deleteRule: null,
          },
          def,
        ),
      );

    own(
      {
        name: "placement_results",
        fields: [
          userRel(),
          new SelectField({ name: "level", values: ["A1", "A2", "B1", "B2", "C1", "C2"], maxSelect: 1 }),
          new JSONField({ name: "by_area" }),
          new JSONField({ name: "answers" }),
          created(),
        ],
      },
      true,
    );

    own(
      {
        name: "skill_mastery",
        fields: [
          userRel(),
          new RelationField({ name: "skill", collectionId: skills.id, maxSelect: 1, required: true }),
          // Probabilidad de dominio (BKT), de 0 a 1.
          new NumberField({ name: "p_mastery", min: 0, max: 1 }),
          new NumberField({ name: "attempts", onlyInt: true, min: 0 }),
          updated(),
        ],
        indexes: ["CREATE UNIQUE INDEX idx_mastery_user_skill ON skill_mastery (user, skill)"],
      },
      true,
    );

    own(
      {
        name: "goal_progress",
        fields: [
          userRel(),
          new RelationField({ name: "goal", collectionId: goals.id, maxSelect: 1, required: true }),
          new SelectField({ name: "status", values: ["locked", "in_progress", "achieved"], maxSelect: 1 }),
          updated(),
        ],
        indexes: ["CREATE UNIQUE INDEX idx_goal_progress ON goal_progress (user, goal)"],
      },
      true,
    );

    own(
      {
        name: "attempts",
        fields: [
          userRel(),
          new RelationField({ name: "item", collectionId: unitItems.id, maxSelect: 1 }),
          new RelationField({ name: "skills", collectionId: skills.id, maxSelect: 20 }),
          new BoolField({ name: "correct" }),
          new NumberField({ name: "score", min: 0, max: 1 }),
          new NumberField({ name: "duration_ms", onlyInt: true, min: 0 }),
          new JSONField({ name: "answer" }),
          new FileField({ name: "audio", maxSelect: 1, maxSize: 5 * 1024 * 1024 }),
          // Hora real del intento en el teléfono (puede llegar tarde si no había señal).
          new DateField({ name: "client_time" }),
          created(),
        ],
      },
      true,
    );
    // Los intentos no se editan una vez enviados.
    const attempts = app.findCollectionByNameOrId("attempts");
    attempts.updateRule = null;
    app.save(attempts);

    own(
      {
        name: "error_log",
        fields: [
          userRel(),
          new TextField({ name: "tag", required: true, max: 64 }),
          new TextField({ name: "example", max: 500 }),
          new TextField({ name: "correction", max: 500 }),
          new SelectField({ name: "source", values: ["exercise", "tutor", "writing", "speech"], maxSelect: 1 }),
          created(),
        ],
      },
      true,
    );

    own(
      {
        name: "vocab_cards",
        fields: [
          userRel(),
          new TextField({ name: "term", required: true, max: 200 }),
          new TextField({ name: "meaning_es", max: 300 }),
          new TextField({ name: "example", max: 500 }),
          // Estado FSRS completo tal como lo maneja ts-fsrs.
          new JSONField({ name: "fsrs" }),
          new DateField({ name: "due" }),
          updated(),
        ],
        indexes: ["CREATE INDEX idx_vocab_due ON vocab_cards (user, due)"],
      },
      true,
    );

    own(
      {
        name: "learner_profile",
        fields: [
          userRel(),
          new JSONField({ name: "interests" }),
          new JSONField({ name: "frequent_errors" }),
          new TextField({ name: "goals_text", max: 1000 }),
          updated(),
        ],
        indexes: ["CREATE UNIQUE INDEX idx_profile_user ON learner_profile (user)"],
      },
      true,
    );

    // Conversaciones con el tutor: privadas, ni el admin las ve.
    const conversations = own({
      name: "conversations",
      fields: [userRel(), new TextField({ name: "topic", max: 200 }), created(), updated()],
    });
    conversations.deleteRule = OWN;
    app.save(conversations);

    const messages = own({
      name: "messages",
      fields: [
        userRel(),
        new RelationField({
          name: "conversation",
          collectionId: conversations.id,
          maxSelect: 1,
          required: true,
          cascadeDelete: true,
        }),
        new SelectField({ name: "role", values: ["user", "tutor"], maxSelect: 1, required: true }),
        new TextField({ name: "text", max: 5000 }),
        new JSONField({ name: "corrections" }),
        created(),
      ],
    });
    messages.createRule = OWN + " && conversation.user = @request.auth.id";
    messages.deleteRule = OWN;
    app.save(messages);
  },
  (app) => {
    const names = [
      "messages",
      "conversations",
      "learner_profile",
      "vocab_cards",
      "error_log",
      "attempts",
      "goal_progress",
      "skill_mastery",
      "placement_results",
      "placement_items",
      "unit_items",
      "units",
      "can_do_goals",
      "skills",
      "invites",
    ];
    for (const n of names) {
      try {
        app.delete(app.findCollectionByNameOrId(n));
      } catch (_) {}
    }
    const users = app.findCollectionByNameOrId("users");
    for (const f of ["role", "level", "daily_goal_minutes"]) users.fields.removeByName(f);
    app.save(users);
  },
);

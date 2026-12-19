# 📁 SQL del AULA VIRTUAL ENCAPS/SERUMS (Supabase / PostgreSQL)

Base de datos real del proyecto: **PostgreSQL en Supabase**.

## 🚀 Cómo importar

### Opción única recomendada — SCRIPT MAESTRO
1. Abre **Supabase Dashboard → SQL Editor → New query**.
2. Copia y pega TODO el contenido de `supabase_completo.sql`.
3. Run. Listo: crea tablas, índices, triggers y seeds básicos.
4. El script es **idempotente**: puedes ejecutarlo varias veces sin duplicar nada ni romper nada.

### Migraciones incrementales (solo si ya tenías una BD anterior)
| Archivo | Qué contiene |
|---|---|
| `add_teachers_and_class_careers.sql` | Tabla `teachers` (docentes) + `class_career_access` (qué carreras ven cada clase; sin filas = todos la ven). Columnas UUID correctas; si existía una versión vieja con columnas numéricas la reconstruye |
| `add_banqueo_sessions.sql` | Tabla `banqueo_sessions` (sesiones de video del Banqueo; status solo acepta `active`/`hidden`) con trigger `updated_at` |
| `topic_group_visibility_migration.sql` | Añade la selección de grupos para temas de Flashcards y Casos Clínicos; un tema sin grupos marcados queda disponible para todos |
| `produccion_migracion_final.sql` | **Ejecuta este único archivo** para actualizar una base ya creada: grupos en Flashcards/Casos y carreras + grupos múltiples en Banqueo |

> 💡 Si corres `supabase_completo.sql` ya NO necesitas las migraciones:
> el maestro incluye esas tres tablas.

## 🔑 Acceso inicial

| Rol | Correo | Clave |
|-----|--------|-------|
| Administrador | `admin@aula.com` | `Admin123!` |

Los alumnos reales se registran desde la app y el administrador los asigna a un grupo.

## 🏗️ Modelo de permisos

```
CARRERA (careers, UUID)
  ├── GRUPO (career_groups)          ← crea el admin
  │     ├── ALUMNOS (user_groups)    ← una asignación vigente; historial preservado
  │     └── CONTENIDO (group_class_access)
  │           └── CLASE (classes)    ← existe UNA sola vez, compartida entre grupos
  │                 ├── can_video / can_slides / can_apuntes /
  │                 └── can_base_legal / can_exam   ← flags por recurso
  └── VISIBILIDAD (class_career_access)
        └── CLASE ↔ CARRERA          ← sin filas = todos la ven;
                                      con filas = solo esas carreras
```

- Sin grupo asignado, el alumno **no ve ninguna clase** (no hay acceso por defecto).
- La restricción por carrera se aplica en el backend: el alumno no la ve en su catálogo
  y un pedido directo a `/api/student/class/:key` responde **403**.
- El backend valida cada petición contra estas tablas (403 si no autorizado).

## ⚙️ Conectar la app a Supabase

`.env`:
```
DB_HOST=db.<proyecto>.supabase.co
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=<tu-clave>
DB_NAME=postgres
```
Arranca la web pública: `npm run dev` (o `npm run build && npm start`).
Panel admin local: `npm run admin`.

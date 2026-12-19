# CAYCES Premium para Hostinger MySQL

Esta carpeta es independiente de la versión PostgreSQL. Está preparada para MySQL o MariaDB en Hostinger.

## Preparación de Hostinger

1. Crea una base de datos MySQL y un usuario desde hPanel.
2. Importa primero `sql/hostinger_mysql_schema.sql` y luego `sql/hostinger_mysql_addons.sql` mediante phpMyAdmin.
3. En el panel de la aplicación Node.js agrega las variables de `.env.example`.
   No subas un archivo `.env` ni incluyas secretos dentro del ZIP.
4. Usa Node.js 22, `npm ci` para instalar, `npm run build` para compilar y
   `npm start` para iniciar. Hostinger asigna `PORT` automáticamente: no lo
   agregues como variable de entorno.
5. Para despliegue por ZIP, sube `CAYCES-Hostinger-Node.zip`. El proyecto se
   detecta como Express/Vite y sirve tanto la web como `/api` desde el mismo dominio.

## Variables de producción

```dotenv
NODE_ENV=production
DB_HOST=localhost
DB_PORT=3306
DB_USER=<usuario de MySQL>
DB_PASSWORD=<contraseña de MySQL>
DB_NAME=<nombre de la base>
DB_CONNECTION_LIMIT=5
APP_URL=https://caycestechnology.es
EXPOSE_ACTIVATION_CODE=false
```

No configures `ADMIN_ENABLED` ni `VITE_ENABLE_ADMIN` en producción.

## Desarrollo local

- Aula: `npm run dev`
- Panel privado: `npm run admin`

No copies los valores de `.env` al repositorio ni a archivos públicos.

/// <reference path="../pb_data/types.d.ts" />

// Respaldos automáticos: copia completa cada noche a las 3:00 (hora del servidor),
// se guardan las últimas 14. Si hay variables BACKUP_S3_*, se suben también a un
// almacenamiento compatible con S3 (por ejemplo Backblaze B2).
onBootstrap((e) => {
  e.next();

  const settings = e.app.settings();
  settings.backups.cron = $os.getenv("BACKUP_CRON") || "0 3 * * *";
  settings.backups.cronMaxKeep = parseInt($os.getenv("BACKUP_KEEP") || "14", 10);

  const bucket = $os.getenv("BACKUP_S3_BUCKET");
  if (bucket) {
    settings.backups.s3.enabled = true;
    settings.backups.s3.bucket = bucket;
    settings.backups.s3.region = $os.getenv("BACKUP_S3_REGION");
    settings.backups.s3.endpoint = $os.getenv("BACKUP_S3_ENDPOINT");
    settings.backups.s3.accessKey = $os.getenv("BACKUP_S3_ACCESS_KEY");
    settings.backups.s3.secret = $os.getenv("BACKUP_S3_SECRET");
    settings.backups.s3.forcePathStyle = true;
  }

  e.app.save(settings);
});

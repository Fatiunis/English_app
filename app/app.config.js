// Extiende app.json (que sigue siendo la configuración principal, con sus plugins)
// con lo que cambia en cada compilación del APK.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    // GitHub Actions pone aquí el número de compilación para que cada APK
    // nuevo se instale encima del anterior.
    versionCode: Number(process.env.ANDROID_VERSION_CODE || config.android?.versionCode || 1),
  },
  plugins: [...(config.plugins || []), './plugins/withReleaseSigning'],
});

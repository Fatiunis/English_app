// Firma del APK de producción.
// Si existen las variables ANDROID_KEYSTORE_FILE, ANDROID_KEYSTORE_PASSWORD,
// ANDROID_KEY_ALIAS y ANDROID_KEY_PASSWORD (secretos de GitHub), se firma con esa
// llave. Si no, se usa la llave de depuración del proyecto, que sirve para instalar
// a mano pero no es privada. La llave nunca se guarda en el repositorio.
const { withAppBuildGradle } = require('expo/config-plugins');

const RELEASE_CONFIG = `
        release {
            if (System.getenv("ANDROID_KEYSTORE_FILE")) {
                storeFile file(System.getenv("ANDROID_KEYSTORE_FILE"))
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (src.includes('ANDROID_KEYSTORE_FILE')) return cfg;

    src = src.replace(/signingConfigs\s*\{/, (m) => `${m}${RELEASE_CONFIG}`);
    const releaseBlock = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/;
    if (!releaseBlock.test(src)) {
      throw new Error('withReleaseSigning: no se encontró la firma de release en build.gradle');
    }
    src = src.replace(
      releaseBlock,
      '$1signingConfig System.getenv("ANDROID_KEYSTORE_FILE") ? signingConfigs.release : signingConfigs.debug',
    );
    cfg.modResults.contents = src;
    return cfg;
  });
};
